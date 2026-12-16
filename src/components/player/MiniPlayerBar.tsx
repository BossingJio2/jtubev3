import React from 'react';
import {
  AudioLines,
  FileText,
  Heart,
  ListMusic,
  Maximize2,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';

export const MiniPlayerBar: React.FC = () => {
  const {
    player,
    liked,
    toggleLike,
    nowPlayingOpen,
    setNowPlayingOpen,
    queueOpen,
    setQueueOpen,
    lyricsOpen,
    setLyricsOpen,
    setSleepModalOpen,
    navigate,
  } = useApp();

  const item = player.currentItem;
  if (!item) return null;

  const isLiked = liked.some((l) => l.id === item.id);
  const progressPct = player.duration > 0 ? Math.min(100, (player.currentTime / player.duration) * 100) : 0;

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-50 jtube-playerbar border-t px-3 sm:px-5 pt-1.5 pb-2 sm:pb-2.5 shadow-2xl"
      role="region"
      aria-label="Persistent Media Player"
    >
      {/* Interactive Scrub Bar */}
      <div className="relative w-full h-1.5 bg-white/10 rounded-full mb-2 group cursor-pointer">
        <div
          className="h-full jtube-accent-bg rounded-full transition-all duration-150"
          style={{ width: `${progressPct}%` }}
        />
        <input
          type="range"
          min={0}
          max={Math.max(1, player.duration || 100)}
          step={0.5}
          value={player.currentTime}
          onChange={(e) => playerManager.seekTo(Number(e.target.value))}
          aria-label="Seek media position"
          className="absolute inset-0 w-full h-3 -top-1 opacity-0 cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between gap-2 sm:gap-4 max-w-[1600px] mx-auto">
        {/* Left: Artwork + Track Info */}
        <div className="flex items-center gap-3 min-w-0 flex-1 max-w-xs sm:max-w-sm">
          <button
            type="button"
            onClick={() => {
              if (player.mode === 'video' && item.kind === 'video') {
                navigate('watch', { v: item.id });
              } else {
                setNowPlayingOpen(!nowPlayingOpen);
              }
            }}
            className="relative w-11 h-11 rounded-lg overflow-hidden bg-slate-800 shrink-0 group"
            title="Expand player"
          >
            {item.thumbnail ? (
              <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center jtube-accent-bg text-white">
                <AudioLines className="w-5 h-5" />
              </div>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setNowPlayingOpen(true)}
              className="block text-left text-sm font-semibold truncate w-full hover:underline"
            >
              {item.title}
            </button>
            <div className="flex items-center gap-1.5 text-xs jtube-muted truncate">
              <span className="truncate">{item.artistOrChannel}</span>
              <span className="hidden sm:inline">•</span>
              <span className="hidden sm:inline tabular-nums">
                {formatDuration(player.currentTime)} / {formatDuration(player.duration)}
              </span>
              {player.dspAvailable && (
                <span className="hidden md:inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-medium">
                  <Sparkles className="w-2.5 h-2.5" /> DSP
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => toggleLike(item)}
            aria-label={isLiked ? 'Unlike' : 'Like'}
            className={`p-1.5 rounded-full transition hidden sm:inline-flex ${
              isLiked ? 'text-rose-500' : 'jtube-muted hover:text-white'
            }`}
          >
            <Heart className="w-4 h-4" fill={isLiked ? 'currentColor' : 'none'} />
          </button>
        </div>

        {/* Center: Playback Controls */}
        <div className="flex items-center gap-1 sm:gap-2.5">
          <button
            type="button"
            onClick={() => playerManager.toggleShuffle()}
            aria-label="Toggle shuffle"
            className={`p-2 rounded-full transition hidden md:inline-flex ${
              player.shuffle ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'
            }`}
          >
            <Shuffle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => playerManager.prevTrack()}
            aria-label="Previous track"
            className="p-2 rounded-full hover:bg-white/10 transition hidden sm:block"
          >
            <SkipBack className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={() => playerManager.togglePlayPause()}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            className="w-10 h-10 rounded-full jtube-play-button flex items-center justify-center shadow-lg hover:scale-105 active:scale-95 transition"
          >
            {player.isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={() => playerManager.nextTrack()}
            aria-label="Next track"
            className="p-2 rounded-full hover:bg-white/10 transition"
          >
            <SkipForward className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={() => playerManager.cycleRepeat()}
            aria-label={`Repeat mode: ${player.repeat}`}
            className={`p-2 rounded-full transition hidden md:inline-flex ${
              player.repeat !== 'off' ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'
            }`}
          >
            {player.repeat === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
        </div>

        {/* Right: Audio/Video Toggle + Lyrics + Queue + Volume */}
        <div className="flex items-center gap-1 sm:gap-2 flex-1 justify-end">
          <button
            type="button"
            onClick={() => playerManager.toggleMode()}
            title={
              player.trueAudioOnlyActive
                ? 'True Audio-Only Mode active (reduced bandwidth + Web Audio DSP)'
                : 'Switch between Audio and Video mode'
            }
            className="hidden sm:flex px-2.5 py-1.5 rounded-full text-xs font-medium border jtube-surface-2 hover:bg-white/10 items-center gap-1.5 transition"
          >
            {player.mode === 'audio' ? (
              <>
                <AudioLines className="w-3.5 h-3.5 jtube-accent-text" />
                <span className="hidden sm:inline">Audio</span>
              </>
            ) : (
              <>
                <Video className="w-3.5 h-3.5 jtube-accent-text" />
                <span className="hidden sm:inline">Video</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setLyricsOpen(!lyricsOpen)}
            aria-label="Toggle Lyrics"
            title="Lyrics & Info"
            className={`p-2 rounded-full transition hidden sm:inline-flex ${
              lyricsOpen ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'
            }`}
          >
            <FileText className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setQueueOpen(!queueOpen)}
            aria-label="Toggle Queue"
            title={`Queue (${player.queue.length})`}
            className={`p-2 rounded-full transition relative ${
              queueOpen ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'
            }`}
          >
            <ListMusic className="w-4 h-4" />
            {player.queue.length > 1 && (
              <span className="absolute -top-0.5 -right-0.5 text-[9px] px-1 rounded-full jtube-accent-bg text-white">
                {player.queue.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setSleepModalOpen(true)}
            aria-label="Sleep Timer"
            title="Sleep Timer"
            className={`p-2 rounded-full transition hidden lg:inline-flex ${
              player.sleepTimerRemainingSec ? 'text-amber-400 bg-amber-500/10' : 'jtube-muted hover:text-white'
            }`}
          >
            <Moon className="w-4 h-4" />
          </button>

          <div className="hidden lg:flex items-center gap-1.5 pl-1">
            <button
              type="button"
              onClick={() => playerManager.toggleMute()}
              aria-label={player.muted ? 'Unmute' : 'Mute'}
              className="p-1.5 rounded-full jtube-muted hover:text-white"
            >
              {player.muted || player.volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={player.muted ? 0 : player.volume}
              onChange={(e) => playerManager.setVolume(Number(e.target.value))}
              aria-label="Volume"
              className="w-20 accent-rose-500 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={() => setNowPlayingOpen(!nowPlayingOpen)}
            aria-label="Open Fullscreen Now Playing"
            className="p-2 rounded-full jtube-muted hover:text-white hidden sm:inline-flex"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
