import React from 'react';
import {
  AudioLines,
  Bookmark,
  Heart,
  ListPlus,
  Play,
  PlayCircle,
  Share2,
} from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { formatCompactNumber, formatDuration } from '../../utils/format';

interface MediaCardProps {
  item: MediaItem;
  queueContext?: MediaItem[];
  compact?: boolean;
}

export const MediaCard: React.FC<MediaCardProps> = ({ item, queueContext, compact = false }) => {
  const {
    navigate,
    liked,
    watchLater,
    toggleLike,
    toggleWatchLater,
    setPlaylistPickerItem,
    setShareItem,
    showToast,
  } = useApp();

  const isLiked = liked.some((l) => l.id === item.id);
  const isSavedLater = watchLater.some((w) => w.id === item.id);

  const handleOpen = () => {
    const queue = queueContext && queueContext.length ? queueContext : [item];
    const idx = Math.max(0, queue.findIndex((q) => q.id === item.id));
    if (item.kind === 'video') {
      playerManager.playItem(item, { queue, queueIndex: idx, preferredMode: 'video' });
      navigate('watch', { v: item.id });
    } else {
      playerManager.playItem(item, { queue, queueIndex: idx, preferredMode: 'audio' });
    }
  };

  return (
    <article className="group rounded-2xl jtube-surface border overflow-hidden flex flex-col hover:border-white/25 transition-all duration-200">
      <div
        role="button"
        tabIndex={0}
        onClick={handleOpen}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleOpen();
          }
        }}
        className={`relative w-full ${compact ? 'aspect-square' : 'aspect-video'} bg-slate-900 overflow-hidden cursor-pointer`}
      >
        {item.thumbnail ? (
          <img
            src={item.thumbnail}
            alt={item.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full jtube-accent-bg flex items-center justify-center">
            <AudioLines className="w-10 h-10 text-white/80" />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition flex items-center justify-center">
          <div className="w-12 h-12 rounded-full jtube-accent-bg text-white flex items-center justify-center shadow-xl">
            <Play className="w-5 h-5 ml-0.5" fill="currentColor" />
          </div>
        </div>

        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 backdrop-blur text-[10px] font-semibold uppercase tracking-wide text-slate-200">
          {item.provider}
        </span>

        {item.duration > 0 && (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[11px] font-medium tabular-nums text-white">
            {formatDuration(item.duration)}
          </span>
        )}
      </div>

      <div className="p-3 flex-1 flex flex-col justify-between gap-2">
        <div>
          <button
            type="button"
            onClick={handleOpen}
            className="text-left text-sm font-semibold line-clamp-2 hover:jtube-accent-text transition leading-snug"
          >
            {item.title}
          </button>
          <div className="flex items-center gap-1.5 mt-1 text-xs jtube-muted">
            {item.channelId ? (
              <button
                type="button"
                onClick={() => navigate('channel', { id: item.channelId, name: item.artistOrChannel })}
                className="hover:text-white truncate"
              >
                {item.artistOrChannel}
              </button>
            ) : (
              <span className="truncate">{item.artistOrChannel}</span>
            )}
            {item.views ? <span>• {formatCompactNumber(item.views)}</span> : null}
          </div>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-white/5">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => toggleLike(item)}
              title={isLiked ? 'Unlike' : 'Like'}
              className={`p-1.5 rounded-lg hover:bg-white/10 ${isLiked ? 'text-rose-500' : 'jtube-muted'}`}
            >
              <Heart className="w-3.5 h-3.5" fill={isLiked ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={() => toggleWatchLater(item)}
              title="Watch Later"
              className={`p-1.5 rounded-lg hover:bg-white/10 ${isSavedLater ? 'text-amber-400' : 'jtube-muted'}`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={isSavedLater ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              onClick={() => setPlaylistPickerItem(item)}
              title="Add to Playlist"
              className="p-1.5 rounded-lg jtube-muted hover:text-white hover:bg-white/10"
            >
              <ListPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => {
                playerManager.addToQueue(item, true);
                showToast(`Playing next: ${item.title}`);
              }}
              title="Play Next"
              className="p-1.5 rounded-lg jtube-muted hover:text-white hover:bg-white/10"
            >
              <PlayCircle className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setShareItem(item)}
              title="Share"
              className="p-1.5 rounded-lg jtube-muted hover:text-white hover:bg-white/10"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
