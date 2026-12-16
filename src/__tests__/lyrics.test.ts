import { describe, expect, it } from 'vitest';
import { getActiveLyricState, parseLrcLyrics, getLyricsTrackInfo, formatImportedLyrics } from '../services/lyrics';

import type { MediaItem } from '../types/media';
const item: MediaItem = { id: 'youtube:jNQXAC9IVRw', provider: 'youtube', providerId: 'jNQXAC9IVRw', youtubeId: 'jNQXAC9IVRw', kind: 'music', title: 'Artist - Song (Official Music Video)', artistOrChannel: 'Channel', duration: 100, thumbnail: '', supportsWebAudioDsp: false, supportsTrueAudioOnly: false };

describe('lyrics lookup metadata and import', () => {
  it('extracts artist and title from a music video', () => {
    expect(getLyricsTrackInfo(item)).toEqual({ artist: 'Artist', title: 'Song' });
  });
  it('supports both plain and synchronized imported lyrics', () => {
    expect(formatImportedLyrics('First\\nSecond'.replace('\\n', '\n'), item)?.synced).toBe(false);
    expect(formatImportedLyrics('[00:05.00]Test line', item)?.lines[0].time).toBe(5);
  });
});

describe('lyrics parser & synchronization', () => {
  it('parses standard and multi-timestamp LRC lines in chronological order', () => {
    const lrc = `
[00:12.50]First line
[00:20.00][01:05.00]Chorus line
[00:16.00]Second line
    `;
    const parsed = parseLrcLyrics(lrc);
    expect(parsed).toEqual([
      { time: 12.5, text: 'First line' },
      { time: 16, text: 'Second line' },
      { time: 20, text: 'Chorus line' },
      { time: 65, text: 'Chorus line' },
    ]);
  });

  it('computes active lyric index and karaoke line progress', () => {
    const lines = [
      { time: 10, text: 'Line 1' },
      { time: 15, text: 'Line 2' },
      { time: 20, text: 'Line 3' },
    ];
    expect(getActiveLyricState(lines, 5).activeIndex).toBe(-1);
    const state = getActiveLyricState(lines, 17.5);
    expect(state.activeIndex).toBe(1);
    expect(state.lineProgress).toBeCloseTo(0.5, 2);
  });
});
