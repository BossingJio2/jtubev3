import type { AppSettings, ChannelOrArtistProfile, MediaItem, MediaKind } from '../../types/media';
import { filterMediaFeed } from '../privacyFilter';
import { appendRelatedTracks } from '../radioQueue';
import { youtubeProvider } from './youtube';

export interface UnifiedSearchResult {
  items: MediaItem[];
  providersQueried: string[];
  errors: string[];
}

/**
 * Parses natural-language search modifiers (e.g. "lofi beats under 5m", "jazz 1990s", "live concert video").
 */
export function parseNaturalLanguageQuery(rawQuery: string): {
  cleanQuery: string;
  inferredKind?: MediaKind;
  maxDurationSeconds?: number;
  yearRange?: [number, number];
} {
  let q = rawQuery.trim();
  let inferredKind: MediaKind | undefined;
  let maxDurationSeconds: number | undefined;
  let yearRange: [number, number] | undefined;

  if (/\b(music|song|songs|track|album|audio only)\b/i.test(q)) {
    inferredKind = 'music';
  } else if (/\b(video|documentary|film|movie|vlog|tutorial)\b/i.test(q)) {
    inferredKind = 'video';
  } else if (/\b(podcast|talk|interview)\b/i.test(q)) {
    inferredKind = 'podcast';
  }

  const underMin = q.match(/\b(?:under|shorter than|<)\s*(\d+)\s*(?:m|min|minutes?)\b/i);
  if (underMin) {
    maxDurationSeconds = Number(underMin[1]) * 60;
    q = q.replace(underMin[0], '').trim();
  }

  const decadeMatch = q.match(/\b(19[2-9]0|20[0-2]0)s\b/);
  if (decadeMatch) {
    const start = Number(decadeMatch[1]);
    yearRange = [start, start + 9];
  } else {
    const yearMatch = q.match(/\b(19\d{2}|20[0-2]\d)\b/);
    if (yearMatch) {
      const yr = Number(yearMatch[1]);
      yearRange = [yr, yr];
    }
  }

  return {
    cleanQuery: q || rawQuery.trim(),
    inferredKind,
    maxDurationSeconds,
    yearRange,
  };
}

const recentQueries = new Set<string>();
export const isYouTubeMedia = (item: MediaItem): boolean =>
  item?.provider === 'youtube' && /^[a-zA-Z0-9_-]{11}$/.test(item.youtubeId || '');

const youtubeOnly = (items: MediaItem[], settings: AppSettings) =>
  filterMediaFeed([...new Map(items.filter(isYouTubeMedia).map(i => [i.id, i])).values()], settings);

export const contentRegistry = {
  async search(rawQuery: string, kind: MediaKind | 'all', settings: AppSettings): Promise<UnifiedSearchResult> {
    const parsed = parseNaturalLanguageQuery(rawQuery);
    const effectiveKind = kind === 'all' && parsed.inferredKind ? parsed.inferredKind : kind;
    try {
      const items = await youtubeProvider.search({ query: parsed.cleanQuery, kind: effectiveKind, limit: 24, settings });
      let filtered = youtubeOnly(items, settings);
      if (parsed.maxDurationSeconds) filtered = filtered.filter(i => !i.duration || i.duration <= parsed.maxDurationSeconds!);
      if (parsed.yearRange) {
        const [y0, y1] = parsed.yearRange;
        const matches = filtered.filter(i => !i.releaseYear || (i.releaseYear >= y0 && i.releaseYear <= y1));
        if (matches.length) filtered = matches;
      }
      if (rawQuery.trim()) {
        recentQueries.add(rawQuery.trim());
        if (recentQueries.size > 50) recentQueries.delete(recentQueries.values().next().value!);
      }
      return { items: filtered, providersQueried: ['YouTube'], errors: [] };
    } catch {
      return { items: [], providersQueried: ['YouTube'], errors: ['YouTube search unavailable. Check your API key or try a direct link.'] };
    }
  },
  async getVideoHome(category: string, settings: AppSettings): Promise<MediaItem[]> {
    return youtubeOnly(await (category && category !== 'All'
      ? youtubeProvider.search({ query: category, kind: 'video', limit: 24, settings })
      : youtubeProvider.getTrending!('video', category, settings)), settings);
  },
  async getMusicHome(genre: string, settings: AppSettings): Promise<MediaItem[]> {
    return youtubeOnly(await (genre && genre !== 'All'
      ? youtubeProvider.search({ query: genre + ' music', kind: 'music', limit: 24, settings })
      : youtubeProvider.getTrending!('music', genre, settings)), settings);
  },
  async getRelated(item: MediaItem, settings: AppSettings): Promise<MediaItem[]> {
    if (!isYouTubeMedia(item)) return [];
    const related = youtubeOnly(await youtubeProvider.getRelated!(item, settings), settings);
    if (item.kind !== 'music') return related.filter(i => i.id !== item.id);
    let distinct = appendRelatedTracks(item, [item], related).slice(1);
    if (distinct.length < 5) {
      const artist = item.artistOrChannel.replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
      const query = [artist, item.genre, 'similar songs'].filter(Boolean).join(' ');
      const extra = youtubeOnly(await youtubeProvider.search({ query, kind: 'music', limit: 24, settings }), settings);
      distinct = appendRelatedTracks(item, [item, ...distinct], extra).slice(1);
    }
    return distinct;
  },
  async getProfile(channelId: string, settings: AppSettings): Promise<ChannelOrArtistProfile | null> {
    if (!channelId.startsWith('youtube:')) return null;
    const profile = await youtubeProvider.getProfile!(channelId, settings);
    return profile ? { ...profile, items: youtubeOnly(profile.items, settings) } : null;
  },
  async getAutocomplete(query: string): Promise<string[]> {
    const q = query.trim().toLowerCase();
    return q.length < 2 ? [] : [...recentQueries].reverse().filter(s => s.toLowerCase().includes(q) && s.toLowerCase() !== q).slice(0, 6);
  },
  async getTimeMachine(yearOrDecade: string, settings: AppSettings): Promise<MediaItem[]> {
    return youtubeOnly(await youtubeProvider.search({ query: yearOrDecade + ' classic music hits', kind: 'music', limit: 24, settings }), settings);
  },
};
