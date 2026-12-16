export type MediaProviderId = 'youtube' | 'audius' | 'archive' | 'itunes' | 'local';
export type MediaKind = 'video' | 'music' | 'podcast' | 'ambient';
export type PlaybackMode = 'video' | 'audio';
export type RepeatMode = 'off' | 'all' | 'one';

export interface ChapterItem {
  title: string;
  startTime: number; // seconds
  endTime?: number;
}

export interface StreamOption {
  url: string;
  quality: string; // e.g., '360p', '720p', '1080p', '320kbps', '128kbps'
  mimeType?: string;
  bitrate?: number;
  isAudioOnly: boolean;
}

export interface MediaItem {
  id: string; // e.g., "youtube:dQw4w9WgXcQ", "audius:xyz", "archive:abc", "local:uuid"
  provider: MediaProviderId;
  providerId: string; // raw id on provider
  kind: MediaKind;
  title: string;
  artistOrChannel: string;
  channelId?: string;
  album?: string;
  genre?: string;
  mood?: string;
  releaseYear?: number;
  releaseDate?: string;
  duration: number; // seconds, 0 if unknown
  thumbnail: string;
  artworkLarge?: string;
  description?: string;
  views?: number;
  publishedAt?: string;
  tags?: string[];
  chapters?: ChapterItem[];
  // Direct CORS-friendly stream URLs when available (Audius, Archive, Piped/Invidious, Local)
  audioStreamUrl?: string;
  videoStreamUrl?: string;
  videoStreams?: StreamOption[];
  audioStreams?: StreamOption[];
  youtubeId?: string; // present for YouTube items or paired music videos
  externalUrl?: string;
  isLocal?: boolean;
  localFileHandle?: boolean;
  supportsWebAudioDsp: boolean;
  supportsTrueAudioOnly: boolean;
  addedAt?: number;
}

export interface ChannelOrArtistProfile {
  id: string;
  provider: MediaProviderId;
  providerId: string;
  name: string;
  avatar: string;
  banner?: string;
  description?: string;
  subscribersOrFollowers?: number;
  verified?: boolean;
  genres?: string[];
  items: MediaItem[];
  albums?: Array<{
    id: string;
    title: string;
    artwork: string;
    year?: number;
    trackCount?: number;
    tracks?: MediaItem[];
  }>;
}

export interface LyricLine {
  time: number; // seconds (-1 for unsynced)
  text: string;
}

export interface LyricsResult {
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  synced: boolean;
  lines: LyricLine[];
  plainText: string;
  source: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  artwork?: string;
  folderId?: string;
  items: MediaItem[];
  isSmart?: boolean;
  smartRule?: {
    kind?: MediaKind | 'all';
    genre?: string;
    mood?: string;
    minDuration?: number;
    maxDuration?: number;
  };
  createdAt: number;
  updatedAt: number;
}

export interface CollectionFolder {
  id: string;
  name: string;
  color: string;
  createdAt: number;
}

export interface HistoryEntry {
  item: MediaItem;
  playedAt: number;
  progressSeconds: number;
  listenDurationSeconds: number;
  playCount: number;
}

export interface EqualizerBand {
  frequency: number;
  gain: number; // -12 to +12 dB
  label: string;
}

export interface AudioDspConfig {
  enabled: boolean;
  presetName: string;
  preampDb: number; // -12 to +12
  bands: EqualizerBand[]; // 10-band graphic EQ
  parametric: {
    enabled: boolean;
    frequency: number; // 20 - 16000
    q: number; // 0.3 - 10
    gainDb: number; // -12 to +12
  };
  bassBoostDb: number; // 0 to 12
  trebleBoostDb: number; // 0 to 12
  vocalClarityDb: number; // 0 to 12
  stereoWidth: number; // 0 (mono) to 2 (wide), 1 = normal
  channelBalance: number; // -1 (left) to +1 (right)
  loudnessNormalization: boolean;
  compressorEnabled: boolean;
  limiterEnabled: boolean;
  volumeBoosterDb: number; // 0 to 9 dB with limiter protection
  crossfadeSeconds: number; // 0 to 12
}

export type ThemeMode = 'dark' | 'light' | 'amoled' | 'system' | 'dynamic';

export interface HomepageWidgetsConfig {
  showContinueWatching: boolean;
  showSmartMix: boolean;
  showTrending: boolean;
  showSubscriptions: boolean;
  showTimeMachine: boolean;
  showQuickModes: boolean;
}

export interface AppSettings {
  // Appearance
  theme: ThemeMode;
  accentColor: string;
  highContrast: boolean;
  reducedMotion: boolean;
  fontScale: number; // 0.875 to 1.25
  // Playback
  defaultMode: PlaybackMode;
  defaultQuality: 'auto' | '1080p' | '720p' | '480p' | '360p';
  autoplay: boolean;
  continuousQueue: boolean;
  backgroundPlaybackHint: boolean;
  restoreLastSession: boolean;
  playbackSpeed: number;
  // Data & Performance
  dataSaverMode: boolean;
  lowPerformanceMode: boolean;
  preloadNextTrack: boolean;
  // Privacy & Distraction Filter
  incognitoMode: boolean;
  adAndDistractionFilter: boolean;
  blockPromotionalBanners: boolean;
  stripTrackingParams: boolean;
  hideRecommendedShortsAndClutter: boolean;
  distractionFreeWatch: boolean;
  // Search & Providers
  youtubeApiKey: string;
  pipedInstances: string[];
  invidiousInstances: string[];
  preferDirectAudioStreams: boolean;
  safeSearch: boolean;
  // Notifications & Lyrics
  showUpdateNotifications: boolean;
  lyricsFontSize: number; // 14 to 34 px
  karaokeHighlight: boolean;
  // Homepage & Accessibility
  widgets: HomepageWidgetsConfig;
  shortcuts: {
    playPause: string;
    nextTrack: string;
    prevTrack: string;
    mute: string;
    toggleAudioVideo: string;
    commandPalette: string;
    theaterMode: string;
    fullscreen: string;
  };
}

export interface SavedPlaybackSession {
  currentItem: MediaItem | null;
  queue: MediaItem[];
  queueIndex: number;
  currentTime: number;
  mode: PlaybackMode;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  playbackRate: number;
  updatedAt: number;
}
