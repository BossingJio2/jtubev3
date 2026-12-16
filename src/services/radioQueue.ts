import type { MediaItem } from '../types/media';

// Normalize common alternate uploads (official video, lyric, live, remix, etc.).
export function songKey(item: MediaItem): string {
  const artist = item.artistOrChannel.toLowerCase().replace(/\s*-\s*topic$/,'').replace(/vevo$/,'').trim();
  let title = item.title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  const version = /official|music video|lyric|audio|visuali[sz]er|remix|remaster|live|acoustic|sped up|slowed|reverb|cover|karaoke|instrumental|extended|version|4k|hd|feat\.?|ft\.?/i;
  title = title.replace(/\([^)]*\)|\[[^\]]*\]/g, part => version.test(part) ? ' ' : part);
  const parts = title.split(/\s+[-–—|]\s+/).map(s => s.trim());
  if (parts.length > 1 && (parts[0] === artist || artist.includes(parts[0]))) parts.shift();
  title = parts.filter((part, i) => i === 0 || !version.test(part)).join(' ');
  title = title.replace(/\b(?:official(?: music)? video|official audio|lyrics?|lyric video|music video|visuali[sz]er|audio|hd|4k|sped up|slowed(?: and reverb)?|remastered|karaoke)\b/g, ' ');
  return title.replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// Existing/manual queue items keep their order; automatic picks are unique by video ID and song title.
export function appendRelatedTracks(seed: MediaItem, queue: MediaItem[], candidates: MediaItem[], limit = 25): MediaItem[] {
  const ids = new Set([seed, ...queue].map(i => i.youtubeId || i.id));
  const songs = new Set([seed, ...queue].map(songKey).filter(Boolean));
  const result = [...queue];
  let added = 0;
  for (const item of candidates) {
    if (added >= limit) break;
    if (item.provider !== 'youtube' || !/^[a-zA-Z0-9_-]{11}$/.test(item.youtubeId || '')) continue;
    const key = songKey(item);
    if (ids.has(item.youtubeId!) || (key && songs.has(key))) continue;
    ids.add(item.youtubeId!);
    if (key) songs.add(key);
    result.push(item);
    added++;
  }
  return result;
}
