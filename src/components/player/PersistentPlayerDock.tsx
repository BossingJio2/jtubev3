import React, { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';

/**
 * Permanent media host rendered at App root.
 * Never unmounts during page navigation so <audio>, <video>, and YouTube <iframe> stay intact.
 */
export const PersistentPlayerDock: React.FC = () => {
  const { player, route, nowPlayingOpen, floatingMiniVideo, setFloatingMiniVideo, navigate } = useApp();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytHostRef = useRef<HTMLDivElement | null>(null);
  const [slotRect, setSlotRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    if (audioRef.current && videoRef.current && ytHostRef.current) {
      playerManager.mountMediaElements(audioRef.current, videoRef.current, ytHostRef.current);
    }
  }, []);

  const isVideoEngine = player.activeEngine === 'html-video' || player.activeEngine === 'youtube-iframe';
  const showInWatch = route.name === 'watch' && !nowPlayingOpen && player.mode === 'video';
  const showInNowPlaying = nowPlayingOpen && (player.mode === 'video' || player.activeEngine === 'youtube-iframe');
  const showFloatingMini =
    !showInWatch &&
    !showInNowPlaying &&
    floatingMiniVideo &&
    player.currentItem !== null &&
    (player.mode === 'video' || player.activeEngine === 'youtube-iframe') &&
    isVideoEngine;

  useEffect(() => {
    const slotId = showInNowPlaying
      ? 'jtube-nowplaying-stage'
      : showInWatch
      ? 'jtube-watch-stage'
      : null;

    if (!slotId) {
      setSlotRect(null);
      return;
    }

    const updateRect = () => {
      const el = document.getElementById(slotId);
      if (el) {
        setSlotRect(el.getBoundingClientRect());
      } else {
        setSlotRect(null);
      }
    };

    updateRect();
    const ro = new ResizeObserver(updateRect);
    const target = document.getElementById(slotId);
    if (target) ro.observe(target);

    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);
    const raf = window.setInterval(updateRect, 250);

    return () => {
      ro.disconnect();
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
      window.clearInterval(raf);
    };
  }, [showInWatch, showInNowPlaying, route.name, nowPlayingOpen]);

  let stageStyle: React.CSSProperties;
  if ((showInWatch || showInNowPlaying) && slotRect && slotRect.width > 0) {
    stageStyle = {
      position: 'fixed',
      top: `${slotRect.top}px`,
      left: `${slotRect.left}px`,
      width: `${slotRect.width}px`,
      height: `${slotRect.height}px`,
      zIndex: showInNowPlaying ? 65 : 25,
      opacity: 1,
      pointerEvents: 'auto',
      borderRadius: '0.75rem',
      overflow: 'hidden',
    };
  } else if (showFloatingMini) {
    stageStyle = {
      position: 'fixed',
      bottom: window.innerWidth < 768 ? '9rem' : '5.75rem',
      right: '1rem',
      width: 'min(320px, calc(100vw - 2rem))',
      aspectRatio: '16 / 9',
      zIndex: 45,
      opacity: 1,
      pointerEvents: 'auto',
      borderRadius: '0.75rem',
      overflow: 'hidden',
      boxShadow: '0 20px 50px rgba(0,0,0,0.65)',
      border: '1px solid rgba(255,255,255,0.14)',
    };
  } else {
    // Keep mounted at 1x1 off-interaction without display:none so background audio/iframe keeps running
    stageStyle = {
      position: 'fixed',
      bottom: 0,
      right: 0,
      width: '2px',
      height: '2px',
      opacity: 0,
      pointerEvents: 'none',
      zIndex: -1,
      overflow: 'hidden',
    };
  }

  return (
    <>
      {/* Persistent HTML5 Audio Element */}
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      {/* Persistent Visual Video / YouTube IFrame Stage */}
      <div id="jtube-persistent-stage" style={stageStyle} className="bg-black transition-[border-radius] duration-200">
        {showFloatingMini && (
          <div className="absolute top-1.5 right-1.5 z-20 flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate('watch', { v: player.currentItem?.id })}
              className="p-1.5 rounded-full bg-black/75 text-white hover:bg-rose-600 transition"
              title="Return to Watch View"
              aria-label="Return to Watch View"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFloatingMiniVideo(false)}
              className="p-1.5 rounded-full bg-black/75 text-white hover:bg-slate-700 transition"
              title="Minimize Floating Video (Keep Playing)"
              aria-label="Minimize Floating Video"
            >
              <Minimize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <video
          ref={videoRef}
          playsInline
          controls={player.activeEngine === 'html-video'}
          className={`w-full h-full object-contain bg-black ${player.activeEngine === 'html-video' ? 'block' : 'hidden'}`}
        />

        <div
          className={`w-full h-full bg-black ${player.activeEngine === 'youtube-iframe' ? 'block' : 'hidden'}`}
        >
          <div ref={ytHostRef} className="w-full h-full" />
        </div>
      </div>

      {!showInWatch && !showInNowPlaying && !floatingMiniVideo && player.currentItem && player.mode === 'video' && isVideoEngine && (
        <button
          type="button"
          onClick={() => setFloatingMiniVideo(true)}
          className="fixed bottom-24 right-4 z-40 px-3 py-1.5 rounded-full jtube-glass border text-xs font-medium flex items-center gap-1.5 shadow-lg hover:scale-105 transition"
          title="Restore floating video window"
        >
          <Maximize2 className="w-3.5 h-3.5 jtube-accent-text" />
          Show Floating Video
          <X
            className="w-3 h-3 opacity-60 hover:opacity-100"
            onClick={(e) => {
              e.stopPropagation();
              playerManager.toggleMode('audio');
            }}
          />
        </button>
      )}
    </>
  );
};
