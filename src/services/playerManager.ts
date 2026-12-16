import type { AppSettings, MediaItem, PlaybackMode, RepeatMode, SavedPlaybackSession } from '../types/media';
import { audioEngine } from './audioEngine';
import { contentRegistry, isYouTubeMedia } from './providers';
import { appendRelatedTracks } from './radioQueue';

const cleanMedia = (item: MediaItem): MediaItem => ({ ...item, audioStreamUrl: undefined, videoStreamUrl: undefined, audioStreams: undefined, videoStreams: undefined, isLocal: false, supportsWebAudioDsp: false, supportsTrueAudioOnly: false, externalUrl: `https://www.youtube.com/watch?v=${item.youtubeId}` });
import { resolveYouTubeDetails } from './providers/youtube';
import { buildYouTubeEmbedOrigin } from './privacyFilter';

export type ActiveEngineKind = 'none' | 'html-audio' | 'html-video' | 'youtube-iframe';

export interface PlayerSnapshot {
  currentItem: MediaItem | null;
  queue: MediaItem[];
  queueIndex: number;
  radioLoading: boolean;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  playbackRate: number;
  mode: PlaybackMode;
  shuffle: boolean;
  repeat: RepeatMode;
  activeEngine: ActiveEngineKind;
  dspAvailable: boolean;
  trueAudioOnlyActive: boolean;
  modeLimitationNotice: string | null;
  errorMessage: string | null;
  selectedQuality: string;
  availableQualities: string[];
  sleepTimerRemainingSec: number | null;
  isOnline: boolean;
}

type Listener = (snapshot: PlayerSnapshot) => void;

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  setVolume(vol: number): void;
  mute(): void;
  unMute(): void;
  setPlaybackRate(rate: number): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getPlaybackQuality(): string;
  getAvailableQualityLevels(): string[];
  setPlaybackQuality(quality: string): void;
  loadVideoById(opts: { videoId: string; startSeconds?: number }): void;
  cueVideoById(opts: { videoId: string; startSeconds?: number }): void;
  destroy(): void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          videoId?: string;
          host?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: (e: { target: YTPlayer }) => void;
            onStateChange?: (e: { data: number; target: YTPlayer }) => void;
            onError?: (e: { data: number }) => void;
          };
        }
      ) => YTPlayer;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
        CUED: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;
function loadYouTubeIframeApi(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => reject(new Error('Failed to load YouTube IFrame API'));
    document.head.appendChild(script);
  });
  return ytApiPromise;
}

/**
 * Centralized persistent media controller. Lives outside React view hierarchy so media never reloads on navigation.
 */
class PersistentPlayerManager {
  private audioEl: HTMLAudioElement | null = null;
  private videoEl: HTMLVideoElement | null = null;
  private ytHostEl: HTMLElement | null = null;
  private ytPlayer: YTPlayer | null = null;
  private ytReady = false;
  private pendingYtLoad: { videoId: string; startSeconds: number; autoplay: boolean } | null = null;

  private listeners = new Set<Listener>();
  private settings: AppSettings | null = null;
  private onTrackProgressCallback?: (item: MediaItem, time: number, deltaListenSec: number) => void;
  private onSessionSaveCallback?: (session: SavedPlaybackSession) => void;

  private timePollTimer: number | null = null;
  private stallCounter = 0;
  private lastPolledTime = 0;
  private retryCount = 0;
  private playRequest = 0;
  private radioRequest = 0;
  private advancing = false;
  private sleepInterval: number | null = null;
  private sleepTotalSec = 0;
  private sleepFadeBaseVolume = 0.85;
  private lastHistoryTick = 0;

  private state: PlayerSnapshot = {
    currentItem: null,
    queue: [],
    queueIndex: -1,
    radioLoading: false,
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    volume: 0.85,
    muted: false,
    playbackRate: 1,
    mode: 'video',
    shuffle: false,
    repeat: 'off',
    activeEngine: 'none',
    dspAvailable: false,
    trueAudioOnlyActive: false,
    modeLimitationNotice: null,
    errorMessage: null,
    selectedQuality: 'auto',
    availableQualities: [],
    sleepTimerRemainingSec: null,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.updateState({ isOnline: true });
        if (this.state.errorMessage && this.state.currentItem) {
          this.retryCurrent();
        }
      });
      window.addEventListener('offline', () => {
        this.updateState({ isOnline: false });
      });
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): PlayerSnapshot {
    return this.state;
  }

  setCallbacks(opts: {
    settings: AppSettings;
    onProgress: (item: MediaItem, time: number, deltaListenSec: number) => void;
    onSaveSession: (session: SavedPlaybackSession) => void;
  }): void {
    this.settings = opts.settings;
    this.onTrackProgressCallback = opts.onProgress;
    this.onSessionSaveCallback = opts.onSaveSession;
  }

  updateSettings(settings: AppSettings): void {
    this.settings = settings;
  }

  mountMediaElements(audioEl: HTMLAudioElement, videoEl: HTMLVideoElement, ytHostEl: HTMLElement): void {
    if (this.audioEl === audioEl && this.videoEl === videoEl && this.ytHostEl === ytHostEl) return;
    this.audioEl = audioEl;
    this.videoEl = videoEl;
    this.ytHostEl = ytHostEl;

    this.setupHtmlMediaEvents(audioEl, 'html-audio');
    this.setupHtmlMediaEvents(videoEl, 'html-video');
    this.startTicker();
    this.setupMediaSessionHandlers();
  }

  private setupHtmlMediaEvents(el: HTMLMediaElement, kind: 'html-audio' | 'html-video'): void {
    el.volume = this.state.volume;
    el.muted = this.state.muted;

    el.addEventListener('play', () => {
      if (this.state.activeEngine !== kind) return;
      this.retryCount = 0;
      this.updateState({ isPlaying: true, isBuffering: false, errorMessage: null });
      this.updateMediaSessionState('playing');
    });

    el.addEventListener('pause', () => {
      if (this.state.activeEngine !== kind) return;
      this.updateState({ isPlaying: false });
      this.updateMediaSessionState('paused');
      this.persistSession();
    });

    el.addEventListener('waiting', () => {
      if (this.state.activeEngine !== kind) return;
      this.updateState({ isBuffering: true });
    });

    el.addEventListener('playing', () => {
      if (this.state.activeEngine !== kind) return;
      this.stallCounter = 0;
      this.updateState({ isPlaying: true, isBuffering: false, errorMessage: null });
    });

    el.addEventListener('loadedmetadata', () => {
      if (this.state.activeEngine !== kind) return;
      if (Number.isFinite(el.duration) && el.duration > 0) {
        this.updateState({ duration: el.duration });
      }
      el.playbackRate = this.state.playbackRate;
      this.updateMediaSessionPosition();
    });

    el.addEventListener('timeupdate', () => {
      if (this.state.activeEngine !== kind) return;
      const t = el.currentTime || 0;
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : this.state.duration;
      this.updateState({ currentTime: t, duration: dur });
    });

    el.addEventListener('ended', () => {
      if (this.state.activeEngine !== kind) return;
      this.handleTrackEnded();
    });

    el.addEventListener('error', () => {
      if (this.state.activeEngine !== kind) return;
      this.handlePlaybackError('Stream interrupted or unavailable.');
    });
  }

  private startTicker(): void {
    if (this.timePollTimer !== null || typeof window === 'undefined') return;
    this.timePollTimer = window.setInterval(() => {
      const now = Date.now();
      // Poll YouTube IFrame player time & detect stalls
      if (this.state.activeEngine === 'youtube-iframe' && this.ytPlayer && this.ytReady) {
        try {
          const t = this.ytPlayer.getCurrentTime() || 0;
          const d = this.ytPlayer.getDuration() || this.state.duration;
          const qualities = this.ytPlayer.getAvailableQualityLevels?.() || [];
          if (Math.abs(t - this.state.currentTime) > 0.2 || d !== this.state.duration) {
            this.updateState({
              currentTime: t,
              duration: d > 0 ? d : this.state.duration,
              availableQualities: qualities.length ? qualities : this.state.availableQualities,
            });
          }
        } catch {
          // Ignore YT polling errors before ready
        }
      }

      // Stall detection for HTML media
      if (
        this.state.isPlaying &&
        (this.state.activeEngine === 'html-audio' || this.state.activeEngine === 'html-video')
      ) {
        const el = this.state.activeEngine === 'html-audio' ? this.audioEl : this.videoEl;
        if (el) {
          if (Math.abs(el.currentTime - this.lastPolledTime) < 0.01 && !el.paused) {
            this.stallCounter++;
            if (this.stallCounter >= 8 && this.state.isOnline) {
              this.stallCounter = 0;
              this.updateState({ isBuffering: true });
              const resumeAt = el.currentTime;
              el.load();
              el.currentTime = resumeAt;
              el.play().catch(() => undefined);
            }
          } else {
            this.stallCounter = 0;
            this.lastPolledTime = el.currentTime;
          }
        }
      }

      // Record listening progress every ~5 seconds while playing
      if (this.state.isPlaying && this.state.currentItem && now - this.lastHistoryTick >= 5000) {
        const deltaSec = this.lastHistoryTick === 0 ? 0 : Math.round((now - this.lastHistoryTick) / 1000);
        this.lastHistoryTick = now;
        this.onTrackProgressCallback?.(this.state.currentItem, this.state.currentTime, Math.min(10, deltaSec));
        this.persistSession();
        this.updateMediaSessionPosition();
      } else if (!this.state.isPlaying) {
        this.lastHistoryTick = now;
      }
    }, 1000);
  }

  private updateState(partial: Partial<PlayerSnapshot>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  async playItem(
    item: MediaItem,
    options?: {
      queue?: MediaItem[];
      queueIndex?: number;
      startTime?: number;
      preferredMode?: PlaybackMode;
      autoplay?: boolean;
    }
  ): Promise<void> {
    if (!isYouTubeMedia(item)) return;
    const request = ++this.playRequest;
    ++this.radioRequest;
    item = cleanMedia(item);
    const autoplay = options?.autoplay ?? true;
    const queue = (options?.queue ?? (this.state.queue.some(q => q.id === item.id) ? this.state.queue : [item, ...this.state.queue])).filter(isYouTubeMedia).map(cleanMedia);
    if (!queue.some(q => q.id === item.id)) queue.unshift(item);
    const requestedIndex = options?.queueIndex;
    const queueIndex = requestedIndex !== undefined && queue[requestedIndex]?.id === item.id ? requestedIndex : Math.max(0, queue.findIndex(q => q.id === item.id));

    const targetMode: PlaybackMode =
      options?.preferredMode ??
      (item.kind === 'music' || item.kind === 'podcast' || item.kind === 'ambient'
        ? this.state.mode === 'video' && !item.videoStreamUrl && !item.youtubeId
          ? 'audio'
          : this.state.mode
        : this.state.mode);

    this.retryCount = 0;
    this.updateState({
      currentItem: item,
      isPlaying: false,
      queue,
      queueIndex,
      radioLoading: false,
      mode: targetMode,
      currentTime: options?.startTime ?? 0,
      duration: item.duration || 0,
      isBuffering: autoplay,
      errorMessage: null,
      modeLimitationNotice: null,
    });

    this.onTrackProgressCallback?.(item, options?.startTime ?? 0, 0);

    // Enrich missing stream URLs dynamically (YouTube metadata)
    let enriched = { ...item };
    if (item.provider === 'youtube' && item.youtubeId && !item.audioStreamUrl && this.settings) {
      try {
        const details = await resolveYouTubeDetails(item.youtubeId, this.settings);
        enriched = {
          ...enriched,
          ...details,
          title: details.title || enriched.title,
          artistOrChannel: details.artistOrChannel || enriched.artistOrChannel,
          duration: details.duration || enriched.duration,
        };
      } catch {
        // Continue with YouTube IFrame
      }
    }

    if (request !== this.playRequest) return;
    enriched = cleanMedia(enriched);
    // Update item in state & queue with enriched metadata
    const nextQueue = this.state.queue.map((q) => (q.id === enriched.id ? enriched : q));
    this.updateState({ currentItem: enriched, queue: nextQueue, duration: enriched.duration || this.state.duration });

    await this.activateEngineForItem(enriched, targetMode, options?.startTime ?? 0, autoplay);
    if (request !== this.playRequest) return;
    this.updateMediaSessionMetadata(enriched);
    this.persistSession();
  }

  /** Starts the selected song immediately and fills Up Next from related tracks, not the search page. */
  async playRadio(item: MediaItem, settings: AppSettings, mode: PlaybackMode = 'audio'): Promise<void> {
    if (!isYouTubeMedia(item)) return;
    const seed: MediaItem = { ...item, kind: mode === 'audio' ? 'music' : item.kind };
    const playback = this.playItem(seed, { queue: [seed], queueIndex: 0, preferredMode: mode });
    const request = this.radioRequest;
    this.updateState({ radioLoading: true });
    try {
      const related = await contentRegistry.getRelated(seed, settings);
      if (request !== this.radioRequest) return;
      // Merge into the live queue so Play next/Add to queue actions during the request survive.
      const queue = appendRelatedTracks(seed, this.state.queue, related).map(cleanMedia);
      this.updateState({ queue });
      this.persistSession();
    } catch {
      // The selected track remains playable even if the recommendation provider is offline.
    } finally {
      if (request === this.radioRequest) this.updateState({ radioLoading: false });
    }
    await playback;
  }

  private stopAllEngines(): void {
    if (this.audioEl) {
      this.audioEl.pause();
      this.audioEl.removeAttribute('src');
      this.audioEl.load();
    }
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
    }
    if (this.ytPlayer && this.ytReady) {
      try {
        this.ytPlayer.pauseVideo();
      } catch {
        // Ignore
      }
    }
  }

  private async activateEngineForItem(
    item: MediaItem,
    mode: PlaybackMode,
    startTime: number,
    autoplay: boolean
  ): Promise<void> {
    this.stopAllEngines();

    // Case 1: Audio Mode with legitimate direct audio stream -> true audio-only + Web Audio DSP!
    if (mode === 'audio' && item.audioStreamUrl && this.audioEl) {
      this.audioEl.crossOrigin = item.isLocal ? null : 'anonymous';
      this.audioEl.src = item.audioStreamUrl;
      this.audioEl.playbackRate = this.state.playbackRate;
      const dspAttached = audioEngine.attachMediaElement(this.audioEl);
      this.updateState({
        activeEngine: 'html-audio',
        dspAvailable: dspAttached,
        trueAudioOnlyActive: true,
        modeLimitationNotice: null,
        availableQualities: (item.audioStreams || []).map((s) => s.quality),
        selectedQuality: item.audioStreams?.[0]?.quality || 'Audio Stream',
      });
      if (startTime > 0) this.audioEl.currentTime = startTime;
      if (autoplay) {
        await this.audioEl.play().catch((err) => {
          this.updateState({ isPlaying: false, isBuffering: false, errorMessage: err?.message || 'Tap Play to start audio (browser autoplay policy).' });
        });
      } else {
        this.updateState({ isPlaying: false, isBuffering: false });
      }
      return;
    }

    // Case 2: Video Mode with direct HTML5 video stream (Internet Archive / Local MP4 / Piped direct stream)
    if (mode === 'video' && item.videoStreamUrl && this.videoEl) {
      this.videoEl.crossOrigin = item.isLocal ? null : 'anonymous';
      this.videoEl.src = item.videoStreamUrl;
      this.videoEl.playbackRate = this.state.playbackRate;
      const dspAttached = audioEngine.attachMediaElement(this.videoEl);
      this.updateState({
        activeEngine: 'html-video',
        dspAvailable: dspAttached,
        trueAudioOnlyActive: false,
        modeLimitationNotice: null,
        availableQualities: (item.videoStreams || []).map((s) => s.quality),
        selectedQuality: item.videoStreams?.[0]?.quality || 'Direct Video',
      });
      if (startTime > 0) this.videoEl.currentTime = startTime;
      if (autoplay) {
        await this.videoEl.play().catch((err) => {
          this.updateState({ isPlaying: false, isBuffering: false, errorMessage: err?.message || 'Tap Play to start video.' });
        });
      } else {
        this.updateState({ isPlaying: false, isBuffering: false });
      }
      return;
    }

    // Case 3: YouTube IFrame Player (official embed playback; handles both Video & Audio-Focus UI transparently)
    if (item.youtubeId && this.ytHostEl) {
      const notice =
        mode === 'audio'
          ? 'Audio Focus UI active via YouTube IFrame: YouTube embeds do not expose an independent audio-only stream or Web Audio DSP in static browser apps.'
          : 'Playing via YouTube IFrame: Web Audio EQ/DSP is disabled because YouTube embeds run in a cross-origin sandbox.';
      this.updateState({
        activeEngine: 'youtube-iframe',
        dspAvailable: false,
        trueAudioOnlyActive: false,
        modeLimitationNotice: notice,
      });
      await this.loadYouTubeVideo(item.youtubeId, startTime, autoplay);
      return;
    }

    // Case 4: Fallback if user requested Video mode on an audio-only track (Audius/MP3)
    if (item.audioStreamUrl && this.audioEl) {
      this.audioEl.crossOrigin = item.isLocal ? null : 'anonymous';
      this.audioEl.src = item.audioStreamUrl;
      this.audioEl.playbackRate = this.state.playbackRate;
      const dspAttached = audioEngine.attachMediaElement(this.audioEl);
      this.updateState({
        activeEngine: 'html-audio',
        dspAvailable: dspAttached,
        trueAudioOnlyActive: true,
        modeLimitationNotice: mode === 'video' ? 'This track provides an audio-only stream (no video track available).' : null,
      });
      if (startTime > 0) this.audioEl.currentTime = startTime;
      if (autoplay) {
        await this.audioEl.play().catch(() => {
          this.updateState({ isPlaying: false, isBuffering: false });
        });
      } else {
        this.updateState({ isPlaying: false, isBuffering: false });
      }
      return;
    }

    this.updateState({
      activeEngine: 'none',
      isPlaying: false,
      isBuffering: false,
      errorMessage: 'No playable stream was found for this item.',
    });
  }

  private async loadYouTubeVideo(videoId: string, startSeconds: number, autoplay: boolean): Promise<void> {
    if (!this.ytHostEl) return;
    try {
      await loadYouTubeIframeApi();
    } catch (err) {
      this.updateState({
        isPlaying: false,
        isBuffering: false,
        errorMessage: err instanceof Error ? err.message : 'Unable to load YouTube Player API.',
      });
      return;
    }

    if (this.ytPlayer && this.ytReady) {
      if (autoplay) {
        this.ytPlayer.loadVideoById({ videoId, startSeconds });
      } else {
        this.ytPlayer.cueVideoById({ videoId, startSeconds });
      }
      this.ytPlayer.setVolume(Math.round(this.state.volume * 100));
      if (this.state.muted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();
      this.ytPlayer.setPlaybackRate(this.state.playbackRate);
      return;
    }

    this.pendingYtLoad = { videoId, startSeconds, autoplay };
    if (this.ytPlayer) return;

    const hostUrl = buildYouTubeEmbedOrigin(this.settings?.adAndDistractionFilter ?? true);
    this.ytPlayer = new window.YT!.Player(this.ytHostEl, {
      videoId,
      host: hostUrl,
      playerVars: {
        autoplay: autoplay ? 1 : 0,
        start: Math.floor(startSeconds),
        enablejsapi: 1,
        playsinline: 1,
        rel: 0,
        iv_load_policy: 3,
        origin: window.location.origin,
      },
      events: {
        onReady: (e) => {
          this.ytReady = true;
          e.target.setVolume(Math.round(this.state.volume * 100));
          if (this.state.muted) e.target.mute();
          e.target.setPlaybackRate(this.state.playbackRate);
          if (this.pendingYtLoad) {
            const { videoId: vid, startSeconds: st, autoplay: ap } = this.pendingYtLoad;
            this.pendingYtLoad = null;
            if (vid !== videoId) {
              if (ap) e.target.loadVideoById({ videoId: vid, startSeconds: st });
              else e.target.cueVideoById({ videoId: vid, startSeconds: st });
            }
          }
          this.updateState({ isBuffering: false });
        },
        onStateChange: (e) => {
          const PS = window.YT?.PlayerState;
          if (!PS || this.state.activeEngine !== 'youtube-iframe') return;
          if (e.data === PS.PLAYING) {
            this.retryCount = 0;
            this.updateState({
              isPlaying: true,
              isBuffering: false,
              errorMessage: null,
              duration: e.target.getDuration() || this.state.duration,
            });
            this.updateMediaSessionState('playing');
          } else if (e.data === PS.PAUSED) {
            this.updateState({ isPlaying: false, isBuffering: false });
            this.updateMediaSessionState('paused');
            this.persistSession();
          } else if (e.data === PS.BUFFERING) {
            this.updateState({ isBuffering: true });
          } else if (e.data === PS.ENDED) {
            this.handleTrackEnded();
          }
        },
        onError: (e) => {
          if (this.state.activeEngine !== 'youtube-iframe') return;
          const code = e.data;
          const msg =
            code === 101 || code === 150
              ? 'This YouTube video has embedding disabled by its uploader.'
              : code === 100
              ? 'Video is unavailable or private.'
              : 'YouTube playback error occurred.';
          this.handlePlaybackError(msg, code === 101 || code === 150);
        },
      },
    });
  }

  private handlePlaybackError(message: string, skipRetry = false): void {
    if (!skipRetry && this.retryCount < 2 && this.state.currentItem && this.state.isOnline) {
      this.retryCount++;
      this.updateState({ isBuffering: true, errorMessage: `Reconnecting (${this.retryCount}/2)...` });
      window.setTimeout(() => {
        if (this.state.currentItem) {
          this.activateEngineForItem(this.state.currentItem, this.state.mode, this.state.currentTime, true);
        }
      }, 1500 * this.retryCount);
      return;
    }

    this.updateState({ isPlaying: false, isBuffering: false, errorMessage: message });
    // Auto-advance if queue has next track and continuous playback is enabled
    if (this.settings?.autoplay && this.state.queue.length > 1 && this.state.queueIndex < this.state.queue.length - 1) {
      window.setTimeout(() => {
        this.nextTrack();
      }, 2200);
    }
  }

  async toggleMode(nextMode?: PlaybackMode): Promise<void> {
    const target: PlaybackMode = nextMode || (this.state.mode === 'video' ? 'audio' : 'video');
    if (target === this.state.mode && this.state.currentItem) return;

    const item = this.state.currentItem;
    const savedTime = this.state.currentTime;
    const wasPlaying = this.state.isPlaying;
    this.updateState({ mode: target });

    if (!item) {
      this.persistSession();
      return;
    }

    // If switching between true independent audio and video streams (or YouTube IFrame <-> Piped audio stream), preserve timestamp seamlessly
    const canSwapDirectly =
      (target === 'audio' && Boolean(item.audioStreamUrl) && this.state.activeEngine !== 'html-audio') ||
      (target === 'video' && (Boolean(item.videoStreamUrl) || Boolean(item.youtubeId)) && this.state.activeEngine !== 'html-video' && this.state.activeEngine !== 'youtube-iframe');

    if (canSwapDirectly) {
      await this.activateEngineForItem(item, target, savedTime, wasPlaying);
    } else if (item.youtubeId && !item.audioStreamUrl) {
      this.updateState({
        modeLimitationNotice:
          target === 'audio'
            ? 'Audio Focus mode active: YouTube embed continues playing at exact timestamp (no separate audio-only stream exposed by YouTube IFrame).'
            : null,
      });
    }
    this.persistSession();
  }

  togglePlayPause(): void {
    if (!this.state.currentItem) return;
    if (this.state.activeEngine === 'html-audio' && this.audioEl) {
      if (this.audioEl.paused) this.audioEl.play().catch(() => undefined);
      else this.audioEl.pause();
    } else if (this.state.activeEngine === 'html-video' && this.videoEl) {
      if (this.videoEl.paused) this.videoEl.play().catch(() => undefined);
      else this.videoEl.pause();
    } else if (this.state.activeEngine === 'youtube-iframe' && this.ytPlayer && this.ytReady) {
      if (this.state.isPlaying) this.ytPlayer.pauseVideo();
      else this.ytPlayer.playVideo();
    } else {
      this.playItem(this.state.currentItem, { startTime: this.state.currentTime, autoplay: true });
    }
  }

  seekTo(seconds: number): void {
    const clamped = Math.max(0, this.state.duration > 0 ? Math.min(seconds, this.state.duration) : seconds);
    this.updateState({ currentTime: clamped });
    if (this.state.activeEngine === 'html-audio' && this.audioEl) {
      this.audioEl.currentTime = clamped;
    } else if (this.state.activeEngine === 'html-video' && this.videoEl) {
      this.videoEl.currentTime = clamped;
    } else if (this.state.activeEngine === 'youtube-iframe' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.seekTo(clamped, true);
    }
    this.updateMediaSessionPosition();
  }

  setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.sleepFadeBaseVolume = clamped;
    if (this.audioEl) this.audioEl.volume = clamped;
    if (this.videoEl) this.videoEl.volume = clamped;
    if (this.ytPlayer && this.ytReady) this.ytPlayer.setVolume(Math.round(clamped * 100));
    this.updateState({ volume: clamped, muted: clamped === 0 ? this.state.muted : false });
    this.persistSession();
  }

  toggleMute(): void {
    const nextMuted = !this.state.muted;
    if (this.audioEl) this.audioEl.muted = nextMuted;
    if (this.videoEl) this.videoEl.muted = nextMuted;
    if (this.ytPlayer && this.ytReady) {
      if (nextMuted) this.ytPlayer.mute();
      else this.ytPlayer.unMute();
    }
    this.updateState({ muted: nextMuted });
  }

  setPlaybackRate(rate: number): void {
    const clamped = Math.max(0.25, Math.min(3, rate));
    if (this.audioEl) this.audioEl.playbackRate = clamped;
    if (this.videoEl) this.videoEl.playbackRate = clamped;
    if (this.ytPlayer && this.ytReady) this.ytPlayer.setPlaybackRate(clamped);
    this.updateState({ playbackRate: clamped });
    this.persistSession();
  }

  setQuality(quality: string): void {
    this.updateState({ selectedQuality: quality });
    const item = this.state.currentItem;
    if (!item) return;

    if (this.state.activeEngine === 'youtube-iframe' && this.ytPlayer && this.ytReady) {
      this.ytPlayer.setPlaybackQuality(quality);
    } else if (this.state.activeEngine === 'html-video' && this.videoEl && item.videoStreams) {
      const match = item.videoStreams.find((s) => s.quality === quality);
      if (match) {
        const t = this.videoEl.currentTime;
        const playing = !this.videoEl.paused;
        this.videoEl.src = match.url;
        this.videoEl.currentTime = t;
        if (playing) this.videoEl.play().catch(() => undefined);
      }
    } else if (this.state.activeEngine === 'html-audio' && this.audioEl && item.audioStreams) {
      const match = item.audioStreams.find((s) => s.quality === quality);
      if (match) {
        const t = this.audioEl.currentTime;
        const playing = !this.audioEl.paused;
        this.audioEl.src = match.url;
        this.audioEl.currentTime = t;
        if (playing) this.audioEl.play().catch(() => undefined);
      }
    }
  }

  addToQueue(item: MediaItem, playNext = false): void {
    if (!isYouTubeMedia(item)) return;
    item = cleanMedia(item);
    const queue = [...this.state.queue];
    if (playNext && this.state.queueIndex >= 0) {
      queue.splice(this.state.queueIndex + 1, 0, item);
    } else {
      queue.push(item);
    }
    this.updateState({ queue });
    if (!this.state.currentItem) {
      this.playItem(item, { queue, queueIndex: 0 });
    }
    this.persistSession();
  }

  removeFromQueue(index: number): void {
    if (index < 0 || index >= this.state.queue.length || index === this.state.queueIndex) return;
    const queue = this.state.queue.filter((_, idx) => idx !== index);
    let queueIndex = this.state.queueIndex;
    if (index < queueIndex) queueIndex--;
    else if (index === queueIndex) queueIndex = Math.min(queueIndex, queue.length - 1);
    this.updateState({ queue, queueIndex });
    this.persistSession();
  }

  reorderQueue(fromIndex: number, toIndex: number): void {
    if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= this.state.queue.length || toIndex >= this.state.queue.length) return;
    const queue = [...this.state.queue];
    const [moved] = queue.splice(fromIndex, 1);
    if (!moved) return;
    queue.splice(toIndex, 0, moved);
    const oldIndex = this.state.queueIndex;
    const newIndex = fromIndex === oldIndex ? toIndex : fromIndex < oldIndex && toIndex >= oldIndex ? oldIndex - 1 : fromIndex > oldIndex && toIndex <= oldIndex ? oldIndex + 1 : oldIndex;
    this.updateState({ queue, queueIndex: newIndex });
    this.persistSession();
  }

  clearQueue(): void {
    ++this.radioRequest;
    const cur = this.state.currentItem;
    this.updateState({ queue: cur ? [cur] : [], queueIndex: cur ? 0 : -1, radioLoading: false });
    this.persistSession();
  }

  toggleShuffle(): void {
    this.updateState({ shuffle: !this.state.shuffle });
    this.persistSession();
  }

  cycleRepeat(): void {
    const order: RepeatMode[] = ['off', 'all', 'one'];
    const next = order[(order.indexOf(this.state.repeat) + 1) % order.length];
    this.updateState({ repeat: next });
    this.persistSession();
  }

  private handleTrackEnded(): void {
    if (this.state.repeat === 'one' && this.state.currentItem) {
      void this.activateEngineForItem(this.state.currentItem, this.state.mode, 0, true);
      return;
    }
    if (this.settings?.autoplay === false && this.state.repeat === 'off') {
      this.updateState({ isPlaying: false });
      return;
    }
    this.nextTrack();
  }

  nextTrack(): void {
    const { queue, queueIndex, shuffle, repeat } = this.state;
    if (!queue.length || this.advancing) return;

    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      do {
        nextIdx = Math.floor(Math.random() * queue.length);
      } while (nextIdx === queueIndex);
    } else if (nextIdx >= queue.length) {
      if (repeat === 'all') nextIdx = 0;
      else {
        if (this.settings?.continuousQueue && this.state.currentItem?.kind === 'music') {
          void this.extendAndAdvance();
        } else this.updateState({ isPlaying: false });
        return;
      }
    }
    this.playItem(queue[nextIdx], { queue, queueIndex: nextIdx, startTime: 0, autoplay: true, preferredMode: this.state.mode });
  }

  private async extendAndAdvance(): Promise<void> {
    const seed = this.state.currentItem;
    const settings = this.settings;
    if (!seed || !settings || this.advancing) return;
    this.advancing = true;
    const request = this.radioRequest;
    this.updateState({ radioLoading: true });
    try {
      const related = await contentRegistry.getRelated(seed, settings);
      if (request !== this.radioRequest || this.state.currentItem?.id !== seed.id) return;
      const queue = appendRelatedTracks(seed, this.state.queue, related).map(cleanMedia);
      const next = this.state.queueIndex + 1;
      if (queue[next]) await this.playItem(queue[next], { queue, queueIndex: next, preferredMode: this.state.mode });
      else this.updateState({ isPlaying: false });
    } catch { if (request === this.radioRequest) this.updateState({ isPlaying: false }); }
    finally {
      this.advancing = false;
      if (request === this.radioRequest) this.updateState({ radioLoading: false });
    }
  }

  prevTrack(): void {
    if (this.state.currentTime > 4) {
      this.seekTo(0);
      return;
    }
    const { queue, queueIndex, repeat } = this.state;
    if (!queue.length) return;
    let prevIdx = queueIndex - 1;
    if (prevIdx < 0) prevIdx = repeat === 'all' ? queue.length - 1 : 0;
    this.playItem(queue[prevIdx], { queue, queueIndex: prevIdx, startTime: 0, autoplay: true, preferredMode: this.state.mode });
  }

  retryCurrent(): void {
    if (!this.state.currentItem) return;
    this.retryCount = 0;
    this.activateEngineForItem(this.state.currentItem, this.state.mode, this.state.currentTime, true);
  }

  setSleepTimer(minutes: number | null): void {
    if (this.sleepInterval !== null) {
      clearInterval(this.sleepInterval);
      this.sleepInterval = null;
    }
    if (!minutes || minutes <= 0) {
      this.updateState({ sleepTimerRemainingSec: null });
      return;
    }
    this.sleepTotalSec = minutes * 60;
    this.sleepFadeBaseVolume = this.state.volume;
    this.updateState({ sleepTimerRemainingSec: this.sleepTotalSec });

    this.sleepInterval = window.setInterval(() => {
      const rem = (this.state.sleepTimerRemainingSec ?? 0) - 1;
      if (rem <= 0) {
        clearInterval(this.sleepInterval!);
        this.sleepInterval = null;
        if (this.state.isPlaying) this.togglePlayPause();
        this.setVolume(this.sleepFadeBaseVolume); // restore base volume for next session
        this.updateState({ sleepTimerRemainingSec: null });
        return;
      }
      // Gradual volume fade during final 30 seconds
      if (rem <= 30) {
        const factor = rem / 30;
        const faded = Math.max(0.02, this.sleepFadeBaseVolume * factor);
        if (this.audioEl) this.audioEl.volume = faded;
        if (this.videoEl) this.videoEl.volume = faded;
        if (this.ytPlayer && this.ytReady) this.ytPlayer.setVolume(Math.round(faded * 100));
      }
      this.updateState({ sleepTimerRemainingSec: rem });
    }, 1000);
  }

  restoreSession(session: SavedPlaybackSession): void {
    if (!session.currentItem || !isYouTubeMedia(session.currentItem)) return;
    ++this.playRequest;
    ++this.radioRequest;
    const current = cleanMedia(session.currentItem);
    const queue = (session.queue || [current]).filter(isYouTubeMedia).map(cleanMedia);
    if (!queue.some(q => q.id === current.id)) queue.unshift(current);
    this.updateState({
      currentItem: current,
      radioLoading: false,
      queue,
      queueIndex: Math.max(0, queue.findIndex(q => q.id === current.id)),
      currentTime: session.currentTime || 0,
      duration: session.currentItem.duration || 0,
      mode: session.mode || 'video',
      volume: session.volume ?? 0.85,
      muted: session.muted ?? false,
      shuffle: session.shuffle ?? false,
      repeat: session.repeat || 'off',
      playbackRate: session.playbackRate || 1,
    });
    this.activateEngineForItem(current, session.mode || 'video', session.currentTime || 0, false);
    this.updateMediaSessionMetadata(current);
  }

  private persistSession(): void {
    this.onSessionSaveCallback?.({
      currentItem: this.state.currentItem,
      queue: this.state.queue,
      queueIndex: this.state.queueIndex,
      currentTime: this.state.currentTime,
      mode: this.state.mode,
      volume: this.state.volume,
      muted: this.state.muted,
      shuffle: this.state.shuffle,
      repeat: this.state.repeat,
      playbackRate: this.state.playbackRate,
      updatedAt: Date.now(),
    });
  }

  private setupMediaSessionHandlers(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    const ms = navigator.mediaSession;
    const safeHandler = (action: MediaSessionAction, fn: MediaSessionActionHandler) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        // Unsupported action on current browser
      }
    };
    safeHandler('play', () => {
      if (!this.state.isPlaying) this.togglePlayPause();
    });
    safeHandler('pause', () => {
      if (this.state.isPlaying) this.togglePlayPause();
    });
    safeHandler('previoustrack', () => this.prevTrack());
    safeHandler('nexttrack', () => this.nextTrack());
    safeHandler('seekbackward', (details) => this.seekTo(this.state.currentTime - (details.seekOffset || 10)));
    safeHandler('seekforward', (details) => this.seekTo(this.state.currentTime + (details.seekOffset || 10)));
    safeHandler('seekto', (details) => {
      if (typeof details.seekTime === 'number') this.seekTo(details.seekTime);
    });
    safeHandler('stop', () => {
      if (this.state.isPlaying) this.togglePlayPause();
    });
  }

  private updateMediaSessionMetadata(item: MediaItem): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      const art = item.artworkLarge || item.thumbnail;
      navigator.mediaSession.metadata = new MediaMetadata({
        title: item.title,
        artist: item.artistOrChannel,
        album: item.album || 'JTube Streaming',
        artwork: art
          ? [
              { src: art, sizes: '192x192', type: 'image/jpeg' },
              { src: art, sizes: '512x512', type: 'image/jpeg' },
            ]
          : [],
      });
    } catch {
      // Ignore MediaMetadata errors
    }
  }

  private updateMediaSessionState(state: MediaSessionPlaybackState): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // Ignore
    }
  }

  private updateMediaSessionPosition(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!navigator.mediaSession.setPositionState) return;
    if (!Number.isFinite(this.state.duration) || this.state.duration <= 0) return;
    try {
      navigator.mediaSession.setPositionState({
        duration: this.state.duration,
        playbackRate: this.state.playbackRate,
        position: Math.min(this.state.duration, Math.max(0, this.state.currentTime)),
      });
    } catch {
      // Ignore invalid position errors
    }
  }

  getActiveVideoElement(): HTMLVideoElement | null {
    return this.videoEl;
  }
}

export const playerManager = new PersistentPlayerManager();
