import { describe, expect, it } from 'vitest';
import { appendRelatedTracks } from '../services/radioQueue';
import type { MediaItem } from '../types/media';

const track = (id: string, title: string): MediaItem => ({
  id: 'youtube:' + id, youtubeId: id, providerId: id, provider: 'youtube', kind: 'music',
  title, artistOrChannel: 'Example Artist - Topic', duration: 180, thumbnail: '',
  supportsWebAudioDsp: false, supportsTrueAudioOnly: false,
});

describe('radio recommendations', () => {
  it('keeps selected song and manual queue entries, skips alternate uploads and duplicate IDs', () => {
    const seed = track('aaaaaaaaaaa', 'Example Artist - Song (Official Video)');
    const manual = track('bbbbbbbbbbb', 'Manual song');
    const alternate = track('ccccccccccc', 'Song (Lyrics)');
    const next = track('ddddddddddd', 'Different song');
    const duplicate = track('eeeeeeeeeee', 'Different song [Official Audio]');
    expect(appendRelatedTracks(seed, [seed, manual], [seed, alternate, manual, next, duplicate, next])).toEqual([seed, manual, next]);
  });
  it('does not repopulate with external media', () => {
    const seed = track('aaaaaaaaaaa', 'Song');
    const other = { ...track('bbbbbbbbbbb', 'Other'), provider: 'audius' as const };
    expect(appendRelatedTracks(seed, [seed], [other])).toEqual([seed]);
  });
});
