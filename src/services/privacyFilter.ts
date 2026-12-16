import type { AppSettings, MediaItem } from '../types/media';

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'dclid',
  'mc_cid',
  'mc_eid',
  'si',
  'pp',
  'feature',
  'ab_channel',
  'igsh',
  'ref',
  'ref_src',
]);

const PROMOTIONAL_KEYWORDS = [
  '#shorts',
  'sponsored',
  'paid promotion',
  'buy now',
  'promo code',
  'discount code',
  'advertisement',
  'giveaway scam',
];

/**
 * Strips known tracking query parameters and validates URL protocol to prevent XSS (javascript:, data: text/html).
 */
export function sanitizeExternalUrl(rawUrl: string | undefined, stripTracking = true): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, 'https://localhost');
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:' && parsed.protocol !== 'blob:') {
      return '';
    }
    if (stripTracking && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      for (const key of Array.from(parsed.searchParams.keys())) {
        if (TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
          parsed.searchParams.delete(key);
        }
      }
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

/**
 * Sanitizes text strings coming from external APIs to prevent control-character or script artifacts.
 */
export function sanitizeMediaText(input: string | undefined, maxLength = 500): string {
  if (!input) return '';
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/<[^>]*>?/gm, '')
    .trim()
    .slice(0, maxLength);
}

/**
 * Filters out promotional/sponsored clutter or Shorts when enabled in JTube Privacy & Distraction Settings.
 */
export function filterMediaFeed(items: MediaItem[], settings: Pick<AppSettings, 'adAndDistractionFilter' | 'hideRecommendedShortsAndClutter' | 'blockPromotionalBanners'>): MediaItem[] {
  if (!settings.adAndDistractionFilter && !settings.hideRecommendedShortsAndClutter && !settings.blockPromotionalBanners) {
    return items;
  }

  return items.filter((item) => {
    const lowerTitle = item.title.toLowerCase();
    const lowerDesc = (item.description || '').toLowerCase();

    if (settings.hideRecommendedShortsAndClutter) {
      if (lowerTitle.includes('#shorts') || (item.kind === 'video' && item.duration > 0 && item.duration <= 60 && lowerTitle.includes('short'))) {
        return false;
      }
    }

    if (settings.blockPromotionalBanners || settings.adAndDistractionFilter) {
      for (const kw of PROMOTIONAL_KEYWORDS) {
        if (kw === '#shorts') continue;
        if (lowerTitle.includes(kw) || lowerDesc.startsWith(kw)) {
          return false;
        }
      }
    }

    return true;
  });
}

/**
 * Builds privacy-enhanced YouTube embed URL using youtube-nocookie.com when filtering is enabled.
 */
export function buildYouTubeEmbedOrigin(adFilterEnabled: boolean): string {
  return adFilterEnabled ? 'https://www.youtube-nocookie.com' : 'https://www.youtube.com';
}

/**
 * Extracts a YouTube Video ID from various URL formats or raw 11-character IDs.
 */
export function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const host = url.hostname.replace(/^www\./, '');
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (host === 'youtu.be') {
      const id = url.pathname.slice(1).split('/')[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com')) {
      const v = url.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const parts = url.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{11}$/.test(parts[idx + 1])) {
        return parts[idx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}
