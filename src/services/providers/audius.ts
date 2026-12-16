import type { ChannelOrArtistProfile, MediaItem } from '../../types/media';
import { apiCache } from '../cache';
import { sanitizeExternalUrl, sanitizeMediaText } from '../privacyFilter';
import { fetchJsonWithTimeout, type ContentProvider, type SearchOptions } from './types';

const APP_NAME = 'JTube';
const FALLBACK_HOSTS = [
  'https://discoveryprovider.audius.co',
  'https://discoveryprovider2.audius.co',
  'https://discoveryprovider3.audius.co',
];

let cachedHost: string | null = null;

async function getAudiusHost(): Promise<string> {
  if (cachedHost) return cachedHost;
  try {
    const res = await fetchJsonWithTimeout<{ data: string[] }>('https://api.audius.co', 4500);
    if (Array.isArray(res.data) && res.data.length > 0) {
      cachedHost = res.data[0];
      return cachedHost;
    }
  } catch {
    // Fallback to known discovery nodes
  }
  return FALLBACK_HOSTS[0];
}

interface AudiusArtwork {
  '150x150'?: string;
  '480x480'?: string;
  '1000x1000'?: string;
}

interface AudiusUser {
  id: string;
  name: string;
  handle: string;
  bio?: string;
  follower_count?: number;
  is_verified?: boolean;
  profile_picture?: AudiusArtwork;
  cover_photo?: { '640x'?: string; '2000x'?: string };
}

interface AudiusTrack {
  id: string;
  title: string;
  duration: number;
  genre?: string;
  mood?: string;
  release_date?: string;
  play_count?: number;
  description?: string;
  tags?: string;
  artwork?: AudiusArtwork;
  user?: AudiusUser;
}

function mapAudiusTrack(t: AudiusTrack, host: string): MediaItem {
  const thumb = sanitizeExternalUrl(t.artwork?.['480x480'] || t.artwork?.['150x150'] || t.user?.profile_picture?.['480x480']) || '';
  const large = sanitizeExternalUrl(t.artwork?.['1000x1000'] || t.artwork?.['480x480']) || thumb;
  const streamUrl = `${host}/v1/tracks/${encodeURIComponent(t.id)}/stream?app_name=${APP_NAME}`;
  const releaseYear = t.release_date ? new Date(t.release_date).getFullYear() : undefined;

  return {
    id: `audius:${t.id}`,
    provider: 'audius',
    providerId: t.id,
    kind: 'music',
    title: sanitizeMediaText(t.title, 180) || 'Untitled Track',
    artistOrChannel: sanitizeMediaText(t.user?.name || t.user?.handle || 'Unknown Artist', 120),
    channelId: t.user?.id ? `audius:${t.user.id}` : undefined,
    genre: sanitizeMediaText(t.genre, 60) || undefined,
    mood: sanitizeMediaText(t.mood, 60) || undefined,
    releaseDate: t.release_date,
    releaseYear: releaseYear && !Number.isNaN(releaseYear) ? releaseYear : undefined,
    duration: Number(t.duration) || 0,
    thumbnail: thumb,
    artworkLarge: large,
    description: sanitizeMediaText(t.description, 800),
    views: t.play_count,
    publishedAt: t.release_date,
    tags: t.tags ? t.tags.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    audioStreamUrl: streamUrl,
    audioStreams: [
      {
        url: streamUrl,
        quality: '320kbps MP3',
        mimeType: 'audio/mpeg',
        bitrate: 320,
        isAudioOnly: true,
      },
    ],
    externalUrl: `https://audius.co/tracks/${encodeURIComponent(t.id)}`,
    supportsWebAudioDsp: true,
    supportsTrueAudioOnly: true,
  };
}

export const audiusProvider: ContentProvider = {
  id: 'audius',
  label: 'Audius Open Music',

  async search({ query, limit = 20 }: SearchOptions): Promise<MediaItem[]> {
    const cleanQ = query.trim();
    if (!cleanQ) return [];
    return apiCache.dedupe(`audius:search:${cleanQ}:${limit}`, 3 * 60 * 1000, async () => {
      const host = await getAudiusHost();
      const url = `${host}/v1/tracks/search?query=${encodeURIComponent(cleanQ)}&app_name=${APP_NAME}&limit=${limit}`;
      const res = await fetchJsonWithTimeout<{ data: AudiusTrack[] }>(url, 8000);
      return (res.data || []).map((t) => mapAudiusTrack(t, host));
    });
  },

  async getTrending(_kind, genre): Promise<MediaItem[]> {
    const g = genre && genre !== 'All' ? `&genre=${encodeURIComponent(genre)}` : '';
    return apiCache.dedupe(`audius:trending:${genre || 'all'}`, 5 * 60 * 1000, async () => {
      const host = await getAudiusHost();
      const url = `${host}/v1/tracks/trending?app_name=${APP_NAME}&limit=24${g}`;
      const res = await fetchJsonWithTimeout<{ data: AudiusTrack[] }>(url, 8000);
      return (res.data || []).map((t) => mapAudiusTrack(t, host));
    });
  },

  async getRelated(item: MediaItem): Promise<MediaItem[]> {
    const q = item.genre || item.artistOrChannel || 'electronic';
    const items = await this.search({ query: q, limit: 14 });
    return items.filter((i) => i.id !== item.id);
  },

  async getProfile(channelId: string): Promise<ChannelOrArtistProfile | null> {
    const userId = channelId.replace(/^audius:/, '');
    return apiCache.dedupe(`audius:user:${userId}`, 5 * 60 * 1000, async () => {
      const host = await getAudiusHost();
      const [userRes, tracksRes] = await Promise.all([
        fetchJsonWithTimeout<{ data: AudiusUser }>(`${host}/v1/users/${encodeURIComponent(userId)}?app_name=${APP_NAME}`),
        fetchJsonWithTimeout<{ data: AudiusTrack[] }>(`${host}/v1/users/${encodeURIComponent(userId)}/tracks?app_name=${APP_NAME}&limit=30`),
      ]);
      const u = userRes.data;
      if (!u) return null;
      return {
        id: `audius:${u.id}`,
        provider: 'audius',
        providerId: u.id,
        name: sanitizeMediaText(u.name || u.handle, 120),
        avatar: sanitizeExternalUrl(u.profile_picture?.['480x480'] || u.profile_picture?.['150x150']),
        banner: sanitizeExternalUrl(u.cover_photo?.['2000x'] || u.cover_photo?.['640x']),
        description: sanitizeMediaText(u.bio, 1000),
        subscribersOrFollowers: u.follower_count,
        verified: u.is_verified,
        items: (tracksRes.data || []).map((t) => mapAudiusTrack(t, host)),
      };
    });
  },
};
