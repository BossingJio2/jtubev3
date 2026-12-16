import type { LyricLine, LyricsResult, MediaItem } from '../types/media';
import { apiCache } from './cache';
import { fetchJsonWithTimeout } from './providers/types';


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

export function getLyricsTrackInfo(item: MediaItem): { artist: string; title: string } {
  const clean = (s: string) => s
    .replace(/\([^)]*(official|audio|video|lyrics|hd|4k|remaster|visualizer)[^)]*\)/gi, '')
    .replace(/\[[^\]]*(official|audio|video|lyrics|hd|4k|remaster|visualizer)[^\]]*\]/gi, '')
    .replace(/\s+-\s+(official|audio|lyric|music)\s+video.*$/i, '')
    .trim();
  const title = clean(item.title);
  const channel = (item.artistOrChannel || '').replace(/\s*-\s*Topic$/i, '').replace(/VEVO$/i, '').trim();
  const split = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return split ? { artist: split[1].trim(), title: split[2].trim() } : { artist: channel, title };
}

export function formatImportedLyrics(text: string, item: MediaItem, source = 'Imported lyrics'): LyricsResult | null {
  const { artist, title } = getLyricsTrackInfo(item);
  const timed = parseLrcLyrics(text);
  const plain = text.replace(/^\uFEFF/, '').trim();
  const lines = timed.length ? timed : plain.split(/\r?\n/).map(s => s.trim()).filter(Boolean).map(text => ({ time: -1, text }));
  if (!lines.length) return null;
  return {
    trackName: title, artistName: artist, albumName: item.album, duration: item.duration,
    synced: timed.length > 0, lines, plainText: lines.map(l => l.text).join('\n'), source
  };
}

export async function fetchLyricsForItem(item: MediaItem): Promise<LyricsResult | null> {
  const { artist, title } = getLyricsTrackInfo(item);
  if (!artist || !title) return null;
  const key = 'lyrics:ovh:' + artist.toLowerCase() + ':' + title.toLowerCase();
  return apiCache.dedupe(key, 30 * 60 * 1000, async () => {
    try {
      const data = await fetchJsonWithTimeout<{ lyrics?: string }>(
        'https://api.lyrics.ovh/v1/' + encodeURIComponent(artist) + '/' + encodeURIComponent(title), 6500);
      if (typeof data.lyrics !== 'string' || !data.lyrics.trim()) return null;
      return formatImportedLyrics(data.lyrics, item, 'Lyrics.ovh');
    } catch {
      return null;
    }
  });
}
