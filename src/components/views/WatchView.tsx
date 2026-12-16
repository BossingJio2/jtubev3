import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  AudioLines,
  Bookmark,
  Captions,
  Eye,
  EyeOff,
  Heart,
  Info,
  ListPlus,
  Maximize,
  PictureInPicture2,
  RectangleHorizontal,
  RefreshCw,
  Share2,
  UserCheck,
  UserPlus,
  Video,
} from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { resolveYouTubeDetails } from '../../services/providers/youtube';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { formatCompactNumber, formatDuration } from '../../utils/format';
import { MediaCard } from '../media/MediaCard';

export const WatchView: React.FC = () => {
  const {
    route,
    navigate,
    player,
    settings,
    updateSettings,
    theaterMode,
    setTheaterMode,
    liked,
    watchLater,
    subscriptions,
    toggleLike,
    toggleWatchLater,
    toggleSubscription,
    setPlaylistPickerItem,
    setShareItem,
    showToast,
  } = useApp();

  const [related, setRelated] = useState<MediaItem[]>([]);
  const [loadingRelated, setLoadingRelated] = useState(false);

  const vParam = route.params.get('v');
  const tParam = Number(route.params.get('t') || '0');

  // Deep-link playback when navigating to #/watch?v=...&t=...
  useEffect(() => {
    if (!vParam) return;
    if (player.currentItem?.id === vParam) {
      if (tParam > 0 && Math.abs(player.currentTime - tParam) > 3) {
        playerManager.seekTo(tParam);
      }
      return;
    }

    if (vParam.startsWith('youtube:')) {
      const ytId = vParam.replace('youtube:', '');
      const stub: MediaItem = {
        id: vParam,
        provider: 'youtube',
        providerId: ytId,
        youtubeId: ytId,
        kind: 'video',
        title: `YouTube Video (${ytId})`,
        artistOrChannel: 'YouTube Creator',
        duration: 0,
        thumbnail: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        externalUrl: `https://www.youtube.com/watch?v=${ytId}`,
        supportsWebAudioDsp: false,
        supportsTrueAudioOnly: false,
      };
      resolveYouTubeDetails(ytId, settings).then((details) => {
        playerManager.playItem({ ...stub, ...details }, { startTime: tParam > 0 ? tParam : 0, preferredMode: 'video' });
      });
    }
  }, [vParam]);

  const item = player.currentItem;

  useEffect(() => {
    if (!item) return;
    let active = true;
    setLoadingRelated(true);
    contentRegistry
      .getRelated(item, settings)
      .then((res) => {
        if (active) {
          setRelated(res);
          setLoadingRelated(false);
        }
      })
      .catch(() => {
        if (active) setLoadingRelated(false);
      });
    return () => {
      active = false;
    };
  }, [item?.id, settings]);

  if (!item) {
    return (
      <div className="rounded-3xl jtube-surface border p-10 text-center space-y-4">
        <h2 className="text-xl font-bold">No Video Selected</h2>
        <p className="text-sm jtube-muted">Choose a video from Home or Search to begin watching.</p>
        <button type="button" onClick={() => navigate('home')} className="px-5 py-2.5 rounded-full jtube-accent-bg text-white text-sm font-semibold">
          Browse Videos
        </button>
      </div>
    );
  }

  const isLiked = liked.some((l) => l.id === item.id);
  const isSavedLater = watchLater.some((w) => w.id === item.id);
  const chId = item.channelId || `${item.provider}:${item.artistOrChannel}`;
  const isFollowing = subscriptions.some((s) => s.id === chId);

  const handleFullscreen = () => {
    const stage = document.getElementById('jtube-persistent-stage');
    if (stage?.requestFullscreen) {
      stage.requestFullscreen().catch(() => showToast('Use the player fullscreen button inside the video frame.'));
    }
  };

  const handlePip = async () => {
    const videoEl = playerManager.getActiveVideoElement();
    if (player.activeEngine === 'html-video' && videoEl && 'requestPictureInPicture' in videoEl) {
      try {
        await videoEl.requestPictureInPicture();
      } catch {
        showToast('Picture-in-Picture is blocked or unavailable for this stream.');
      }
    } else {
      showToast('Use browser PiP or JTube Floating Mini-Player when navigating away from Watch View.');
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className={`grid gap-6 ${theaterMode || settings.distractionFreeWatch ? 'grid-cols-1' : 'grid-cols-1 xl:grid-cols-3'}`}>
        {/* Primary Video Stage + Details */}
        <div className={theaterMode || settings.distractionFreeWatch ? 'space-y-4' : 'xl:col-span-2 space-y-4'}>
          {player.mode === 'video' ? (
            <div
              id="jtube-watch-stage"
              className={`w-full ${theaterMode ? 'aspect-[21/9] max-h-[75vh]' : 'aspect-video'} rounded-2xl bg-black border border-white/10 overflow-hidden shadow-2xl`}
            />
          ) : (
            <div className="w-full aspect-video rounded-2xl jtube-surface border flex flex-col items-center justify-center p-6 text-center gap-4">
              {item.thumbnail && <img src={item.thumbnail} alt="" className="w-36 h-36 rounded-2xl object-cover shadow-xl" />}
              <div>
                <p className="font-bold text-lg">Audio Mode Active</p>
                <p className="text-xs jtube-muted max-w-md mt-1">
                  {player.modeLimitationNotice || 'Playing audio stream with minimal visual overhead.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => playerManager.toggleMode('video')}
                className="px-4 py-2 rounded-full jtube-accent-bg text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Video className="w-4 h-4" /> Switch Back to Video
              </button>
            </div>
          )}

          {/* Error / Limitation Notices */}
          {player.errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-rose-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{player.errorMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => playerManager.retryCurrent()}
                className="px-3 py-1 rounded-full bg-rose-500 text-white font-semibold flex items-center gap-1 shrink-0"
              >
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          {player.modeLimitationNotice && player.mode === 'video' && (
            <div className="px-3.5 py-2 rounded-xl bg-white/5 border border-white/10 text-xs jtube-muted flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0 text-amber-400" />
              <span>{player.modeLimitationNotice}</span>
            </div>
          )}

          {/* Video Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 jtube-surface border rounded-2xl p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => playerManager.toggleMode()}
                className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs font-medium flex items-center gap-1.5 hover:bg-white/10"
              >
                {player.mode === 'video' ? <AudioLines className="w-3.5 h-3.5 jtube-accent-text" /> : <Video className="w-3.5 h-3.5 jtube-accent-text" />}
                {player.mode === 'video' ? 'Switch to Audio' : 'Switch to Video'}
              </button>

              <button
                type="button"
                onClick={() => setTheaterMode(!theaterMode)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                  theaterMode ? 'jtube-accent-bg text-white border-transparent' : 'jtube-surface-2 hover:bg-white/10'
                }`}
              >
                <RectangleHorizontal className="w-3.5 h-3.5" /> Theater
              </button>

              <button
                type="button"
                onClick={handlePip}
                className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs font-medium flex items-center gap-1.5 hover:bg-white/10"
              >
                <PictureInPicture2 className="w-3.5 h-3.5" /> PiP
              </button>

              <button
                type="button"
                onClick={handleFullscreen}
                className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs font-medium flex items-center gap-1.5 hover:bg-white/10"
              >
                <Maximize className="w-3.5 h-3.5" /> Fullscreen
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ distractionFreeWatch: !settings.distractionFreeWatch })}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-1.5 ${
                  settings.distractionFreeWatch ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'jtube-surface-2 hover:bg-white/10'
                }`}
                title="Hide related feed & comments for distraction-free viewing"
              >
                {settings.distractionFreeWatch ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                Focus View
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={player.playbackRate}
                onChange={(e) => playerManager.setPlaybackRate(Number(e.target.value))}
                className="px-2.5 py-1.5 rounded-xl jtube-surface-2 border text-xs bg-transparent"
                aria-label="Playback speed"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => (
                  <option key={r} value={r} className="bg-slate-900">
                    {r}x
                  </option>
                ))}
              </select>

              {player.availableQualities.length > 0 && (
                <select
                  value={player.selectedQuality}
                  onChange={(e) => playerManager.setQuality(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl jtube-surface-2 border text-xs bg-transparent"
                  aria-label="Video quality"
                >
                  {player.availableQualities.map((q) => (
                    <option key={q} value={q} className="bg-slate-900">
                      {q}
                    </option>
                  ))}
                </select>
              )}

              {player.activeEngine === 'youtube-iframe' && (
                <span className="text-[11px] jtube-muted hidden sm:inline-flex items-center gap-1" title="Use CC inside YouTube frame">
                  <Captions className="w-3.5 h-3.5" /> CC in player
                </span>
              )}
            </div>
          </div>

          {/* Title, Channel & Action Buttons */}
          <div className="jtube-surface border rounded-2xl p-4 sm:p-5 space-y-4">
            <h1 className="text-xl sm:text-2xl font-bold leading-snug">{item.title}</h1>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => navigate('channel', { id: chId, name: item.artistOrChannel })}
                  className="font-semibold text-sm hover:jtube-accent-text transition"
                >
                  {item.artistOrChannel}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    toggleSubscription({
                      id: chId,
                      provider: item.provider,
                      providerId: item.channelId || item.artistOrChannel,
                      name: item.artistOrChannel,
                      avatar: item.thumbnail,
                    })
                  }
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
                    isFollowing ? 'jtube-surface-2 border' : 'jtube-accent-bg text-white'
                  }`}
                >
                  {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                  {isFollowing ? 'Following' : 'Follow'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleLike(item)}
                  className={`px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 ${
                    isLiked ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'jtube-surface-2'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5" fill={isLiked ? 'currentColor' : 'none'} /> Like
                </button>
                <button
                  type="button"
                  onClick={() => toggleWatchLater(item)}
                  className={`px-3 py-1.5 rounded-full border text-xs font-medium flex items-center gap-1.5 ${
                    isSavedLater ? 'bg-amber-500/20 border-amber-500/40 text-amber-300' : 'jtube-surface-2'
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" fill={isSavedLater ? 'currentColor' : 'none'} /> Watch Later
                </button>
                <button
                  type="button"
                  onClick={() => setPlaylistPickerItem(item)}
                  className="px-3 py-1.5 rounded-full jtube-surface-2 border text-xs font-medium flex items-center gap-1.5"
                >
                  <ListPlus className="w-3.5 h-3.5" /> Save
                </button>
                <button
                  type="button"
                  onClick={() => setShareItem(item)}
                  className="px-3 py-1.5 rounded-full jtube-surface-2 border text-xs font-medium flex items-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" /> Share
                </button>
              </div>
            </div>

            {/* Chapters */}
            {item.chapters && item.chapters.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider jtube-muted">Chapters</h3>
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {item.chapters.map((ch) => (
                    <button
                      key={`${ch.startTime}-${ch.title}`}
                      type="button"
                      onClick={() => playerManager.seekTo(ch.startTime)}
                      className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs hover:border-rose-500/50 shrink-0 text-left"
                    >
                      <span className="jtube-accent-text font-mono mr-1.5">{formatDuration(ch.startTime)}</span>
                      <span>{ch.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Metadata & Description */}
            <div className="pt-3 border-t border-white/10 text-xs jtube-muted space-y-2">
              <div className="flex flex-wrap gap-3">
                {item.views ? <span>{formatCompactNumber(item.views)} views</span> : null}
                {item.publishedAt ? <span>Published: {item.publishedAt.slice(0, 10)}</span> : null}
                <span className="capitalize">Provider: {item.provider}</span>
              </div>
              {item.description && (
                <p className="whitespace-pre-line text-slate-300 leading-relaxed max-h-44 overflow-y-auto">
                  {item.description}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Related Videos Column (hidden in Distraction-Free Focus View) */}
        {!settings.distractionFreeWatch && (
          <div className="space-y-3">
            <h2 className="font-bold text-base">Up Next &amp; Related</h2>
            {loadingRelated ? (
              <div className="space-y-3 animate-pulse">
                {[...Array(5)].map((_, idx) => (
                  <div key={idx} className="h-24 rounded-2xl bg-white/5" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-1 gap-3">
                {related.map((r) => (
                  <MediaCard key={r.id} item={r} queueContext={related} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
