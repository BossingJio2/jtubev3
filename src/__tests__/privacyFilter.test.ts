import { describe, expect, it } from 'vitest';
import {
  buildYouTubeEmbedOrigin,
  extractYouTubeVideoId,
  filterMediaFeed,
  sanitizeExternalUrl,
  sanitizeMediaText,
} from '../services/privacyFilter';
import { parseChaptersFromDescription } from '../services/providers/youtube';
import type { MediaItem } from '../types/media';

describe('privacyFilter & URL sanitization', () => {
  it('strips tracking parameters while keeping legitimate query params', () => {
    const clean = sanitizeExternalUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=twitter&si=abc123&t=42');
    expect(clean).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42');
  });

  it('rejects unsafe javascript: and data: URLs', () => {
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe('');
  });

  it('sanitizes HTML tags and control characters from metadata', () => {
    expect(sanitizeMediaText('<script>bad()</script>Hello\u0007 World')).toBe('bad()Hello World');
  });

  it('extracts YouTube video IDs from standard, short, embed, and raw IDs', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=10')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('not-a-valid-id')).toBeNull();
  });

  it('filters #shorts and sponsored clutter when enabled', () => {
    const sample: MediaItem[] = [
      { id: '1', provider: 'youtube', providerId: '1', kind: 'video', title: 'Great Documentary', artistOrChannel: 'Ch', duration: 600, thumbnail: '', supportsWebAudioDsp: false, supportsTrueAudioOnly: false },
      { id: '2', provider: 'youtube', providerId: '2', kind: 'video', title: 'Quick Clip #shorts', artistOrChannel: 'Ch', duration: 30, thumbnail: '', supportsWebAudioDsp: false, supportsTrueAudioOnly: false },
      { id: '3', provider: 'youtube', providerId: '3', kind: 'video', title: 'Sponsored Review Promo Code', artistOrChannel: 'Ch', duration: 300, thumbnail: '', supportsWebAudioDsp: false, supportsTrueAudioOnly: false },
    ];
    const filtered = filterMediaFeed(sample, {
      adAndDistractionFilter: true,
      blockPromotionalBanners: true,
      hideRecommendedShortsAndClutter: true,
    });
    expect(filtered.map((i) => i.id)).toEqual(['1']);
  });

  it('uses youtube-nocookie.com when privacy filtering is active', () => {
    expect(buildYouTubeEmbedOrigin(true)).toBe('https://www.youtube-nocookie.com');
    expect(buildYouTubeEmbedOrigin(false)).toBe('https://www.youtube.com');
  });

  it('parses chapter timestamps from video descriptions', () => {
    const chapters = parseChaptersFromDescription('0:00 Intro\n02:15 Main Theme\n1:05:30 Finale');
    expect(chapters).toEqual([
      { title: 'Intro', startTime: 0 },
      { title: 'Main Theme', startTime: 135 },
      { title: 'Finale', startTime: 3930 },
    ]);
  });
});
