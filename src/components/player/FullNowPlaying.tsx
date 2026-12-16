import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  ChevronDown,
  FileText,
  Heart,
  Info,
  ListMusic,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Video,
} from 'lucide-react';
import { audioEngine } from '../../services/audioEngine';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import { formatDuration } from '../../utils/format';
import { LyricsPanel } from './LyricsPanel';
import { QueueDrawer } from './QueueDrawer';
import { contentRegistry } from '../../services/providers';
import { TrackRow } from '../media/MediaCard';
import type { MediaItem } from '../../types/media';

export const FullNowPlaying: React.FC = () => {
  const {
    player,
    nowPlayingOpen,
    setNowPlayingOpen,
    liked,
    toggleLike,
    setQueueOpen,
    setSleepModalOpen,
    setShareItem,
    navigate,
    settings,
  } = useApp();

  const [tab, setTab] = useState<'player' | 'lyrics' | 'related'>('player');
  const [related, setRelated] = useState<MediaItem[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);
  useEffect(() => {
    if (!nowPlayingOpen || tab !== 'related' || !player.currentItem) return;
    let active = true;
    setRelated([]); setRelatedLoading(true);
    contentRegistry.getRelated(player.currentItem, settings).then(items => { if(active) setRelated(items); }).catch(()=>{}).finally(()=>{if(active)setRelatedLoading(false);});
    return () => {active=false;};
  },[nowPlayingOpen,tab,player.currentItem?.id,settings]);
  const [partyCanvasRef, setPartyCanvasRef] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!nowPlayingOpen || !partyCanvasRef || !player.dspAvailable) return;
    let raf = 0;
    const ctx = partyCanvasRef.getContext('2d');
    const buf = new Uint8Array(new ArrayBuffer(64));

    const draw = () => {
      raf = requestAnimationFrame(draw);
      if (!ctx) return;
      audioEngine.getFrequencyData(buf);
      const w = partyCanvasRef.width;
      const h = partyCanvasRef.height;
      ctx.clearRect(0, 0, w, h);
      const barW = w / buf.length;
      for (let i = 0; i < buf.length; i++) {
        const v = buf[i] / 255;
        const barH = Math.max(3, v * h * 0.9);
        const grad = ctx.createLinearGradient(0, h, 0, h - barH);
        grad.addColorStop(0, '#f43f5e');
        grad.addColorStop(1, '#8b5cf6');
        ctx.fillStyle = grad;
        ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2), barH);
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [nowPlayingOpen, partyCanvasRef, player.dspAvailable]);

  if (!nowPlayingOpen || !player.currentItem) return null;
  const item = player.currentItem;
  const isLiked = liked.some((l) => l.id === item.id);

  return (
    <div
      className="fixed inset-0 z-[60] jtube-now-playing flex flex-col overflow-y-auto"
      role="dialog"
      aria-label="Full-Screen Now Playing"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 sm:px-8 py-4 border-b border-white/10">
        <button
          type="button"
          onClick={() => setNowPlayingOpen(false)}
          className="p-2 rounded-full hover:bg-white/10 flex items-center gap-2 text-sm"
        >
          <ChevronDown className="w-5 h-5" />
          <span className="hidden sm:inline">Minimize</span>
        </button>

        <div className="flex items-center gap-2 bg-white/5 p-1 rounded-full border border-white/10">
          <button
            type="button"
            onClick={() => playerManager.toggleMode('audio')}
            className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition ${
              player.mode === 'audio' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
            }`}
          >
            <AudioLines className="w-3.5 h-3.5" /> Song
          </button>
          <button
            type="button"
            onClick={() => playerManager.toggleMode('video')}
            className={`px-3 py-1 rounded-full text-xs font-medium flex items-center gap-1.5 transition ${
              player.mode === 'video' ? 'jtube-accent-bg text-white' : 'jtube-muted hover:text-white'
            }`}
          >
            <Video className="w-3.5 h-3.5" /> Video
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab(tab === 'lyrics' ? 'player' : 'lyrics')}
            className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 border border-white/10 ${
              tab === 'lyrics' ? 'jtube-accent-bg text-white' : 'hover:bg-white/10'
            }`}
          >
            <FileText className="w-3.5 h-3.5" /> Lyrics
          </button>
          <button
            type="button"
            onClick={() => {
              setNowPlayingOpen(false);
              navigate('sound-lab');
            }}
            className="p-2 rounded-full hover:bg-white/10"
            title="Open Sound Lab EQ"
          >
            <Sliders className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
        {/* Left: Artwork or Live Video Stage */}
        <div className="flex flex-col items-center w-full">
          {(player.mode === 'video' || player.activeEngine === 'youtube-iframe') ? (
            <div id="jtube-nowplaying-stage" className="w-full aspect-video rounded-2xl bg-black border border-white/10 overflow-hidden shadow-2xl" />
          ) : (
            <div className="relative w-full max-w-[460px] aspect-square rounded-lg overflow-hidden shadow-2xl border border-white/10 bg-slate-900">
              {item.artworkLarge || item.thumbnail ? (
                <img src={item.artworkLarge || item.thumbnail} alt={item.title} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full jtube-accent-bg flex items-center justify-center">
                  <AudioLines className="w-24 h-24 text-white/80" />
                </div>
              )}
              {player.dspAvailable && (
                <canvas
                  ref={setPartyCanvasRef}
                  width={360}
                  height={72}
                  className="absolute bottom-0 inset-x-0 w-full h-20 pointer-events-none opacity-90"
                />
              )}
            </div>
          )}

          {player.modeLimitationNotice && (
            <div className="mt-4 max-w-md px-3.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-200 text-xs flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{player.modeLimitationNotice}</span>
            </div>
          )}

          {player.trueAudioOnlyActive && (
            <div className="mt-3 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              True Audio-Only Stream • Lower Bandwidth • Web Audio DSP Active
            </div>
          )}
        </div>

        {/* Right: Controls OR Lyrics */}
        <div className="w-full min-w-0 space-y-5 self-start">
          <div className="grid grid-cols-3 border-b border-white/10">{(['player','lyrics','related'] as const).map(t=><button key={t} type="button" onClick={()=>setTab(t)} className={'py-3 text-sm uppercase tracking-wide font-semibold border-b-2 '+(t===tab?'border-current':'border-transparent jtube-muted')}>{t==='player'?'Up next':t}</button>)}</div>
        {tab === 'related' ? <div className="space-y-1 max-h-[60vh] overflow-auto">{relatedLoading?<p className="jtube-muted text-sm">Loading related tracks…</p>:related.length?related.map(track=><TrackRow key={track.id} item={track} queueContext={related}/>):<p className="jtube-muted text-sm">No related tracks found.</p>}</div> : tab === 'lyrics' ? (
          <div className="h-[62vh] rounded-2xl jtube-surface border overflow-hidden">
            <LyricsPanel embedded />
          </div>
        ) : (
          <div className="flex flex-col gap-5 w-full max-w-md mx-auto lg:mx-0">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-2xl sm:text-3xl font-bold leading-tight">{item.title}</h2>
                <p className="text-base jtube-muted mt-1">{item.artistOrChannel}</p>
                {item.album && <p className="text-xs jtube-muted mt-0.5">{item.album}</p>}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleLike(item)}
                  className={`p-2.5 rounded-full hover:bg-white/10 ${isLiked ? 'text-rose-500' : 'jtube-muted'}`}
                  aria-label="Like"
                >
                  <Heart className="w-5 h-5" fill={isLiked ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => {setNowPlayingOpen(false);setShareItem(item);}}
                  className="p-2.5 rounded-full hover:bg-white/10 jtube-muted"
                  aria-label="Share"
                >
                  <Share2 className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrubber */}
            <div>
              <input
                type="range"
                min={0}
                max={Math.max(1, player.duration || 100)}
                step={0.5}
                value={player.currentTime}
                onChange={(e) => playerManager.seekTo(Number(e.target.value))}
                className="w-full accent-rose-500 cursor-pointer"
                aria-label="Playback position"
              />
              <div className="flex justify-between text-xs jtube-muted tabular-nums mt-1">
                <span>{formatDuration(player.currentTime)}</span>
                <span>{formatDuration(player.duration)}</span>
              </div>
            </div>

            {/* Main Transport */}
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => playerManager.toggleShuffle()}
                className={`p-3 rounded-full ${player.shuffle ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'}`}
                aria-label="Shuffle"
              >
                <Shuffle className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => playerManager.prevTrack()}
                className="p-3 rounded-full hover:bg-white/10"
                aria-label="Previous"
              >
                <SkipBack className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => playerManager.togglePlayPause()}
                className="w-16 h-16 rounded-full jtube-play-button flex items-center justify-center shadow-xl hover:scale-105 transition"
                aria-label={player.isPlaying ? 'Pause' : 'Play'}
              >
                {player.isPlaying ? <Pause className="w-7 h-7" /> : <Play className="w-7 h-7 ml-1" />}
              </button>
              <button
                type="button"
                onClick={() => playerManager.nextTrack()}
                className="p-3 rounded-full hover:bg-white/10"
                aria-label="Next"
              >
                <SkipForward className="w-6 h-6" />
              </button>
              <button
                type="button"
                onClick={() => playerManager.cycleRepeat()}
                className={`p-3 rounded-full ${player.repeat !== 'off' ? 'jtube-accent-text bg-white/10' : 'jtube-muted hover:text-white'}`}
                aria-label="Repeat"
              >
                {player.repeat === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
              </button>
            </div>

            {/* Secondary Actions */}
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {setNowPlayingOpen(false);setQueueOpen(true);}}
                className="px-3 py-2 rounded-xl jtube-surface-2 border text-xs font-medium flex items-center gap-1.5 hover:bg-white/10"
              >
                <ListMusic className="w-4 h-4" /> Queue ({player.queue.length})
              </button>
              <button
                type="button"
                onClick={() => {setNowPlayingOpen(false);setSleepModalOpen(true);}}
                className="px-3 py-2 rounded-xl jtube-surface-2 border text-xs font-medium flex items-center gap-1.5 hover:bg-white/10"
              >
                <Moon className="w-4 h-4" />
                {player.sleepTimerRemainingSec ? formatDuration(player.sleepTimerRemainingSec) : 'Sleep Timer'}
              </button>
              <select
                value={player.playbackRate}
                onChange={(e) => playerManager.setPlaybackRate(Number(e.target.value))}
                className="px-2.5 py-2 rounded-xl jtube-surface-2 border text-xs bg-transparent"
                aria-label="Playback speed"
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => (
                  <option key={r} value={r} className="bg-slate-900">
                    {r}x Speed
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
        {tab === 'player' && <div className="h-[300px] overflow-hidden rounded-lg border jtube-surface"><QueueDrawer embedded/></div>}
        </div>
      </div>
    </div>
  );
};
