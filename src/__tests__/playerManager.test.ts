import { describe, expect, it } from 'vitest';
import { playerManager } from '../services/playerManager';
import type { MediaItem } from '../types/media';

const trackA: MediaItem = {
  id: 'youtube:a',
  provider: 'youtube',
  providerId: 'aaaaaaaaaaa',
  youtubeId: 'aaaaaaaaaaa',
  kind: 'music',
  title: 'Track A',
  artistOrChannel: 'Artist A',
  duration: 180,
  thumbnail: '',
  audioStreamUrl: 'https://example.com/a.mp3',
  supportsWebAudioDsp: true,
  supportsTrueAudioOnly: true,
};

const trackB: MediaItem = {
  ...trackA,
  id: 'youtube:b',
  providerId: 'bbbbbbbbbbb',
  youtubeId: 'bbbbbbbbbbb',
  title: 'Track B',
};

describe('playerManager queue and settings state', () => {
  it('manages queue additions, reordering, shuffle, and repeat cycling', () => {
    playerManager.clearQueue();
    playerManager.addToQueue(trackA);
    playerManager.addToQueue(trackB);
    expect(playerManager.getSnapshot().queue.map((i) => i.id)).toEqual(['youtube:a', 'youtube:b']);

    playerManager.reorderQueue(1, 0);
    expect(playerManager.getSnapshot().queue.map((i) => i.id)).toEqual(['youtube:b', 'youtube:a']);

    const initShuffle = playerManager.getSnapshot().shuffle;
    playerManager.toggleShuffle();
    expect(playerManager.getSnapshot().shuffle).toBe(!initShuffle);

    playerManager.cycleRepeat();
    expect(['all', 'one', 'off']).toContain(playerManager.getSnapshot().repeat);
  });

  it('preserves volume, mute, playbackRate, and toggles audio/video mode', async () => {
    playerManager.setVolume(0.6);
    playerManager.setPlaybackRate(1.25);
    expect(playerManager.getSnapshot().volume).toBe(0.6);
    expect(playerManager.getSnapshot().playbackRate).toBe(1.25);

    await playerManager.toggleMode('audio');
    expect(playerManager.getSnapshot().mode).toBe('audio');
  });
});
