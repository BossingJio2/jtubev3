import type { AppSettings, ChannelOrArtistProfile, ChapterItem, MediaItem, StreamOption } from '../../types/media';
import { apiCache } from '../cache';
import { DEFAULT_SETTINGS } from '../db';
import { extractYouTubeVideoId, sanitizeExternalUrl, sanitizeMediaText } from '../privacyFilter';
import { fetchJsonWithTimeout, type ContentProvider, type SearchOptions } from './types';

function parseIsoDuration(iso: string): number {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] || 0) * 3600) + (Number(m[2] || 0) * 60) + Number(m[3] || 0);
}

/**
 * Parses chapter timestamps from YouTube video descriptions (e.g. "0:00 Intro", "12:34 Chorus").
 */
export function parseChaptersFromDescription(description: string): ChapterItem[] {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const chapters: ChapterItem[] = [];
  const timeRegex = /(?:^|\s)((?:\d{1,2}:)?\d{1,2}:\d{2})(?:\s+[-–—:]?\s*|\s+)(.+)$/;

  for (const line of lines) {
    const match = line.trim().match(timeRegex);
    if (!match) continue;
    const parts = match[1].split(':').map(Number);
    const seconds = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
    const title = sanitizeMediaText(match[2], 120);
    if (!Number.isNaN(seconds) && title) {
      chapters.push({ title, startTime: seconds });
    }
  }
  return chapters.sort((a, b) => a.startTime - b.startTime);
}

interface YouTubeDataSearchItem {
  id: { videoId?: string };
  snippet: {
    title: string;
    channelTitle: string;
    channelId: string;
    description: string;
    publishedAt: string;
    thumbnails?: { high?: { url: string }; medium?: { url: string } };
  };
}

interface YouTubeDataVideoItem {
  id: string;
  snippet: {
    title: string;
    channelTitle: string;
    channelId: string;
    description: string;
    publishedAt: string;
    tags?: string[];
    thumbnails?: { maxres?: { url: string }; high?: { url: string }; medium?: { url: string } };
  };
  contentDetails?: { duration?: string };
  statistics?: { viewCount?: string };
}

interface PipedStreamItem {
  url: string;
  title: string;
  uploaderName: string;
  uploaderUrl?: string;
  duration: number;
  thumbnail: string;
  views?: number;
  uploadedDate?: string;
}

interface PipedVideoDetail {
  title: string;
  description: string;
  uploader: string;
  uploaderUrl?: string;
  duration: number;
  thumbnailUrl: string;
  views?: number;
  chapters?: Array<{ title: string; start: number }>;
  audioStreams?: Array<{ url: string; format?: string; quality?: string; bitrate?: number; mimeType?: string }>;
  videoStreams?: Array<{ url: string; format?: string; quality?: string; bitrate?: number; mimeType?: string; videoOnly?: boolean }>;
  relatedStreams?: PipedStreamItem[];
}

interface InvidiousVideoItem {
  videoId: string;
  title: string;
  author: string;
  authorId?: string;
  lengthSeconds: number;
  viewCount?: number;
  publishedText?: string;
  description?: string;
  videoThumbnails?: Array<{ url: string; quality?: string }>;
}

async function searchWithYouTubeDataApi(query: string, apiKey: string, limit = 16, category?: string): Promise<MediaItem[]> {
  const qParam = encodeURIComponent(query);
  const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=${limit}&q=${qParam}${category ? `&videoCategoryId=${encodeURIComponent(category)}` : ''}&key=${encodeURIComponent(apiKey)}`;
  const searchRes = await fetchJsonWithTimeout<{ items: YouTubeDataSearchItem[] }>(searchUrl, 8000);
  const ids = (searchRes.items || []).map((i) => i.id.videoId).filter(Boolean) as string[];
  if (ids.length === 0) return [];

  const detailsUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${ids.join(',')}&key=${encodeURIComponent(apiKey)}`;
  const detailsRes = await fetchJsonWithTimeout<{ items: YouTubeDataVideoItem[] }>(detailsUrl, 8000);
  return (detailsRes.items || []).map((v) => ({
    id: `youtube:${v.id}`,
    provider: 'youtube',
    providerId: v.id,
    youtubeId: v.id,
    kind: 'video',
    title: sanitizeMediaText(v.snippet.title, 180),
    artistOrChannel: sanitizeMediaText(v.snippet.channelTitle, 120),
    channelId: `youtube:${v.snippet.channelId}`,
    duration: parseIsoDuration(v.contentDetails?.duration || ''),
    thumbnail: sanitizeExternalUrl(v.snippet.thumbnails?.high?.url || v.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`),
    artworkLarge: sanitizeExternalUrl(v.snippet.thumbnails?.maxres?.url || v.snippet.thumbnails?.high?.url || `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`),
    description: sanitizeMediaText(v.snippet.description, 1500),
    chapters: parseChaptersFromDescription(v.snippet.description),
    views: Number(v.statistics?.viewCount || 0) || undefined,
    publishedAt: v.snippet.publishedAt,
    tags: v.snippet.tags,
    externalUrl: `https://www.youtube.com/watch?v=${v.id}`,
    supportsWebAudioDsp: false,
    supportsTrueAudioOnly: false,
  }));
}

async function searchWithPiped(query: string, instances: string[], filter = 'videos'): Promise<MediaItem[]> {
  for (const base of instances) {
    try {
      const cleanBase = base.replace(/\/$/, '');
      const res = await fetchJsonWithTimeout<{ items: PipedStreamItem[] }>(
        `${cleanBase}/search?q=${encodeURIComponent(query)}&filter=${filter}`,
        5500
      );
      if (!Array.isArray(res.items) || res.items.length === 0) continue;
      return res.items
        .map((item) => {
          const vidMatch = item.url?.match(/[?&]v=([a-zA-Z0-9_-]{11})/) || item.url?.match(/\/([a-zA-Z0-9_-]{11})$/);
          const vid = vidMatch ? vidMatch[1] : null;
          if (!vid) return null;
          const channelId = item.uploaderUrl?.split('/').pop();
          return {
            id: `youtube:${vid}`,
            provider: 'youtube' as const,
            providerId: vid,
            youtubeId: vid,
            kind: filter === 'music_songs' ? ('music' as const) : ('video' as const),
            title: sanitizeMediaText(item.title, 180),
            artistOrChannel: sanitizeMediaText(item.uploaderName, 120),
            channelId: channelId ? `youtube:${channelId}` : undefined,
            duration: Number(item.duration) || 0,
            thumbnail: sanitizeExternalUrl(item.thumbnail) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            artworkLarge: `https://i.ytimg.com/vi/${vid}/maxresdefault.jpg`,
            views: item.views,
            publishedAt: item.uploadedDate,
            externalUrl: `https://www.youtube.com/watch?v=${vid}`,
            supportsWebAudioDsp: false,
            supportsTrueAudioOnly: false,
          } satisfies MediaItem;
        })
        .filter(Boolean) as MediaItem[];
    } catch {
      // Try next Piped instance
    }
  }
  return [];
}

async function searchWithInvidious(query: string, instances: string[]): Promise<MediaItem[]> {
  for (const base of instances) {
    try {
      const cleanBase = base.replace(/\/$/, '');
      const items = await fetchJsonWithTimeout<InvidiousVideoItem[]>(
        `${cleanBase}/api/v1/search?q=${encodeURIComponent(query)}&type=video`,
        5500
      );
      if (!Array.isArray(items) || items.length === 0) continue;
      return items.map((v) => ({
        id: `youtube:${v.videoId}`,
        provider: 'youtube',
        providerId: v.videoId,
        youtubeId: v.videoId,
        kind: 'video',
        title: sanitizeMediaText(v.title, 180),
        artistOrChannel: sanitizeMediaText(v.author, 120),
        channelId: v.authorId ? `youtube:${v.authorId}` : undefined,
        duration: v.lengthSeconds || 0,
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        artworkLarge: `https://i.ytimg.com/vi/${v.videoId}/maxresdefault.jpg`,
        description: sanitizeMediaText(v.description, 800),
        views: v.viewCount,
        publishedAt: v.publishedText,
        externalUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
        supportsWebAudioDsp: false,
        supportsTrueAudioOnly: false,
      }));
    } catch {
      // Try next Invidious instance
    }
  }
  return [];
}

/**
 * Resolves a single YouTube video's metadata + optional independent audio/video streams (when Piped is reachable).
 */
export async function resolveYouTubeDetails(videoId: string, settings: AppSettings): Promise<Partial<MediaItem>> {
  return apiCache.dedupe(`yt:detail:${videoId}`, 10 * 60 * 1000, async () => {
    if (settings.youtubeApiKey) {
      try {
        const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(settings.youtubeApiKey)}`;
        const res = await fetchJsonWithTimeout<{ items: YouTubeDataVideoItem[] }>(url, 6000);
        const v = res.items?.[0];
        if (v) {
          return {
            title: sanitizeMediaText(v.snippet.title, 180),
            artistOrChannel: sanitizeMediaText(v.snippet.channelTitle, 120),
            channelId: `youtube:${v.snippet.channelId}`,
            duration: parseIsoDuration(v.contentDetails?.duration || ''),
            description: sanitizeMediaText(v.snippet.description, 2000),
            chapters: parseChaptersFromDescription(v.snippet.description),
            views: Number(v.statistics?.viewCount || 0) || undefined,
          };
        }
      } catch {
        // Fall through
      }
    }

    // Try Piped for rich streams (supports independent audio-only & DSP!)
    if (settings.preferDirectAudioStreams) {
      for (const base of settings.pipedInstances) {
        try {
          const cleanBase = base.replace(/\/$/, '');
          const detail = await fetchJsonWithTimeout<PipedVideoDetail>(`${cleanBase}/streams/${encodeURIComponent(videoId)}`, 4500);
          const audioStreams: StreamOption[] = (detail.audioStreams || []).map((a) => ({
            url: sanitizeExternalUrl(a.url, false),
            quality: a.quality || `${Math.round((a.bitrate || 128000) / 1000)}kbps`,
            mimeType: a.mimeType,
            bitrate: a.bitrate,
            isAudioOnly: true,
          })).filter((s) => Boolean(s.url));

          const videoStreams: StreamOption[] = (detail.videoStreams || [])
            .filter((v) => !v.videoOnly)
            .map((v) => ({
              url: sanitizeExternalUrl(v.url, false),
              quality: v.quality || 'Auto',
              mimeType: v.mimeType,
              bitrate: v.bitrate,
              isAudioOnly: false,
            })).filter((s) => Boolean(s.url));

          return {
            title: sanitizeMediaText(detail.title, 180),
            artistOrChannel: sanitizeMediaText(detail.uploader, 120),
            duration: detail.duration || 0,
            description: sanitizeMediaText(detail.description, 2000),
            chapters: detail.chapters?.map((c) => ({ title: sanitizeMediaText(c.title, 120), startTime: c.start })) || parseChaptersFromDescription(detail.description),
            views: detail.views,
            audioStreams,
            videoStreams,
            audioStreamUrl: audioStreams[0]?.url,
            videoStreamUrl: videoStreams[0]?.url,
            supportsTrueAudioOnly: audioStreams.length > 0,
            supportsWebAudioDsp: audioStreams.length > 0,
          };
        } catch {
          // Next Piped node
        }
      }
    }

    // Fallback: official YouTube oEmbed (no key needed, always returns title & author)
    try {
      const oembed = await fetchJsonWithTimeout<{ title: string; author_name: string; thumbnail_url?: string }>(
        `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
        5000
      );
      return {
        title: sanitizeMediaText(oembed.title, 180),
        artistOrChannel: sanitizeMediaText(oembed.author_name, 120),
        thumbnail: sanitizeExternalUrl(oembed.thumbnail_url) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    } catch {
      return {};
    }
  });
}

export const youtubeProvider: ContentProvider = {
  id: 'youtube',
  label: 'YouTube',

  async search({ query, kind = 'all', limit = 16, settings = DEFAULT_SETTINGS }: SearchOptions): Promise<MediaItem[]> {
    const cleanQ = query.trim();
    if (!cleanQ) return [];

    // Direct YouTube URL or Video ID pasted into search!
    const directId = extractYouTubeVideoId(cleanQ);
    if (directId) {
      const details = await resolveYouTubeDetails(directId, settings);
      return [
        {
          id: `youtube:${directId}`,
          provider: 'youtube',
          providerId: directId,
          youtubeId: directId,
          kind: kind === 'music' ? 'music' : 'video',
          title: details.title || `YouTube Video (${directId})`,
          artistOrChannel: details.artistOrChannel || 'YouTube Creator',
          duration: details.duration || 0,
          thumbnail: details.thumbnail || `https://i.ytimg.com/vi/${directId}/hqdefault.jpg`,
          artworkLarge: `https://i.ytimg.com/vi/${directId}/maxresdefault.jpg`,
          description: details.description,
          chapters: details.chapters,
          audioStreamUrl: details.audioStreamUrl,
          audioStreams: details.audioStreams,
          videoStreamUrl: details.videoStreamUrl,
          videoStreams: details.videoStreams,
          externalUrl: `https://www.youtube.com/watch?v=${directId}`,
          supportsWebAudioDsp: Boolean(details.supportsWebAudioDsp),
          supportsTrueAudioOnly: Boolean(details.supportsTrueAudioOnly),
        },
      ];
    }

    return apiCache.dedupe(`yt:search:${kind}:${cleanQ}:${limit}:${Boolean(settings.youtubeApiKey)}`, 4 * 60 * 1000, async () => {
      if (settings.youtubeApiKey) {
        try {
          const items = await searchWithYouTubeDataApi(cleanQ, settings.youtubeApiKey, limit, kind === 'music' ? '10' : undefined);
          if (items.length > 0) return kind === 'music' ? items.map(item => ({ ...item, kind: 'music' as const })) : items;
        } catch {
          // Fall back to Piped/Invidious if key quota exceeded
        }
      }

      const pipedFilter = kind === 'music' ? 'music_songs' : 'videos';
      const pipedItems = await searchWithPiped(cleanQ, settings.pipedInstances, pipedFilter);
      if (pipedItems.length > 0) return pipedItems;

      const invItems = await searchWithInvidious(cleanQ, settings.invidiousInstances);
      return invItems;
    });
  },

  async getTrending(kind = 'all', _category, settings = DEFAULT_SETTINGS): Promise<MediaItem[]> {
    return apiCache.dedupe(`yt:trending:${kind}:${Boolean(settings.youtubeApiKey)}`, 6 * 60 * 1000, async () => {
      if (settings.youtubeApiKey) {
        try {
          const cat = kind === 'music' ? '&videoCategoryId=10' : '';
          const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,statistics&chart=mostPopular&maxResults=16${cat}&key=${encodeURIComponent(settings.youtubeApiKey)}`;
          const res = await fetchJsonWithTimeout<{ items: YouTubeDataVideoItem[] }>(url, 6000);
          if (res.items?.length) {
            return res.items.map((v) => ({
              id: `youtube:${v.id}`,
              provider: 'youtube',
              providerId: v.id,
              youtubeId: v.id,
              kind: kind === 'music' ? 'music' : 'video',
              title: sanitizeMediaText(v.snippet.title, 180),
              artistOrChannel: sanitizeMediaText(v.snippet.channelTitle, 120),
              channelId: `youtube:${v.snippet.channelId}`,
              duration: parseIsoDuration(v.contentDetails?.duration || ''),
              thumbnail: sanitizeExternalUrl(v.snippet.thumbnails?.high?.url) || `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
              artworkLarge: `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`,
              description: sanitizeMediaText(v.snippet.description, 1000),
              chapters: parseChaptersFromDescription(v.snippet.description),
              views: Number(v.statistics?.viewCount || 0) || undefined,
              externalUrl: `https://www.youtube.com/watch?v=${v.id}`,
              supportsWebAudioDsp: false,
              supportsTrueAudioOnly: false,
            }));
          }
        } catch {
          // Fall back
        }
      }

      for (const base of settings.pipedInstances) {
        try {
          const cleanBase = base.replace(/\/$/, '');
          const list = await fetchJsonWithTimeout<PipedStreamItem[]>(`${cleanBase}/trending?region=US`, 5000);
          if (Array.isArray(list) && list.length > 0) {
                return list.slice(0, 16).map((item) => {
              const vid = item.url?.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] || '';
              return {
                id: `youtube:${vid}`,
                provider: 'youtube' as const,
                providerId: vid,
                youtubeId: vid,
                kind: kind === 'music' ? ('music' as const) : ('video' as const),
                title: sanitizeMediaText(item.title, 180),
                artistOrChannel: sanitizeMediaText(item.uploaderName, 120),
                duration: item.duration || 0,
                thumbnail: sanitizeExternalUrl(item.thumbnail) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                views: item.views,
                externalUrl: `https://www.youtube.com/watch?v=${vid}`,
                supportsWebAudioDsp: false,
                supportsTrueAudioOnly: false,
              } satisfies MediaItem;
            }).filter((i) => Boolean(i.providerId));
          }
        } catch {
          // Next
        }
      }

      return [];
    });
  },

  async getRelated(item: MediaItem, settings = DEFAULT_SETTINGS): Promise<MediaItem[]> {
    if (!item.youtubeId) return [];
    for (const base of settings.pipedInstances) {
      try {
        const detail = await fetchJsonWithTimeout<PipedVideoDetail>(`${base.replace(/\/$/, '')}/streams/${encodeURIComponent(item.youtubeId)}`, 4500);
        if (detail.relatedStreams?.length) {
          return detail.relatedStreams
            .slice(0, 12)
            .map((r) => {
              const vid = r.url?.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] || '';
              if (!vid) return null;
              return {
                id: `youtube:${vid}`,
                provider: 'youtube' as const,
                providerId: vid,
                youtubeId: vid,
                kind: item.kind,
                title: sanitizeMediaText(r.title, 180),
                artistOrChannel: sanitizeMediaText(r.uploaderName, 120),
                duration: r.duration || 0,
                thumbnail: sanitizeExternalUrl(r.thumbnail) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                views: r.views,
                externalUrl: `https://www.youtube.com/watch?v=${vid}`,
                supportsWebAudioDsp: false,
                supportsTrueAudioOnly: false,
              } satisfies MediaItem;
            })
            .filter(Boolean) as MediaItem[];
        }
      } catch {
        // Next
      }
    }
    return this.search({ query: item.artistOrChannel || item.title.split(' ').slice(0, 3).join(' '), kind: item.kind, settings });
  },

  async getProfile(channelId: string, settings = DEFAULT_SETTINGS): Promise<ChannelOrArtistProfile | null> {
    const rawId = channelId.replace(/^youtube:/, '');
    for (const base of settings.pipedInstances) {
      try {
        const res = await fetchJsonWithTimeout<{
          id: string;
          name: string;
          avatarUrl?: string;
          bannerUrl?: string;
          description?: string;
          subscriberCount?: number;
          verified?: boolean;
          relatedStreams?: PipedStreamItem[];
        }>(`${base.replace(/\/$/, '')}/channel/${encodeURIComponent(rawId)}`, 5500);
        if (!res?.name) continue;
        return {
          id: `youtube:${res.id || rawId}`,
          provider: 'youtube',
          providerId: res.id || rawId,
          name: sanitizeMediaText(res.name, 120),
          avatar: sanitizeExternalUrl(res.avatarUrl),
          banner: sanitizeExternalUrl(res.bannerUrl),
          description: sanitizeMediaText(res.description, 1000),
          subscribersOrFollowers: res.subscriberCount,
          verified: res.verified,
          items: (res.relatedStreams || [])
            .map((r) => {
              const vid = r.url?.match(/[?&]v=([a-zA-Z0-9_-]{11})/)?.[1] || '';
              if (!vid) return null;
              return {
                id: `youtube:${vid}`,
                provider: 'youtube' as const,
                providerId: vid,
                youtubeId: vid,
                kind: 'video' as const,
                title: sanitizeMediaText(r.title, 180),
                artistOrChannel: sanitizeMediaText(res.name, 120),
                channelId: `youtube:${rawId}`,
                duration: r.duration || 0,
                thumbnail: sanitizeExternalUrl(r.thumbnail) || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
                views: r.views,
                externalUrl: `https://www.youtube.com/watch?v=${vid}`,
                supportsWebAudioDsp: false,
                supportsTrueAudioOnly: false,
              } satisfies MediaItem;
            })
            .filter(Boolean) as MediaItem[],
        };
      } catch {
        // Try next
      }
    }
    return null;
  },
};
