import type { MediaItem, MediaKind, StreamOption } from '../../types/media';
import { apiCache } from '../cache';
import { sanitizeExternalUrl, sanitizeMediaText } from '../privacyFilter';
import { fetchJsonWithTimeout, type ContentProvider, type SearchOptions } from './types';

interface ArchiveDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  description?: string | string[];
  mediatype?: string;
  year?: string | number;
  downloads?: number;
  subject?: string | string[];
}

interface ArchiveFile {
  name: string;
  format?: string;
  length?: string;
  size?: string;
}

interface ArchiveMetadataResponse {
  metadata?: {
    identifier?: string;
    title?: string;
    creator?: string | string[];
    description?: string | string[];
    date?: string;
    year?: string;
    subject?: string | string[];
  };
  files?: ArchiveFile[];
}

function pickString(val: string | string[] | undefined, fallback = ''): string {
  if (!val) return fallback;
  return Array.isArray(val) ? val[0] || fallback : val;
}

function parseDuration(len?: string): number {
  if (!len) return 0;
  if (/^\d+(\.\d+)?$/.test(len)) return Math.round(Number(len));
  const parts = len.split(':').map(Number);
  if (parts.some(Number.isNaN)) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

export async function resolveArchiveStreams(identifier: string): Promise<{
  audioStreams: StreamOption[];
  videoStreams: StreamOption[];
  duration: number;
  description?: string;
}> {
  return apiCache.dedupe(`archive:meta:${identifier}`, 15 * 60 * 1000, async () => {
    const meta = await fetchJsonWithTimeout<ArchiveMetadataResponse>(
      `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
      8000
    );
    const files = meta.files || [];
    const audioStreams: StreamOption[] = [];
    const videoStreams: StreamOption[] = [];
    let duration = 0;

    for (const f of files) {
      const lower = f.name.toLowerCase();
      if (lower.endsWith('.mp3') || lower.endsWith('.ogg') || lower.endsWith('.m4a') || lower.endsWith('.flac')) {
        if (!duration && f.length) duration = parseDuration(f.length);
        audioStreams.push({
          url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURI(f.name)}`,
          quality: f.format || (lower.endsWith('.flac') ? 'FLAC' : 'MP3'),
          mimeType: lower.endsWith('.ogg') ? 'audio/ogg' : 'audio/mpeg',
          isAudioOnly: true,
        });
      } else if (lower.endsWith('.mp4') || lower.endsWith('.webm')) {
        if (!duration && f.length) duration = parseDuration(f.length);
        videoStreams.push({
          url: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURI(f.name)}`,
          quality: f.format || 'MP4',
          mimeType: lower.endsWith('.webm') ? 'video/webm' : 'video/mp4',
          isAudioOnly: false,
        });
      }
    }

    return {
      audioStreams: audioStreams.slice(0, 4),
      videoStreams: videoStreams.slice(0, 4),
      duration,
      description: sanitizeMediaText(pickString(meta.metadata?.description), 800),
    };
  });
}

function mapArchiveDoc(doc: ArchiveDoc, forceKind?: MediaKind): MediaItem {
  const isAudio = doc.mediatype === 'audio' || doc.mediatype === 'etree';
  const kind: MediaKind = forceKind || (isAudio ? 'music' : 'video');
  const yearNum = doc.year ? Number(String(doc.year).slice(0, 4)) : undefined;

  return {
    id: `archive:${doc.identifier}`,
    provider: 'archive',
    providerId: doc.identifier,
    kind,
    title: sanitizeMediaText(pickString(doc.title, doc.identifier), 180),
    artistOrChannel: sanitizeMediaText(pickString(doc.creator, 'Internet Archive'), 120),
    genre: sanitizeMediaText(pickString(doc.subject, isAudio ? 'Archive Audio' : 'Archive Video'), 50),
    releaseYear: yearNum && !Number.isNaN(yearNum) ? yearNum : undefined,
    duration: 0,
    thumbnail: sanitizeExternalUrl(`https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`),
    artworkLarge: sanitizeExternalUrl(`https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`),
    description: sanitizeMediaText(pickString(doc.description), 600),
    views: doc.downloads,
    externalUrl: `https://archive.org/details/${encodeURIComponent(doc.identifier)}`,
    supportsWebAudioDsp: true,
    supportsTrueAudioOnly: isAudio,
  };
}

export const archiveProvider: ContentProvider = {
  id: 'archive',
  label: 'Internet Archive',

  async search({ query, kind = 'all', limit = 16 }: SearchOptions): Promise<MediaItem[]> {
    const cleanQ = query.trim();
    if (!cleanQ) return [];
    const mediaFilter =
      kind === 'music' || kind === 'podcast' || kind === 'ambient'
        ? 'mediatype:(audio OR etree)'
        : kind === 'video'
        ? 'mediatype:(movies)'
        : 'mediatype:(movies OR audio OR etree)';

    const q = `(${cleanQ}) AND ${mediaFilter} AND format:(MP4 OR "VBR MP3" OR MP3 OR Ogg)`;
    return apiCache.dedupe(`archive:search:${kind}:${cleanQ}:${limit}`, 5 * 60 * 1000, async () => {
      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=description&fl[]=mediatype&fl[]=year&fl[]=downloads&fl[]=subject&sort[]=downloads+desc&rows=${limit}&page=1&output=json`;
      const res = await fetchJsonWithTimeout<{ response?: { docs?: ArchiveDoc[] } }>(url, 8000);
      return (res.response?.docs || []).map((d) => mapArchiveDoc(d));
    });
  },

  async getTrending(kind = 'all', category?: string): Promise<MediaItem[]> {
    const query =
      category && category !== 'All'
        ? category
        : kind === 'music'
        ? 'collection:(audio_music OR etree) AND format:("VBR MP3" OR MP3)'
        : 'collection:(opensource_movies OR prelinger OR feature_films) AND format:(MP4)';
    return apiCache.dedupe(`archive:trending:${kind}:${category || 'all'}`, 10 * 60 * 1000, async () => {
      const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(query)}&fl[]=identifier&fl[]=title&fl[]=creator&fl[]=description&fl[]=mediatype&fl[]=year&fl[]=downloads&fl[]=subject&sort[]=downloads+desc&rows=16&page=1&output=json`;
      const res = await fetchJsonWithTimeout<{ response?: { docs?: ArchiveDoc[] } }>(url, 8000);
      return (res.response?.docs || []).map((d) => mapArchiveDoc(d, kind === 'music' ? 'music' : undefined));
    });
  },
};
