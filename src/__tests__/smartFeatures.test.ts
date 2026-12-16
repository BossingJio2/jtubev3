import { describe, expect, it } from 'vitest';
import { parseNaturalLanguageQuery } from '../services/providers';
import {
  buildSmartMix,
  computeListeningInsights,
  detectPlaylistDuplicates,
  exportPlaylistToM3U,
  importPlaylistFromText,
} from '../services/smartFeatures';
import type { HistoryEntry, MediaItem, Playlist } from '../types/media';

const makeItem = (id: string, title: string, artist: string, genre = 'Electronic', duration = 200): MediaItem => ({
  id,
  provider: 'youtube',
  providerId: id.padEnd(11, 'x'),
  youtubeId: id.padEnd(11, 'x'),
  kind: 'music',
  title,
  artistOrChannel: artist,
  genre,
  duration,
  thumbnail: '',
  audioStreamUrl: `https://example.com/${id}.mp3`,
  supportsWebAudioDsp: true,
  supportsTrueAudioOnly: true,
});

describe('smartFeatures & playlist utilities', () => {
  it('builds weighted Smart Mix prioritizing liked artists and selected mood', () => {
    const liked = [makeItem('1', 'Starlight', 'Nova', 'Ambient')];
    const history: HistoryEntry[] = [
      { item: makeItem('2', 'Midnight', 'Nova', 'Ambient'), playedAt: Date.now(), progressSeconds: 180, listenDurationSeconds: 180, playCount: 4 },
    ];
    const pool = [
      makeItem('3', 'Other Track', 'Random', 'Metal'),
      makeItem('4', 'Deep Focus Echo', 'Nova', 'Ambient'),
    ];
    const mix = buildSmartMix(history, liked, pool, 'focused', 10);
    expect(mix[0].artistOrChannel).toBe('Nova');
  });

  it('detects duplicate tracks by id and normalized title+artist', () => {
    const items = [
      makeItem('a1', 'Hello World!', 'Artist One'),
      makeItem('a2', 'Different Song', 'Artist Two'),
      makeItem('a3', 'hello world', 'artist one'),
    ];
    const dups = detectPlaylistDuplicates(items);
    expect(dups).toHaveLength(1);
    expect(dups[0].index).toBe(2);
    expect(dups[0].duplicateOfIndex).toBe(0);
  });

  it('exports and imports M3U8 playlists accurately', () => {
    const pl: Playlist = {
      id: 'pl-1',
      name: 'Roadtrip',
      description: 'Test',
      items: [makeItem('t1', 'Coastline', 'Sol', 'Indie', 210)],
      createdAt: 1,
      updatedAt: 1,
    };
    const m3u = exportPlaylistToM3U(pl);
    expect(m3u).toContain('#EXTM3U');
    expect(m3u).toContain('#PLAYLIST:Roadtrip');
    const imported = importPlaylistFromText(m3u);
    expect(imported.name).toBe('Roadtrip');
    expect(imported.items).toHaveLength(1);
    expect(imported.items[0].title).toBe('Coastline');
    expect(imported.items[0].artistOrChannel).toBe('Sol');
  });

  it('rejects non-YouTube playlist links', () => {
    expect(importPlaylistFromText('#EXTM3U\nhttps://example.com/song.mp3').items).toHaveLength(0);
    expect(importPlaylistFromText('https://music.youtube.com/watch?v=jNQXAC9IVRw').items).toHaveLength(1);
  });

  it('computes accurate listening insights totals and top artists', () => {
    const history: HistoryEntry[] = [
      { item: makeItem('1', 'Track A', 'Artist X', 'Jazz'), playedAt: Date.now(), progressSeconds: 120, listenDurationSeconds: 300, playCount: 3 },
      { item: makeItem('2', 'Track B', 'Artist Y', 'Rock'), playedAt: Date.now(), progressSeconds: 60, listenDurationSeconds: 120, playCount: 1 },
    ];
    const insights = computeListeningInsights(history);
    expect(insights.totalListenSeconds).toBe(420);
    expect(insights.totalPlays).toBe(4);
    expect(insights.topArtists[0].name).toBe('Artist X');
  });

  it('parses natural-language search queries for duration, kind, and decade', () => {
    const parsed = parseNaturalLanguageQuery('lofi music under 5m 1990s');
    expect(parsed.inferredKind).toBe('music');
    expect(parsed.maxDurationSeconds).toBe(300);
    expect(parsed.yearRange).toEqual([1990, 1999]);
  });
});
