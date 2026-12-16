import type { HistoryEntry, MediaItem, Playlist } from '../types/media';
import { sanitizeMediaText } from './privacyFilter';

export interface ListeningInsightsSummary {
  totalListenSeconds: number;
  totalPlays: number;
  uniqueTracks: number;
  topTracks: Array<{ item: MediaItem; playCount: number; listenSeconds: number }>;
  topArtists: Array<{ name: string; playCount: number; listenSeconds: number }>;
  topGenres: Array<{ genre: string; count: number; percentage: number }>;
  dailyActivity: Array<{ day: string; minutes: number }>;
  discoveryRatio: number; // % of unique artists vs total plays
}

export const MOOD_DEFINITIONS: Array<{
  id: string;
  label: string;
  keywords: string[];
  gradient: string;
  description: string;
}> = [
  { id: 'energetic', label: 'Energetic', keywords: ['electronic', 'dance', 'hip-hop', 'workout', 'upbeat', 'rock'], gradient: 'from-rose-500 to-amber-500', description: 'High-tempo tracks to boost energy and momentum.' },
  { id: 'focused', label: 'Focused', keywords: ['ambient', 'lo-fi', 'classical', 'instrumental', 'study', 'chill'], gradient: 'from-cyan-500 to-blue-600', description: 'Minimal vocals and steady rhythms for deep work.' },
  { id: 'relaxed', label: 'Relaxed', keywords: ['chill', 'acoustic', 'jazz', 'soul', 'downtempo', 'lofi'], gradient: 'from-emerald-500 to-teal-600', description: 'Warm textures and calm grooves to unwind.' },
  { id: 'happy', label: 'Happy', keywords: ['pop', 'funk', 'indie', 'disco', 'summer', 'feel good'], gradient: 'from-amber-400 to-pink-500', description: 'Bright melodies and uplifting harmonies.' },
  { id: 'romantic', label: 'Romantic', keywords: ['r&b', 'soul', 'ballad', 'acoustic', 'slow'], gradient: 'from-pink-500 to-rose-600', description: 'Intimate vocals and smooth late-evening classics.' },
  { id: 'nostalgic', label: 'Nostalgic', keywords: ['retro', 'synthwave', '80s', '90s', 'classic', 'throwback'], gradient: 'from-violet-500 to-indigo-600', description: 'Timeless throwbacks and era-defining favorites.' },
  { id: 'sad', label: 'Melancholic', keywords: ['indie', 'piano', 'acoustic', 'ambient', 'blues'], gradient: 'from-slate-500 to-indigo-800', description: 'Reflective, emotional compositions.' },
];

/**
 * Generates a personalized Smart Mix from local history, liked tracks, and discovery pool.
 */
export function buildSmartMix(
  history: HistoryEntry[],
  liked: MediaItem[],
  candidatePool: MediaItem[],
  selectedMood?: string,
  limit = 20
): MediaItem[] {
  const artistScores = new Map<string, number>();
  const genreScores = new Map<string, number>();
  const likedIds = new Set(liked.map((i) => i.id));

  for (const h of history) {
    const artist = h.item.artistOrChannel.toLowerCase();
    artistScores.set(artist, (artistScores.get(artist) || 0) + Math.min(5, h.playCount));
    if (h.item.genre) {
      const g = h.item.genre.toLowerCase();
      genreScores.set(g, (genreScores.get(g) || 0) + 1.5);
    }
  }
  for (const item of liked) {
    const artist = item.artistOrChannel.toLowerCase();
    artistScores.set(artist, (artistScores.get(artist) || 0) + 4);
    if (item.genre) {
      const g = item.genre.toLowerCase();
      genreScores.set(g, (genreScores.get(g) || 0) + 3);
    }
  }

  const moodDef = selectedMood ? MOOD_DEFINITIONS.find((m) => m.id === selectedMood) : undefined;
  const combined = new Map<string, MediaItem>();
  for (const item of [...liked, ...history.map((h) => h.item), ...candidatePool]) {
    if (!combined.has(item.id)) combined.set(item.id, item);
  }

  const scored = Array.from(combined.values()).map((item) => {
    let score = 0;
    const artist = item.artistOrChannel.toLowerCase();
    const genre = (item.genre || '').toLowerCase();
    const titleLower = item.title.toLowerCase();

    score += (artistScores.get(artist) || 0) * 2;
    if (genre) score += (genreScores.get(genre) || 0) * 2.5;
    if (likedIds.has(item.id)) score += 3;
    if (item.kind === 'music') score += 1.5;

    if (moodDef) {
      for (const kw of moodDef.keywords) {
        if (genre.includes(kw) || titleLower.includes(kw) || (item.mood || '').toLowerCase().includes(kw)) {
          score += 6;
        }
      }
    }

    // Small freshness jitter so mixes feel alive while keeping deterministic top relevance
    return { item, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}

/**
 * Detects duplicate items in a playlist by ID or normalized (title + artist).
 */
export function detectPlaylistDuplicates(items: MediaItem[]): Array<{ index: number; item: MediaItem; duplicateOfIndex: number }> {
  const seen = new Map<string, number>();
  const duplicates: Array<{ index: number; item: MediaItem; duplicateOfIndex: number }> = [];

  items.forEach((item, idx) => {
    const normTitle = item.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normArtist = item.artistOrChannel.toLowerCase().replace(/[^a-z0-9]/g, '');
    const sig = `${normTitle}::${normArtist}`;
    if (seen.has(item.id)) {
      duplicates.push({ index: idx, item, duplicateOfIndex: seen.get(item.id)! });
    } else if (normTitle && seen.has(sig)) {
      duplicates.push({ index: idx, item, duplicateOfIndex: seen.get(sig)! });
    } else {
      seen.set(item.id, idx);
      if (normTitle) seen.set(sig, idx);
    }
  });

  return duplicates;
}

export function computeListeningInsights(history: HistoryEntry[]): ListeningInsightsSummary {
  let totalListenSeconds = 0;
  let totalPlays = 0;
  const artistMap = new Map<string, { playCount: number; listenSeconds: number }>();
  const genreMap = new Map<string, number>();
  const dayBuckets = new Map<string, number>();

  // Initialize last 7 days
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000);
    const key = d.toLocaleDateString(undefined, { weekday: 'short' });
    dayBuckets.set(key, 0);
  }

  for (const h of history) {
    const sec = h.listenDurationSeconds || Math.min(h.item.duration || 120, h.progressSeconds || 60);
    totalListenSeconds += sec;
    totalPlays += Math.max(1, h.playCount);

    const artist = h.item.artistOrChannel || 'Unknown';
    const prevA = artistMap.get(artist) || { playCount: 0, listenSeconds: 0 };
    artistMap.set(artist, {
      playCount: prevA.playCount + Math.max(1, h.playCount),
      listenSeconds: prevA.listenSeconds + sec,
    });

    const genre = h.item.genre || (h.item.kind === 'video' ? 'Video' : 'Music');
    genreMap.set(genre, (genreMap.get(genre) || 0) + Math.max(1, h.playCount));

    const dayKey = new Date(h.playedAt).toLocaleDateString(undefined, { weekday: 'short' });
    if (dayBuckets.has(dayKey)) {
      dayBuckets.set(dayKey, (dayBuckets.get(dayKey) || 0) + Math.round(sec / 60));
    }
  }

  const topTracks = [...history]
    .sort((a, b) => b.playCount - a.playCount || b.listenDurationSeconds - a.listenDurationSeconds)
    .slice(0, 10)
    .map((h) => ({
      item: h.item,
      playCount: h.playCount,
      listenSeconds: h.listenDurationSeconds,
    }));

  const topArtists = Array.from(artistMap.entries())
    .map(([name, stats]) => ({ name, ...stats }))
    .sort((a, b) => b.playCount - a.playCount || b.listenSeconds - a.listenSeconds)
    .slice(0, 8);

  const totalGenreCount = Array.from(genreMap.values()).reduce((acc, v) => acc + v, 0) || 1;
  const topGenres = Array.from(genreMap.entries())
    .map(([genre, count]) => ({
      genre,
      count,
      percentage: Math.round((count / totalGenreCount) * 100),
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const dailyActivity = Array.from(dayBuckets.entries()).map(([day, minutes]) => ({ day, minutes }));
  const discoveryRatio = totalPlays > 0 ? Math.min(100, Math.round((artistMap.size / totalPlays) * 100)) : 0;

  return {
    totalListenSeconds,
    totalPlays,
    uniqueTracks: history.length,
    topTracks,
    topArtists,
    topGenres,
    dailyActivity,
    discoveryRatio,
  };
}

export function exportPlaylistToM3U(playlist: Playlist): string {
  const lines = ['#EXTM3U', `#PLAYLIST:${playlist.name}`];
  for (const item of playlist.items) {
    const dur = Math.round(item.duration || -1);
    lines.push(`#EXTINF:${dur},${item.artistOrChannel} - ${item.title}`);
    lines.push(item.audioStreamUrl || item.videoStreamUrl || item.externalUrl || item.id);
  }
  return lines.join('\n');
}

export function importPlaylistFromText(content: string, fallbackName = 'Imported Playlist'): Playlist {
  const trimmed = content.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    const items: MediaItem[] = Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : [];
    return {
      id: `pl-${Date.now()}`,
      name: sanitizeMediaText(parsed.name || fallbackName, 80),
      description: sanitizeMediaText(parsed.description || 'Imported JSON playlist', 240),
      items: items.filter((i) => i && i.id && i.title),
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  // Parse M3U / M3U8
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let name = fallbackName;
  let pendingMeta: { duration: number; title: string; artist: string } | null = null;
  const items: MediaItem[] = [];

  for (const line of lines) {
    if (line.startsWith('#PLAYLIST:')) {
      name = sanitizeMediaText(line.slice(10), 80) || name;
    } else if (line.startsWith('#EXTINF:')) {
      const rest = line.slice(8);
      const commaIdx = rest.indexOf(',');
      const dur = Number(commaIdx >= 0 ? rest.slice(0, commaIdx) : -1);
      const fullTitle = commaIdx >= 0 ? rest.slice(commaIdx + 1).trim() : 'Track';
      const dashParts = fullTitle.split(' - ');
      pendingMeta = {
        duration: dur > 0 ? dur : 0,
        artist: dashParts.length > 1 ? dashParts[0].trim() : 'Imported Artist',
        title: dashParts.length > 1 ? dashParts.slice(1).join(' - ').trim() : fullTitle,
      };
    } else if (!line.startsWith('#')) {
      const ytMatch = line.match(/(?:v=|youtu\.be\/)([a-zA-Z0-9_-]{11})/);
      if (ytMatch) {
        const vid = ytMatch[1];
        items.push({
          id: `youtube:${vid}`,
          provider: 'youtube',
          providerId: vid,
          youtubeId: vid,
          kind: 'video',
          title: pendingMeta?.title || `YouTube (${vid})`,
          artistOrChannel: pendingMeta?.artist || 'YouTube',
          duration: pendingMeta?.duration || 0,
          thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          externalUrl: line,
          supportsWebAudioDsp: false,
          supportsTrueAudioOnly: false,
        });
      } else if (/^https?:\/\//i.test(line)) {
        const isVideo = /\.(mp4|webm|m3u8)(\?|$)/i.test(line);
        items.push({
          id: `archive:ext-${btoa(line).slice(0, 16)}`,
          provider: 'archive',
          providerId: line,
          kind: isVideo ? 'video' : 'music',
          title: pendingMeta?.title || line.split('/').pop() || 'External Stream',
          artistOrChannel: pendingMeta?.artist || 'Imported Stream',
          duration: pendingMeta?.duration || 0,
          thumbnail: '',
          audioStreamUrl: isVideo ? undefined : line,
          videoStreamUrl: isVideo ? line : undefined,
          supportsWebAudioDsp: true,
          supportsTrueAudioOnly: !isVideo,
        });
      }
      pendingMeta = null;
    }
  }

  return {
    id: `pl-${Date.now()}`,
    name,
    description: `Imported ${items.length} items`,
    items,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Extracts a vivid dominant accent hex color from an artwork URL using an offscreen Canvas.
 * Gracefully falls back when CORS prevents pixel reading.
 */
export async function extractAccentFromArtwork(imageUrl: string, fallback = '#f43f5e'): Promise<string> {
  if (!imageUrl || typeof document === 'undefined') return fallback;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(fallback), 3000);
    img.onload = () => {
      clearTimeout(timer);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(fallback);
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let bestR = 244, bestG = 63, bestB = 94, bestScore = -1;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
          if (a < 128) continue;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max - min;
          const lum = (r + g + b) / 3;
          // Favor saturated, mid-to-bright colors suitable for dark/light UI accents
          if (lum < 45 || lum > 235) continue;
          const score = sat * 1.6 + (128 - Math.abs(lum - 135)) * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestR = r; bestG = g; bestB = b;
          }
        }
        const hex = `#${[bestR, bestG, bestB].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        resolve(hex);
      } catch {
        resolve(fallback);
      }
    };
    img.onerror = () => {
      clearTimeout(timer);
      resolve(fallback);
    };
    img.src = imageUrl;
  });
}
