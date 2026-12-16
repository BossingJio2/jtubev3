import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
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

interface JTubeDBSchema extends DBSchema {
  kv: {
    key: string;
    value: unknown;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
  folders: {
    key: string;
    value: CollectionFolder;
  };
  history: {
    key: string; // MediaItem.id
    value: HistoryEntry;
  };
  liked: {
    key: string;
    value: MediaItem;
  };
  watchLater: {
    key: string;
    value: MediaItem;
  };
  subscriptions: {
    key: string; // channelId
    value: Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number };
  };
  savedAlbums: {
    key: string;
    value: { id: string; title: string; artist: string; artwork: string; year?: number; tracks: MediaItem[]; savedAt: number };
  };
}

const DB_NAME = 'jtube-media-db';
const DB_VERSION = 1;

export const DEFAULT_EQUALIZER_BANDS = [
  { frequency: 32, gain: 0, label: '32Hz' },
  { frequency: 64, gain: 0, label: '64Hz' },
  { frequency: 125, gain: 0, label: '125Hz' },
  { frequency: 250, gain: 0, label: '250Hz' },
  { frequency: 500, gain: 0, label: '500Hz' },
  { frequency: 1000, gain: 0, label: '1kHz' },
  { frequency: 2000, gain: 0, label: '2kHz' },
  { frequency: 4000, gain: 0, label: '4kHz' },
  { frequency: 8000, gain: 0, label: '8kHz' },
  { frequency: 16000, gain: 0, label: '16kHz' },
];

export const DEFAULT_DSP_CONFIG: AudioDspConfig = {
  enabled: true,
  presetName: 'Flat',
  preampDb: 0,
  bands: DEFAULT_EQUALIZER_BANDS.map((b) => ({ ...b })),
  parametric: {
    enabled: false,
    frequency: 1000,
    q: 1.4,
    gainDb: 0,
  },
  bassBoostDb: 0,
  trebleBoostDb: 0,
  vocalClarityDb: 0,
  stereoWidth: 1,
  channelBalance: 0,
  loudnessNormalization: false,
  compressorEnabled: false,
  limiterEnabled: true,
  volumeBoosterDb: 0,
  crossfadeSeconds: 0,
};

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accentColor: '#f43f5e',
  highContrast: false,
  reducedMotion: false,
  fontScale: 1,
  defaultMode: 'video',
  defaultQuality: 'auto',
  autoplay: true,
  continuousQueue: true,
  backgroundPlaybackHint: true,
  restoreLastSession: true,
  playbackSpeed: 1,
  dataSaverMode: false,
  lowPerformanceMode: false,
  preloadNextTrack: true,
  incognitoMode: false,
  adAndDistractionFilter: true,
  blockPromotionalBanners: true,
  stripTrackingParams: true,
  hideRecommendedShortsAndClutter: false,
  distractionFreeWatch: false,
  youtubeApiKey: import.meta.env.VITE_YOUTUBE_API_KEY || '',
  pipedInstances: [
    'https://pipedapi.kavin.rocks',
    'https://pipedapi.adminforge.de',
    'https://api.piped.private.coffee',
  ],
  invidiousInstances: [
    'https://inv.nadeko.net',
    'https://invidious.nerdvpn.de',
    'https://yt.artemislena.eu',
  ],
  preferDirectAudioStreams: false,
  safeSearch: true,
  showUpdateNotifications: true,
  lyricsFontSize: 20,
  karaokeHighlight: true,
  widgets: {
    showContinueWatching: true,
    showSmartMix: true,
    showTrending: true,
    showSubscriptions: true,
    showTimeMachine: true,
    showQuickModes: true,
  },
  shortcuts: {
    playPause: ' ',
    nextTrack: 'n',
    prevTrack: 'p',
    mute: 'm',
    toggleAudioVideo: 'a',
    commandPalette: 'k',
    theaterMode: 't',
    fullscreen: 'f',
  },
};

let dbPromise: Promise<IDBPDatabase<JTubeDBSchema>> | null = null;
const memoryFallback = new Map<string, unknown>();

function hasIndexedDB(): boolean {
  return typeof indexedDB !== 'undefined';
}

export async function getDB(): Promise<IDBPDatabase<JTubeDBSchema> | null> {
  if (!hasIndexedDB()) return null;
  if (!dbPromise) {
    dbPromise = openDB<JTubeDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('playlists')) db.createObjectStore('playlists', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('folders')) db.createObjectStore('folders', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('history')) db.createObjectStore('history', { keyPath: 'item.id' });
        if (!db.objectStoreNames.contains('liked')) db.createObjectStore('liked', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('watchLater')) db.createObjectStore('watchLater', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('subscriptions')) db.createObjectStore('subscriptions', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('savedAlbums')) db.createObjectStore('savedAlbums', { keyPath: 'id' });
      },
    }).catch(() => null) as Promise<IDBPDatabase<JTubeDBSchema>>;
  }
  return dbPromise;
}

async function kvGet<T>(key: string, fallback: T): Promise<T> {
  const db = await getDB();
  if (!db) {
    return (memoryFallback.get(`kv:${key}`) as T) ?? fallback;
  }
  const val = await db.get('kv', key);
  return (val as T) ?? fallback;
}

async function kvSet<T>(key: string, value: T): Promise<void> {
  const db = await getDB();
  if (!db) {
    memoryFallback.set(`kv:${key}`, value);
    return;
  }
  await db.put('kv', value, key);
}

export const dbService = {
  async getSettings(): Promise<AppSettings> {
    const saved = await kvGet<Partial<AppSettings>>('settings', {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      widgets: { ...DEFAULT_SETTINGS.widgets, ...(saved.widgets || {}) },
      shortcuts: { ...DEFAULT_SETTINGS.shortcuts, ...(saved.shortcuts || {}) },
    };
  },

  async saveSettings(settings: AppSettings): Promise<void> {
    await kvSet('settings', settings);
  },

  async getDspConfig(): Promise<AudioDspConfig> {
    const saved = await kvGet<Partial<AudioDspConfig>>('dspConfig', {});
    return {
      ...DEFAULT_DSP_CONFIG,
      ...saved,
      bands: saved.bands?.length === 10 ? saved.bands : DEFAULT_DSP_CONFIG.bands.map((b) => ({ ...b })),
      parametric: { ...DEFAULT_DSP_CONFIG.parametric, ...(saved.parametric || {}) },
    };
  },

  async saveDspConfig(config: AudioDspConfig): Promise<void> {
    await kvSet('dspConfig', config);
  },

  async getCustomPresets(): Promise<Record<string, AudioDspConfig>> {
    return kvGet<Record<string, AudioDspConfig>>('customDspPresets', {});
  },

  async saveCustomPresets(presets: Record<string, AudioDspConfig>): Promise<void> {
    await kvSet('customDspPresets', presets);
  },

  async getPlaybackSession(): Promise<SavedPlaybackSession | null> {
    return kvGet<SavedPlaybackSession | null>('playbackSession', null);
  },

  async savePlaybackSession(session: SavedPlaybackSession): Promise<void> {
    await kvSet('playbackSession', session);
  },

  async getPlaylists(): Promise<Playlist[]> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('playlists') as Playlist[]) || [];
    const list = await db.getAll('playlists');
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  async savePlaylist(playlist: Playlist): Promise<void> {
    const db = await getDB();
    if (!db) {
      const list = ((memoryFallback.get('playlists') as Playlist[]) || []).filter((p) => p.id !== playlist.id);
      list.unshift(playlist);
      memoryFallback.set('playlists', list);
      return;
    }
    await db.put('playlists', playlist);
  },

  async deletePlaylist(id: string): Promise<void> {
    const db = await getDB();
    if (!db) {
      const list = ((memoryFallback.get('playlists') as Playlist[]) || []).filter((p) => p.id !== id);
      memoryFallback.set('playlists', list);
      return;
    }
    await db.delete('playlists', id);
  },

  async getFolders(): Promise<CollectionFolder[]> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('folders') as CollectionFolder[]) || [];
    return db.getAll('folders');
  },

  async saveFolder(folder: CollectionFolder): Promise<void> {
    const db = await getDB();
    if (!db) {
      const list = ((memoryFallback.get('folders') as CollectionFolder[]) || []).filter((f) => f.id !== folder.id);
      list.push(folder);
      memoryFallback.set('folders', list);
      return;
    }
    await db.put('folders', folder);
  },

  async deleteFolder(id: string): Promise<void> {
    const db = await getDB();
    if (!db) {
      const list = ((memoryFallback.get('folders') as CollectionFolder[]) || []).filter((f) => f.id !== id);
      memoryFallback.set('folders', list);
      return;
    }
    await db.delete('folders', id);
  },

  async getHistory(): Promise<HistoryEntry[]> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('history') as HistoryEntry[]) || [];
    const items = await db.getAll('history');
    return items.sort((a, b) => b.playedAt - a.playedAt);
  },

  async recordHistory(item: MediaItem, progressSeconds: number, listenIncrement = 0): Promise<void> {
    const db = await getDB();
    const cleanItem = { ...item };
    if (!db) {
      const map = (memoryFallback.get('historyMap') as Map<string, HistoryEntry>) || new Map();
      const prev = map.get(item.id);
      map.set(item.id, {
        item: cleanItem,
        playedAt: Date.now(),
        progressSeconds,
        listenDurationSeconds: (prev?.listenDurationSeconds || 0) + listenIncrement,
        playCount: prev ? (listenIncrement === 0 && progressSeconds < 5 ? prev.playCount + 1 : prev.playCount) : 1,
      });
      memoryFallback.set('historyMap', map);
      memoryFallback.set('history', Array.from(map.values()).sort((a, b) => b.playedAt - a.playedAt));
      return;
    }
    const prev = await db.get('history', item.id);
    const entry: HistoryEntry = {
      item: cleanItem,
      playedAt: Date.now(),
      progressSeconds,
      listenDurationSeconds: (prev?.listenDurationSeconds || 0) + listenIncrement,
      playCount: prev ? (listenIncrement === 0 && progressSeconds < 5 ? prev.playCount + 1 : prev.playCount) : 1,
    };
    await db.put('history', entry);
  },

  async clearHistory(): Promise<void> {
    const db = await getDB();
    if (!db) {
      memoryFallback.delete('history');
      memoryFallback.delete('historyMap');
      return;
    }
    await db.clear('history');
  },

  async getLiked(): Promise<MediaItem[]> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('liked') as MediaItem[]) || [];
    const all = await db.getAll('liked');
    return all.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  },

  async toggleLike(item: MediaItem): Promise<boolean> {
    const db = await getDB();
    if (!db) {
      const list = (memoryFallback.get('liked') as MediaItem[]) || [];
      const exists = list.some((i) => i.id === item.id);
      memoryFallback.set('liked', exists ? list.filter((i) => i.id !== item.id) : [{ ...item, addedAt: Date.now() }, ...list]);
      return !exists;
    }
    const existing = await db.get('liked', item.id);
    if (existing) {
      await db.delete('liked', item.id);
      return false;
    }
    await db.put('liked', { ...item, addedAt: Date.now() });
    return true;
  },

  async getWatchLater(): Promise<MediaItem[]> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('watchLater') as MediaItem[]) || [];
    const all = await db.getAll('watchLater');
    return all.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  },

  async toggleWatchLater(item: MediaItem): Promise<boolean> {
    const db = await getDB();
    if (!db) {
      const list = (memoryFallback.get('watchLater') as MediaItem[]) || [];
      const exists = list.some((i) => i.id === item.id);
      memoryFallback.set('watchLater', exists ? list.filter((i) => i.id !== item.id) : [{ ...item, addedAt: Date.now() }, ...list]);
      return !exists;
    }
    const existing = await db.get('watchLater', item.id);
    if (existing) {
      await db.delete('watchLater', item.id);
      return false;
    }
    await db.put('watchLater', { ...item, addedAt: Date.now() });
    return true;
  },

  async getSubscriptions(): Promise<Array<Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number }>> {
    const db = await getDB();
    if (!db) return (memoryFallback.get('subscriptions') as Array<Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number }>) || [];
    return db.getAll('subscriptions');
  },

  async toggleSubscription(profile: Omit<ChannelOrArtistProfile, 'items' | 'albums'>): Promise<boolean> {
    const db = await getDB();
    if (!db) {
      const list = (memoryFallback.get('subscriptions') as Array<Omit<ChannelOrArtistProfile, 'items' | 'albums'> & { followedAt: number }>) || [];
      const exists = list.some((s) => s.id === profile.id);
      memoryFallback.set('subscriptions', exists ? list.filter((s) => s.id !== profile.id) : [{ ...profile, followedAt: Date.now() }, ...list]);
      return !exists;
    }
    const existing = await db.get('subscriptions', profile.id);
    if (existing) {
      await db.delete('subscriptions', profile.id);
      return false;
    }
    await db.put('subscriptions', { ...profile, followedAt: Date.now() });
    return true;
  },

  async getSavedAlbums() {
    const db = await getDB();
    if (!db) return [];
    return db.getAll('savedAlbums');
  },

  async toggleSavedAlbum(album: { id: string; title: string; artist: string; artwork: string; year?: number; tracks: MediaItem[] }): Promise<boolean> {
    const db = await getDB();
    if (!db) return false;
    const existing = await db.get('savedAlbums', album.id);
    if (existing) {
      await db.delete('savedAlbums', album.id);
      return false;
    }
    await db.put('savedAlbums', { ...album, savedAt: Date.now() });
    return true;
  },

  async exportBackup(): Promise<string> {
    const [settings, dspConfig, customPresets, playlists, folders, liked, watchLater, subscriptions, history, savedAlbums] = await Promise.all([
      this.getSettings(),
      this.getDspConfig(),
      this.getCustomPresets(),
      this.getPlaylists(),
      this.getFolders(),
      this.getLiked(),
      this.getWatchLater(),
      this.getSubscriptions(),
      this.getHistory(),
      this.getSavedAlbums(),
    ]);
    return JSON.stringify(
      {
        app: 'JTube',
        version: 1,
        exportedAt: new Date().toISOString(),
        settings: { ...settings, youtubeApiKey: '' }, // Never silently export user's API key unless requested
        dspConfig,
        customPresets,
        playlists,
        folders,
        liked,
        watchLater,
        subscriptions,
        history,
        savedAlbums,
      },
      null,
      2
    );
  },

  async importBackup(jsonText: string): Promise<{ playlistsImported: number; likedImported: number }> {
    const data = JSON.parse(jsonText);
    if (!data || data.app !== 'JTube') {
      throw new Error('Invalid JTube backup file.');
    }
    if (data.settings) {
      const current = await this.getSettings();
      await this.saveSettings({ ...current, ...data.settings, youtubeApiKey: current.youtubeApiKey || data.settings.youtubeApiKey || '' });
    }
    if (data.dspConfig) await this.saveDspConfig(data.dspConfig);
    if (data.customPresets) await this.saveCustomPresets(data.customPresets);

    let playlistsImported = 0;
    if (Array.isArray(data.playlists)) {
      for (const pl of data.playlists) {
        if (pl && pl.id && pl.name) {
          await this.savePlaylist(pl);
          playlistsImported++;
        }
      }
    }
    if (Array.isArray(data.folders)) {
      for (const f of data.folders) {
        if (f && f.id && f.name) await this.saveFolder(f);
      }
    }
    let likedImported = 0;
    const db = await getDB();
    if (db) {
      if (Array.isArray(data.liked)) {
        for (const item of data.liked) {
          if (item?.id) {
            await db.put('liked', item);
            likedImported++;
          }
        }
      }
      if (Array.isArray(data.watchLater)) {
        for (const item of data.watchLater) {
          if (item?.id) await db.put('watchLater', item);
        }
      }
      if (Array.isArray(data.subscriptions)) {
        for (const sub of data.subscriptions) {
          if (sub?.id) await db.put('subscriptions', sub);
        }
      }
      if (Array.isArray(data.history)) {
        for (const h of data.history) {
          if (h?.item?.id) await db.put('history', h);
        }
      }
    }
    return { playlistsImported, likedImported };
  },

  async clearAllData(): Promise<void> {
    const db = await getDB();
    if (!db) {
      memoryFallback.clear();
      return;
    }
    await Promise.all([
      db.clear('kv'),
      db.clear('playlists'),
      db.clear('folders'),
      db.clear('history'),
      db.clear('liked'),
      db.clear('watchLater'),
      db.clear('subscriptions'),
      db.clear('savedAlbums'),
    ]);
  },
};
