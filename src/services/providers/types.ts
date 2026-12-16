import type { AppSettings, ChannelOrArtistProfile, MediaItem, MediaKind } from '../../types/media';

export interface SearchOptions {
  query: string;
  kind?: MediaKind | 'all';
  limit?: number;
  category?: string;
  year?: number;
  settings?: AppSettings;
}

export interface ContentProvider {
  id: string;
  label: string;
  search(options: SearchOptions): Promise<MediaItem[]>;
  getTrending?(kind: MediaKind | 'all', category?: string, settings?: AppSettings): Promise<MediaItem[]>;
  getRelated?(item: MediaItem, settings?: AppSettings): Promise<MediaItem[]>;
  getProfile?(channelId: string, settings?: AppSettings): Promise<ChannelOrArtistProfile | null>;
}

export async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 8000, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
    }
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
