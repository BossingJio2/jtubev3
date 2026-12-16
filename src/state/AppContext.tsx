import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  AudioDspConfig,
  ChannelOrArtistProfile,
  CollectionFolder,
  HistoryEntry,
  MediaItem,
  Playlist,
  SavedPlaybackSession,
} from '../types/media';
import { audioEngine } from '../services/audioEngine';
import { DEFAULT_DSP_CONFIG, DEFAULT_SETTINGS, dbService } from '../services/db';
import { playerManager, type PlayerSnapshot } from '../services/playerManager';
import { applyServiceWorkerUpdate, registerServiceWorker, type BeforeInstallPromptEvent } from '../services/pwa';
import { extractAccentFromArtwork } from '../services/smartFeatures';

export type RouteName =
  | 'home'
  | 'explore'
  | 'videos'
  | 'watch'
  | 'music'
  | 'search'
  | 'channel'
  | 'library'
  | 'modes'
  | 'sound-lab'
  | 'insights'
  | 'settings';

export interface ParsedRoute {
  name: RouteName;
  params: URLSearchParams;
}

function parseHashRoute(): ParsedRoute {
  const raw = (typeof window !== 'undefined' ? window.location.hash : '') || '#/home';
  const cleaned = raw.startsWith('#') ? raw.slice(1) : raw;
  const [pathPart, queryPart = ''] = cleaned.split('?');
  const seg = pathPart.replace(/^\/+/, '').split('/')[0] || 'home';
  const valid: RouteName[] = ['home', 'explore', 'videos', 'watch', 'music', 'search', 'channel', 'library', 'modes', 'sound-lab', 'insights', 'settings'];
  const name = (valid.includes(seg as RouteName) ? seg : 'home') as RouteName;
  return { name, params: new URLSearchParams(queryPart) };
}

interface AppContextValue {
  route: ParsedRoute;
  navigate: (to: RouteName, params?: Record<string, string | number | undefined>) => void;
  player: PlayerSnapshot;
  settings: AppSettings;
  updateSettings: (partial: Partial<AppSettings>) => void;
  resetSettings: () => void;
  dspConfig: AudioDspConfig;
  updateDspConfig: (next: AudioDspConfig) => void;
  customPresets: Record<string, AudioDspConfig>;
  saveCustomPreset: (name: string, config: AudioDspConfig) => void;

  // Library state
  playlists: Playlist[];
  folders: CollectionFolder[];
  history: HistoryEntry[];
  liked: MediaItem[];
  watchLater: MediaItem[];
  subscriptions: Array<Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number }>;
  savedSessionAvailable: SavedPlaybackSession | null;

  // Library actions
  createPlaylist: (name: string, description?: string, items?: MediaItem[], folderId?: string) => Promise<Playlist>;
  updatePlaylist: (playlist: Playlist) => Promise<void>;
  deletePlaylist: (id: string) => Promise<void>;
  addItemToPlaylist: (playlistId: string, item: MediaItem) => Promise<void>;
  createFolder: (name: string, color?: string) => Promise<void>;
  deleteFolder: (id: string) => Promise<void>;
  toggleLike: (item: MediaItem) => Promise<boolean>;
  toggleWatchLater: (item: MediaItem) => Promise<boolean>;
  toggleSubscription: (profile: Omit<ChannelOrArtistProfile, 'items' | 'albums'>) => Promise<boolean>;
  clearHistory: () => Promise<void>;
  restoreSavedSession: () => void;
  importLocalFiles: (files: FileList) => MediaItem[];
  refreshLibrary: () => Promise<void>;

  // UI overlays & modes
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  nowPlayingOpen: boolean;
  setNowPlayingOpen: (v: boolean) => void;
  queueOpen: boolean;
  setQueueOpen: (v: boolean) => void;
  lyricsOpen: boolean;
  setLyricsOpen: (v: boolean) => void;
  theaterMode: boolean;
  setTheaterMode: (v: boolean) => void;
  floatingMiniVideo: boolean;
  setFloatingMiniVideo: (v: boolean) => void;
  sleepModalOpen: boolean;
  setSleepModalOpen: (v: boolean) => void;
  playlistPickerItem: MediaItem | null;
  setPlaylistPickerItem: (item: MediaItem | null) => void;
  shareItem: MediaItem | null;
  setShareItem: (item: MediaItem | null) => void;

  // PWA
  installPrompt: BeforeInstallPromptEvent | null;
  triggerInstall: () => Promise<void>;
  swRegistration: ServiceWorkerRegistration | null;
  applyUpdate: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [route, setRoute] = useState<ParsedRoute>(parseHashRoute);
  const [player, setPlayer] = useState<PlayerSnapshot>(playerManager.getSnapshot());
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [dspConfig, setDspConfig] = useState<AudioDspConfig>(DEFAULT_DSP_CONFIG);
  const [customPresets, setCustomPresets] = useState<Record<string, AudioDspConfig>>({});

  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [folders, setFolders] = useState<CollectionFolder[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [liked, setLiked] = useState<MediaItem[]>([]);
  const [watchLater, setWatchLater] = useState<MediaItem[]>([]);
  const [subscriptions, setSubscriptions] = useState<Array<Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number }>>([]);
  const [savedSessionAvailable, setSavedSessionAvailable] = useState<SavedPlaybackSession | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [lyricsOpen, setLyricsOpen] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [floatingMiniVideo, setFloatingMiniVideo] = useState(true);
  const [sleepModalOpen, setSleepModalOpen] = useState(false);
  const [playlistPickerItem, setPlaylistPickerItem] = useState<MediaItem | null>(null);
  const [shareItem, setShareItem] = useState<MediaItem | null>(null);

  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [swRegistration, setSwRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [dynamicAccent, setDynamicAccent] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  const refreshLibrary = useCallback(async () => {
    const [pls, fld, hist, lk, wl, subs] = await Promise.all([
      dbService.getPlaylists(),
      dbService.getFolders(),
      dbService.getHistory(),
      dbService.getLiked(),
      dbService.getWatchLater(),
      dbService.getSubscriptions(),
    ]);
    setPlaylists(pls);
    setFolders(fld);
    setHistory(hist);
    setLiked(lk);
    setWatchLater(wl);
    setSubscriptions(subs);
  }, []);

  // Boot: load IndexedDB state, register SW, bind PlayerManager
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedSettings, loadedDsp, loadedPresets, lastSession] = await Promise.all([
        dbService.getSettings(),
        dbService.getDspConfig(),
        dbService.getCustomPresets(),
        dbService.getPlaybackSession(),
      ]);
      if (!mounted) return;
      setSettings(loadedSettings);
      setDspConfig(loadedDsp);
      setCustomPresets(loadedPresets);
      audioEngine.applyConfig(loadedDsp);

      playerManager.setCallbacks({
        settings: loadedSettings,
        onProgress: (item, time, deltaListenSec) => {
          if (loadedSettings.incognitoMode) return;
          dbService.recordHistory(item, time, deltaListenSec).then(() => {
            dbService.getHistory().then(setHistory);
          });
        },
        onSaveSession: (session) => {
          if (!loadedSettings.incognitoMode) {
            dbService.savePlaybackSession(session);
          }
        },
      });

      if (loadedSettings.restoreLastSession && lastSession?.currentItem) {
        setSavedSessionAvailable(lastSession);
      }

      await refreshLibrary();
    })();

    const unsub = playerManager.subscribe(setPlayer);

    const onHash = () => setRoute(parseHashRoute());
    window.addEventListener('hashchange', onHash);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    registerServiceWorker((reg) => setSwRegistration(reg));

    return () => {
      mounted = false;
      unsub();
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [refreshLibrary]);

  // Keep player callbacks synced when incognito or settings change
  useEffect(() => {
    playerManager.setCallbacks({
      settings,
      onProgress: (item, time, deltaListenSec) => {
        if (settings.incognitoMode) return;
        dbService.recordHistory(item, time, deltaListenSec).then(() => {
          dbService.getHistory().then(setHistory);
        });
      },
      onSaveSession: (session) => {
        if (!settings.incognitoMode) {
          dbService.savePlaybackSession(session);
        }
      },
    });
  }, [settings]);

  // Dynamic theme extraction from current track artwork
  useEffect(() => {
    if (settings.theme !== 'dynamic' || !player.currentItem) {
      setDynamicAccent(null);
      return;
    }
    const art = player.currentItem.artworkLarge || player.currentItem.thumbnail;
    if (!art) return;
    extractAccentFromArtwork(art, settings.accentColor).then(setDynamicAccent);
  }, [settings.theme, settings.accentColor, player.currentItem]);

  // Apply CSS variables & theme attributes to :root
  useEffect(() => {
    const root = document.documentElement;
    let resolvedTheme = settings.theme;
    if (resolvedTheme === 'system') {
      resolvedTheme = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    } else if (resolvedTheme === 'dynamic') {
      resolvedTheme = 'dark';
    }
    root.setAttribute('data-theme', resolvedTheme);
    root.setAttribute('data-high-contrast', String(settings.highContrast));
    root.setAttribute('data-reduced-motion', String(settings.reducedMotion || settings.lowPerformanceMode));
    root.style.setProperty('--jtube-accent', dynamicAccent || settings.accentColor);
    root.style.setProperty('--jtube-font-scale', String(settings.fontScale));
  }, [settings, dynamicAccent]);

  const navigate = useCallback((to: RouteName, params?: Record<string, string | number | undefined>) => {
    const sp = new URLSearchParams();
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== '') sp.set(k, String(v));
      }
    }
    const qs = sp.toString();
    window.location.hash = `#/${to}${qs ? `?${qs}` : ''}`;
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === settings.shortcuts.commandPalette.toLowerCase()) {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (inInput) return;

      const key = e.key.toLowerCase();
      if (e.key === settings.shortcuts.playPause) {
        if (player.currentItem) {
          e.preventDefault();
          playerManager.togglePlayPause();
        }
      } else if (key === settings.shortcuts.mute.toLowerCase()) {
        playerManager.toggleMute();
      } else if (key === settings.shortcuts.nextTrack.toLowerCase()) {
        playerManager.nextTrack();
      } else if (key === settings.shortcuts.prevTrack.toLowerCase()) {
        playerManager.prevTrack();
      } else if (key === settings.shortcuts.toggleAudioVideo.toLowerCase()) {
        playerManager.toggleMode();
      } else if (key === settings.shortcuts.theaterMode.toLowerCase()) {
        setTheaterMode((v) => !v);
      } else if (e.key === 'ArrowRight') {
        playerManager.seekTo(player.currentTime + 5);
      } else if (e.key === 'ArrowLeft') {
        playerManager.seekTo(player.currentTime - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settings.shortcuts, player.currentItem, player.currentTime]);

  const updateSettings = useCallback((partial: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next: AppSettings = {
        ...prev,
        ...partial,
        widgets: partial.widgets ? { ...prev.widgets, ...partial.widgets } : prev.widgets,
        shortcuts: partial.shortcuts ? { ...prev.shortcuts, ...partial.shortcuts } : prev.shortcuts,
      };
      dbService.saveSettings(next);
      return next;
    });
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    dbService.saveSettings(DEFAULT_SETTINGS);
    showToast('Settings reset to defaults.');
  }, [showToast]);

  const updateDspConfig = useCallback((next: AudioDspConfig) => {
    setDspConfig(next);
    audioEngine.applyConfig(next);
    dbService.saveDspConfig(next);
  }, []);

  const saveCustomPreset = useCallback(
    (name: string, config: AudioDspConfig) => {
      setCustomPresets((prev) => {
        const next = { ...prev, [name]: { ...config, presetName: name } };
        dbService.saveCustomPresets(next);
        return next;
      });
      showToast(`Saved preset "${name}"`);
    },
    [showToast]
  );

  const createPlaylist = useCallback(
    async (name: string, description = '', items: MediaItem[] = [], folderId?: string) => {
      const pl: Playlist = {
        id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim() || 'Untitled Playlist',
        description,
        artwork: items[0]?.thumbnail,
        folderId,
        items,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await dbService.savePlaylist(pl);
      await refreshLibrary();
      showToast(`Created playlist "${pl.name}"`);
      return pl;
    },
    [refreshLibrary, showToast]
  );

  const updatePlaylist = useCallback(
    async (playlist: Playlist) => {
      await dbService.savePlaylist({ ...playlist, updatedAt: Date.now() });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const deletePlaylist = useCallback(
    async (id: string) => {
      await dbService.deletePlaylist(id);
      await refreshLibrary();
      showToast('Playlist deleted.');
    },
    [refreshLibrary, showToast]
  );

  const addItemToPlaylist = useCallback(
    async (playlistId: string, item: MediaItem) => {
      const target = playlists.find((p) => p.id === playlistId);
      if (!target) return;
      const updated: Playlist = {
        ...target,
        artwork: target.artwork || item.thumbnail,
        items: [...target.items, item],
        updatedAt: Date.now(),
      };
      await dbService.savePlaylist(updated);
      await refreshLibrary();
      showToast(`Added to "${target.name}"`);
    },
    [playlists, refreshLibrary, showToast]
  );

  const createFolder = useCallback(
    async (name: string, color = '#f43f5e') => {
      await dbService.saveFolder({
        id: `fld-${Date.now()}`,
        name: name.trim() || 'New Collection',
        color,
        createdAt: Date.now(),
      });
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const deleteFolder = useCallback(
    async (id: string) => {
      await dbService.deleteFolder(id);
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const toggleLike = useCallback(
    async (item: MediaItem) => {
      const active = await dbService.toggleLike(item);
      await refreshLibrary();
      showToast(active ? 'Added to Liked Media' : 'Removed from Liked Media');
      return active;
    },
    [refreshLibrary, showToast]
  );

  const toggleWatchLater = useCallback(
    async (item: MediaItem) => {
      const active = await dbService.toggleWatchLater(item);
      await refreshLibrary();
      showToast(active ? 'Saved to Watch Later' : 'Removed from Watch Later');
      return active;
    },
    [refreshLibrary, showToast]
  );

  const toggleSubscription = useCallback(
    async (profile: Omit<ChannelOrArtistProfile, 'items' | 'albums'>) => {
      const active = await dbService.toggleSubscription(profile);
      await refreshLibrary();
      showToast(active ? `Following ${profile.name}` : `Unfollowed ${profile.name}`);
      return active;
    },
    [refreshLibrary, showToast]
  );

  const clearHistory = useCallback(async () => {
    await dbService.clearHistory();
    await refreshLibrary();
    showToast('Watch & listening history cleared.');
  }, [refreshLibrary, showToast]);

  const restoreSavedSession = useCallback(() => {
    if (!savedSessionAvailable) return;
    playerManager.restoreSession(savedSessionAvailable);
    setSavedSessionAvailable(null);
    showToast('Restored your previous session.');
  }, [savedSessionAvailable, showToast]);

  const importLocalFiles = useCallback(
    (files: FileList): MediaItem[] => {
      const imported: MediaItem[] = [];
      for (const file of Array.from(files)) {
        const url = URL.createObjectURL(file);
        const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mkv|mov)$/i.test(file.name);
        const cleanTitle = file.name.replace(/\.[^/.]+$/, '');
        const item: MediaItem = {
          id: `local:${cleanTitle}:${file.size}`,
          provider: 'local',
          providerId: file.name,
          kind: isVideo ? 'video' : 'music',
          title: cleanTitle,
          artistOrChannel: 'Local Device File',
          duration: 0,
          thumbnail: '',
          audioStreamUrl: isVideo ? undefined : url,
          videoStreamUrl: isVideo ? url : undefined,
          isLocal: true,
          supportsWebAudioDsp: true,
          supportsTrueAudioOnly: !isVideo,
        };
        imported.push(item);
      }
      if (imported.length > 0) {
        playerManager.playItem(imported[0], { queue: imported, queueIndex: 0, preferredMode: imported[0].kind === 'video' ? 'video' : 'audio' });
        showToast(`Loaded ${imported.length} local media file(s)`);
      }
      return imported;
    },
    [showToast]
  );

  const triggerInstall = useCallback(async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const res = await installPrompt.userChoice;
    if (res.outcome === 'accepted') {
      setInstallPrompt(null);
      showToast('JTube installed!');
    }
  }, [installPrompt, showToast]);

  const applyUpdate = useCallback(() => {
    if (swRegistration) applyServiceWorkerUpdate(swRegistration);
  }, [swRegistration]);

  const value = useMemo<AppContextValue>(
    () => ({
      route,
      navigate,
      player,
      settings,
      updateSettings,
      resetSettings,
      dspConfig,
      updateDspConfig,
      customPresets,
      saveCustomPreset,
      playlists,
      folders,
      history,
      liked,
      watchLater,
      subscriptions,
      savedSessionAvailable,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addItemToPlaylist,
      createFolder,
      deleteFolder,
      toggleLike,
      toggleWatchLater,
      toggleSubscription,
      clearHistory,
      restoreSavedSession,
      importLocalFiles,
      refreshLibrary,
      sidebarCollapsed,
      setSidebarCollapsed,
      commandPaletteOpen,
      setCommandPaletteOpen,
      nowPlayingOpen,
      setNowPlayingOpen,
      queueOpen,
      setQueueOpen,
      lyricsOpen,
      setLyricsOpen,
      theaterMode,
      setTheaterMode,
      floatingMiniVideo,
      setFloatingMiniVideo,
      sleepModalOpen,
      setSleepModalOpen,
      playlistPickerItem,
      setPlaylistPickerItem,
      shareItem,
      setShareItem,
      installPrompt,
      triggerInstall,
      swRegistration,
      applyUpdate,
      toastMessage,
      showToast,
    }),
    [
      route, navigate, player, settings, updateSettings, resetSettings, dspConfig, updateDspConfig, customPresets,
      saveCustomPreset, playlists, folders, history, liked, watchLater, subscriptions, savedSessionAvailable,
      createPlaylist, updatePlaylist, deletePlaylist, addItemToPlaylist, createFolder, deleteFolder, toggleLike,
      toggleWatchLater, toggleSubscription, clearHistory, restoreSavedSession, importLocalFiles, refreshLibrary,
      sidebarCollapsed, commandPaletteOpen, nowPlayingOpen, queueOpen, lyricsOpen, theaterMode, floatingMiniVideo,
      sleepModalOpen, playlistPickerItem, shareItem, installPrompt, triggerInstall, swRegistration, applyUpdate,
      toastMessage, showToast,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
