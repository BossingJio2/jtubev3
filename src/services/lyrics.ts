import type { LyricLine, LyricsResult, MediaItem } from '../types/media';
import { apiCache } from './cache';
import { fetchJsonWithTimeout } from './providers/types';

interface LrcLibRecord {
  id: number;
  trackName: string;
  artistName: string;
  albumName?: string;
  duration?: number;
  plainLyrics?: string;
  syncedLyrics?: string;
}

/**
 * Parses standard LRC format (`[mm:ss.xx] Line text`) into sorted LyricLine entries.
 */
export function parseLrcLyrics(lrc: string): LyricLine[] {
  if (!lrc) return [];
  const lines: LyricLine[] = [];
  const tagRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const rawLine of lrc.split(/\r?\n/)) {
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    tagRegex.lastIndex = 0;

    while ((match = tagRegex.exec(rawLine)) !== null) {
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const fracRaw = match[3] || '0';
      const frac = Number(fracRaw) / Math.pow(10, fracRaw.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    const text = rawLine.replace(tagRegex, '').trim();
    if (timestamps.length > 0 && text) {
      for (const t of timestamps) {
        lines.push({ time: Number(t.toFixed(3)), text });
      }
    }
  }

  return lines.sort((a, b) => a.time - b.time);
}

/**
 * Returns the active lyric index and intra-line karaoke progress (0..1) for a given playback time.
 */
export function getActiveLyricState(lines: LyricLine[], currentTime: number): {
  activeIndex: number;
  lineProgress: number;
} {
  if (!lines.length || lines[0].time < 0) {
    return { activeIndex: -1, lineProgress: 0 };
  }
  let activeIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].time <= currentTime + 0.15) {
      activeIndex = i;
    } else {
      break;
    }
  }
  if (activeIndex === -1) return { activeIndex: -1, lineProgress: 0 };

  const start = lines[activeIndex].time;
  const end = lines[activeIndex + 1]?.time ?? start + 4;
  const span = Math.max(0.5, end - start);
  const lineProgress = Math.max(0, Math.min(1, (currentTime - start) / span));
  return { activeIndex, lineProgress };
}

function cleanTrackTitleForLyrics(raw: string): string {
  return raw
    .replace(/\([^)]*(official|audio|video|lyrics|hd|4k|remaster|visualizer|feat\.[^)]*)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|audio|video|lyrics|hd|4k|remaster)[^\]]*\]/gi, '')
    .replace(/\s+-\s+(official|audio|lyric|music)\s+video.*$/i, '')
    .trim();
}

export async function fetchLyricsForItem(item: MediaItem): Promise<LyricsResult | null> {
  const cleanedTitle = cleanTrackTitleForLyrics(item.title);
  const artist = item.artistOrChannel || '';
  const cacheKey = `lyrics:${cleanedTitle.toLowerCase()}:${artist.toLowerCase()}`;

  return apiCache.dedupe(cacheKey, 30 * 60 * 1000, async () => {
    try {
      // 1. Exact lookup on LRCLIB when artist & duration are known
      if (artist && cleanedTitle) {
        const params = new URLSearchParams({
          track_name: cleanedTitle,
          artist_name: artist,
        });
        if (item.album) params.set('album_name', item.album);
        if (item.duration > 0) params.set('duration', String(Math.round(item.duration)));

        try {
          const exact = await fetchJsonWithTimeout<LrcLibRecord>(`https://lrclib.net/api/get?${params.toString()}`, 5000);
          if (exact && (exact.syncedLyrics || exact.plainLyrics)) {
            return formatLrcRecord(exact);
          }
        } catch {
          // Fall through to search endpoint
        }
      }

      // 2. Fuzzy search on LRCLIB
      const q = `${cleanedTitle} ${artist}`.trim();
      if (!q) return null;
      const results = await fetchJsonWithTimeout<LrcLibRecord[]>(
        `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`,
        6000
      );
      if (!Array.isArray(results) || results.length === 0) return null;

      // Prefer synced lyrics if available
      const best = results.find((r) => Boolean(r.syncedLyrics)) || results.find((r) => Boolean(r.plainLyrics));
      return best ? formatLrcRecord(best) : null;
    } catch {
      return null;
    }
  });
}

function formatLrcRecord(rec: LrcLibRecord): LyricsResult {
  if (rec.syncedLyrics) {
    const parsed = parseLrcLyrics(rec.syncedLyrics);
    if (parsed.length > 0) {
      return {
        trackName: rec.trackName,
        artistName: rec.artistName,
        albumName: rec.albumName,
        duration: rec.duration,
        synced: true,
        lines: parsed,
        plainText: rec.plainLyrics || parsed.map((l) => l.text).join('\n'),
        source: 'LRCLIB (Synced)',
      };
    }
  }
  const plain = rec.plainLyrics || '';
  return {
    trackName: rec.trackName,
    artistName: rec.artistName,
    albumName: rec.albumName,
    duration: rec.duration,
    synced: false,
    lines: plain
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((text) => ({ time: -1, text })),
    plainText: plain,
    source: 'LRCLIB (Plain)',
  };
}
