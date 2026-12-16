import type { AppSettings, ChannelOrArtistProfile, MediaItem, MediaKind } from '../../types/media';
import { filterMediaFeed } from '../privacyFilter';
import { archiveProvider } from './archive';
import { audiusProvider } from './audius';
import { fetchSearchSuggestions, searchITunesMetadata } from './itunes';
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

export const contentRegistry = {
  async search(
    rawQuery: string,
    kind: MediaKind | 'all',
    settings: AppSettings,
    providerFilter: 'all' | 'youtube' | 'audius' | 'archive' = 'all'
  ): Promise<UnifiedSearchResult> {
    const parsed = parseNaturalLanguageQuery(rawQuery);
    const effectiveKind = kind === 'all' && parsed.inferredKind ? parsed.inferredKind : kind;
    const tasks: Array<Promise<{ name: string; items: MediaItem[] }>> = [];

    if (providerFilter === 'all' || providerFilter === 'youtube') {
      tasks.push(
        youtubeProvider.search({ query: parsed.cleanQuery, kind: effectiveKind, limit: 16, settings }).then((items) => ({
          name: 'YouTube',
          items,
        }))
      );
    }
    if (providerFilter === 'all' || providerFilter === 'audius') {
      if (effectiveKind !== 'video') {
        tasks.push(
          audiusProvider.search({ query: parsed.cleanQuery, kind: 'music', limit: 18, settings }).then((items) => ({
            name: 'Audius',
            items,
          }))
        );
      }
    }
    if (providerFilter === 'all' || providerFilter === 'archive') {
      tasks.push(
        archiveProvider.search({ query: parsed.cleanQuery, kind: effectiveKind, limit: 12, settings }).then((items) => ({
          name: 'Internet Archive',
          items,
        }))
      );
    }

    const settled = await Promise.allSettled(tasks);
    const merged: MediaItem[] = [];
    const providersQueried: string[] = [];
    const errors: string[] = [];

    for (const r of settled) {
      if (r.status === 'fulfilled') {
        providersQueried.push(r.value.name);
        merged.push(...r.value.items);
      } else {
        errors.push(r.reason instanceof Error ? r.reason.message : 'Provider request failed');
      }
    }

    // If music search returned sparse results, supplement with iTunes metadata previews
    if ((effectiveKind === 'music' || effectiveKind === 'all') && merged.length < 6) {
      const itunes = await searchITunesMetadata(parsed.cleanQuery, 10);
      if (itunes.length > 0) {
        providersQueried.push('iTunes Directory');
        merged.push(...itunes);
      }
    }

    let filtered = filterMediaFeed(merged, settings);
    if (parsed.maxDurationSeconds) {
      filtered = filtered.filter((i) => !i.duration || i.duration <= parsed.maxDurationSeconds!);
    }
    if (parsed.yearRange) {
      const [y0, y1] = parsed.yearRange;
      const yearMatched = filtered.filter((i) => !i.releaseYear || (i.releaseYear >= y0 && i.releaseYear <= y1));
      if (yearMatched.length > 0) filtered = yearMatched;
    }

    // Interleave providers cleanly so one source doesn't bury others
    const seen = new Set<string>();
    const deduped = filtered.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });

    return { items: deduped, providersQueried, errors };
  },

  async getVideoHome(category: string, settings: AppSettings): Promise<MediaItem[]> {
    const [ytRes, archiveRes] = await Promise.allSettled([
      category && category !== 'All'
        ? youtubeProvider.search({ query: category, kind: 'video', limit: 14, settings })
        : youtubeProvider.getTrending!('video', category, settings),
      archiveProvider.getTrending!('video', category === 'All' ? undefined : category, settings),
    ]);

    const items: MediaItem[] = [];
    if (ytRes.status === 'fulfilled') items.push(...ytRes.value);
    if (archiveRes.status === 'fulfilled') items.push(...archiveRes.value);
    return filterMediaFeed(items, settings);
  },

  async getMusicHome(genre: string, settings: AppSettings): Promise<MediaItem[]> {
    const [audiusRes, archiveRes, ytMusicRes] = await Promise.allSettled([
      audiusProvider.getTrending!('music', genre === 'All' ? undefined : genre, settings),
      archiveProvider.getTrending!('music', genre === 'All' ? undefined : genre, settings),
      youtubeProvider.getTrending!('music', genre, settings),
    ]);
    const items: MediaItem[] = [];
    if (audiusRes.status === 'fulfilled') items.push(...audiusRes.value);
    if (ytMusicRes.status === 'fulfilled') items.push(...ytMusicRes.value.slice(0, 8));
    if (archiveRes.status === 'fulfilled') items.push(...archiveRes.value.slice(0, 8));
    return filterMediaFeed(items, settings);
  },

  async getRelated(item: MediaItem, settings: AppSettings): Promise<MediaItem[]> {
    let related: MediaItem[] = [];
    if (item.provider === 'audius') {
      related = await audiusProvider.getRelated!(item, settings);
    } else if (item.provider === 'youtube') {
      related = await youtubeProvider.getRelated!(item, settings);
    }
    if (related.length < 6) {
      const extra = await audiusProvider.search({ query: item.genre || item.artistOrChannel || item.title, limit: 8 });
      related.push(...extra.filter((x) => x.id !== item.id));
    }
    return filterMediaFeed(related, settings);
  },

  async getProfile(channelId: string, settings: AppSettings): Promise<ChannelOrArtistProfile | null> {
    if (channelId.startsWith('audius:')) {
      return audiusProvider.getProfile!(channelId, settings);
    }
    if (channelId.startsWith('youtube:')) {
      const ytProfile = await youtubeProvider.getProfile!(channelId, settings);
      if (ytProfile) return ytProfile;
    }
    return null;
  },

  async getAutocomplete(query: string): Promise<string[]> {
    return fetchSearchSuggestions(query);
  },

  async getTimeMachine(yearOrDecade: string, settings: AppSettings): Promise<MediaItem[]> {
    const q = `${yearOrDecade} classic music hits`;
    const [audius, archive, itunes] = await Promise.allSettled([
      audiusProvider.search({ query: yearOrDecade, limit: 10 }),
      archiveProvider.search({ query: `year:${yearOrDecade.replace('s', '')}`, kind: 'all', limit: 10 }),
      searchITunesMetadata(q, 12),
    ]);
    const out: MediaItem[] = [];
    if (itunes.status === 'fulfilled') out.push(...itunes.value);
    if (archive.status === 'fulfilled') out.push(...archive.value);
    if (audius.status === 'fulfilled') out.push(...audius.value);
    return filterMediaFeed(out, settings);
  },
};
