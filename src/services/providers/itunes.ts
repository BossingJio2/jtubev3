import type { MediaItem } from '../../types/media';
import { apiCache } from '../cache';
import { sanitizeExternalUrl, sanitizeMediaText } from '../privacyFilter';
import { fetchJsonWithTimeout } from './types';

interface ITunesResult {
  trackId?: number;
  collectionId?: number;
  artistId?: number;
  trackName?: string;
  collectionName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  releaseDate?: string;
  primaryGenreName?: string;
}

/**
 * Queries real music metadata & 30-second AAC previews from the public iTunes Search API
 * and Wikipedia artist summaries for rich Music Mode info & Time Machine discovery.
 */
export async function searchITunesMetadata(query: string, limit = 15): Promise<MediaItem[]> {
  if (!query.trim()) return [];
  return apiCache.dedupe(`itunes:search:${query}:${limit}`, 10 * 60 * 1000, async () => {
    try {
      const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=music&entity=song&limit=${limit}`;
      const res = await fetchJsonWithTimeout<{ results: ITunesResult[] }>(url, 6000);
      return (res.results || [])
        .filter((r) => Boolean(r.trackName && r.previewUrl))
        .map((r) => {
          const art = sanitizeExternalUrl(r.artworkUrl100?.replace('100x100bb', '600x600bb'));
          const year = r.releaseDate ? new Date(r.releaseDate).getFullYear() : undefined;
          const preview = sanitizeExternalUrl(r.previewUrl);
          return {
            id: `itunes:${r.trackId}`,
            provider: 'itunes',
            providerId: String(r.trackId),
            kind: 'music',
            title: sanitizeMediaText(r.trackName, 160),
            artistOrChannel: sanitizeMediaText(r.artistName, 120),
            album: sanitizeMediaText(r.collectionName, 160),
            genre: sanitizeMediaText(r.primaryGenreName, 60),
            releaseDate: r.releaseDate?.slice(0, 10),
            releaseYear: year && !Number.isNaN(year) ? year : undefined,
            duration: Math.round((r.trackTimeMillis || 30000) / 1000),
            thumbnail: art,
            artworkLarge: art,
            description: 'Metadata from Apple iTunes Directory (30s preview stream — search in JTube to pair full Audius/YouTube stream).',
            audioStreamUrl: preview,
            audioStreams: preview
              ? [{ url: preview, quality: '256kbps AAC Preview', mimeType: 'audio/mp4', isAudioOnly: true }]
              : [],
            supportsWebAudioDsp: true,
            supportsTrueAudioOnly: true,
          };
        });
    } catch {
      return [];
    }
  });
}

export async function fetchArtistBio(artistName: string): Promise<{ summary: string; url?: string } | null> {
  const clean = artistName.trim();
  if (!clean) return null;
  return apiCache.dedupe(`wiki:bio:${clean.toLowerCase()}`, 30 * 60 * 1000, async () => {
    try {
      const searchUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(clean.replace(/\s+/g, '_'))}`;
      const res = await fetchJsonWithTimeout<{ extract?: string; content_urls?: { desktop?: { page?: string } }; type?: string }>(
        searchUrl,
        5000
      );
      if (res.extract && res.type !== 'disambiguation') {
        return {
          summary: sanitizeMediaText(res.extract, 1200),
          url: sanitizeExternalUrl(res.content_urls?.desktop?.page),
        };
      }
      return null;
    } catch {
      return null;
    }
  });
}

export async function fetchSearchSuggestions(query: string): Promise<string[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  return apiCache.dedupe(`suggest:${q.toLowerCase()}`, 5 * 60 * 1000, async () => {
    try {
      // Wikipedia OpenSearch & Audius/iTunes live prefix completion (no API key needed, CORS-safe)
      const [itunesRes, wikiRes] = await Promise.allSettled([
        fetchJsonWithTimeout<{ results: ITunesResult[] }>(
          `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&media=music&limit=6`,
          3500
        ),
        fetchJsonWithTimeout<[string, string[]]>(
          `https://en.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(q)}&limit=5&namespace=0&format=json&origin=*`,
          3500
        ),
      ]);

      const set = new Set<string>();
      if (itunesRes.status === 'fulfilled') {
        for (const r of itunesRes.value.results || []) {
          if (r.trackName) set.add(`${r.trackName}${r.artistName ? ` — ${r.artistName}` : ''}`);
          if (r.artistName) set.add(r.artistName);
        }
      }
      if (wikiRes.status === 'fulfilled' && Array.isArray(wikiRes.value?.[1])) {
        for (const term of wikiRes.value[1]) {
          set.add(term);
        }
      }
      return Array.from(set).slice(0, 8);
    } catch {
      return [];
    }
  });
}
