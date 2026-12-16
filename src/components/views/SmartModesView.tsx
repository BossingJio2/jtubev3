import React, { useEffect, useState } from 'react';
import {
  Clock,
  Compass,
  Flame,
  History,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  Timer,
  Volume2,
  Waves,
} from 'lucide-react';
import { audioEngine, type AmbientSoundType } from '../../services/audioEngine';
import { contentRegistry } from '../../services/providers';
import { playerManager } from '../../services/playerManager';
import { buildSmartMix, MOOD_DEFINITIONS } from '../../services/smartFeatures';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { formatDuration } from '../../utils/format';
import { MediaCard } from '../media/MediaCard';

type SmartTab = 'mix' | 'flow' | 'focus' | 'party' | 'discover' | 'time-machine' | 'mood';

export const SmartModesView: React.FC = () => {
  const { route, settings, history, liked, player, showToast } = useApp();
  const initialTab = (route.params.get('tab') as SmartTab) || 'mix';
  const [tab, setTab] = useState<SmartTab>(initialTab);

  // Smart Mix & Mood
  const [selectedMood, setSelectedMood] = useState<string>('focused');
  const [pool, setPool] = useState<MediaItem[]>([]);
  const [mixItems, setMixItems] = useState<MediaItem[]>([]);

  // Focus Pomodoro + Ambient
  const [pomodoroSec, setPomodoroSec] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroMode, setPomodoroMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [ambient, setAmbient] = useState<AmbientSoundType>(audioEngine.getAmbientType());
  const [ambientVol, setAmbientVol] = useState(0.35);

  // Time Machine
  const [decade, setDecade] = useState('1990s');
  const [eraItems, setEraItems] = useState<MediaItem[]>([]);
  const [loadingEra, setLoadingEra] = useState(false);

  // Party Canvas
  const [partyCanvas, setPartyCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const paramTab = route.params.get('tab') as SmartTab | null;
    if (paramTab) setTab(paramTab);
  }, [route.params]);

  useEffect(() => {
    contentRegistry.getMusicHome('All', settings).then(setPool).catch(() => undefined);
  }, [settings]);

  useEffect(() => {
    setMixItems(buildSmartMix(history, liked, pool, tab === 'mood' ? selectedMood : undefined, 20));
  }, [history, liked, pool, tab, selectedMood]);

  // Pomodoro tick
  useEffect(() => {
    if (!pomodoroRunning) return;
    const id = window.setInterval(() => {
      setPomodoroSec((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          showToast(pomodoroMode === 'focus' ? 'Focus session complete! Take a break.' : 'Break finished! Ready to focus.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [pomodoroRunning, pomodoroMode, showToast]);

  // Time Machine fetch
  useEffect(() => {
    if (tab !== 'time-machine') return;
    let active = true;
    setLoadingEra(true);
    contentRegistry.getTimeMachine(decade, settings).then((res) => {
      if (active) {
        setEraItems(res);
        setLoadingEra(false);
      }
    });
    return () => {
      active = false;
    };
  }, [tab, decade, settings]);

  // Party visualizer loop
  useEffect(() => {
    if (tab !== 'party' || !partyCanvas) return;
    let raf = 0;
    const ctx = partyCanvas.getContext('2d');
    const freqBuf = new Uint8Array(new ArrayBuffer(128));
    let phase = 0;

    const render = () => {
      raf = requestAnimationFrame(render);
      if (!ctx) return;
      const w = partyCanvas.width;
      const h = partyCanvas.height;
      ctx.fillStyle = 'rgba(7, 9, 15, 0.25)';
      ctx.fillRect(0, 0, w, h);

      const hasDsp = player.dspAvailable && audioEngine.getFrequencyData(freqBuf);
      phase += player.isPlaying ? 0.05 : 0.01;

      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.22;

      for (let i = 0; i < 64; i++) {
        const angle = (i / 64) * Math.PI * 2 + phase * 0.25;
        const amp = hasDsp
          ? freqBuf[i] / 255
          : player.isPlaying
          ? 0.25 + 0.2 * Math.sin(phase * 2 + i * 0.35)
          : 0.08;
        const r2 = baseR + amp * (Math.min(w, h) * 0.22);
        const x1 = cx + Math.cos(angle) * baseR;
        const y1 = cy + Math.sin(angle) * baseR;
        const x2 = cx + Math.cos(angle) * r2;
        const y2 = cy + Math.sin(angle) * r2;

        ctx.strokeStyle = `hsl(${(i * 5 + phase * 20) % 360}, 85%, 60%)`;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
    };
    render();
    return () => cancelAnimationFrame(raf);
  }, [tab, partyCanvas, player.dspAvailable, player.isPlaying]);

  const startPomodoroPreset = (mode: 'focus' | 'short' | 'long', mins: number) => {
    setPomodoroRunning(false);
    setPomodoroMode(mode);
    setPomodoroSec(mins * 60);
  };

  const launchFlow = async () => {
    showToast('Launching JTube Flow adaptive discovery stream...');
    const seed = history[0]?.item.genre || liked[0]?.genre || 'electronic chill';
    const fresh = await contentRegistry.search(seed, 'music', settings, 'youtube');
    const flowQueue = buildSmartMix(history, liked, [...fresh.items, ...pool], undefined, 30);
    if (flowQueue.length > 0) {
      playerManager.playItem(flowQueue[0], { queue: flowQueue, queueIndex: 0, preferredMode: 'audio' });
    }
  };

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Sparkles className="w-6 h-6 jtube-accent-text" /> JTube Intelligent Modes
          </h1>
          <p className="text-xs jtube-muted mt-0.5">
            Smart Mix, Adaptive Flow, Focus Workspace, Party Visualizer, Discover, Time Machine &amp; Mood Engine.
          </p>
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          { id: 'mix' as const, label: 'Smart Mix', icon: Sparkles },
          { id: 'flow' as const, label: 'JTube Flow', icon: Radio },
          { id: 'focus' as const, label: 'JTube Focus', icon: Timer },
          { id: 'party' as const, label: 'JTube Party', icon: Flame },
          { id: 'discover' as const, label: 'Discover', icon: Compass },
          { id: 'time-machine' as const, label: 'Time Machine', icon: History },
          { id: 'mood' as const, label: 'JTube Mood', icon: Waves },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 transition ${
              tab === id ? 'jtube-accent-bg text-white' : 'jtube-surface border jtube-muted hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* TAB: Smart Mix */}
      {tab === 'mix' && (
        <section className="space-y-4">
          <div className="jtube-surface border rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold">Personalized Smart Mix</h2>
              <p className="text-xs jtube-muted mt-1">
                Weighted in real time from your {history.length} played items, {liked.length} likes, and live open music discovery.
              </p>
            </div>
            {mixItems.length > 0 && (
              <button
                type="button"
                onClick={() => playerManager.playItem(mixItems[0], { queue: mixItems, queueIndex: 0 })}
                className="px-5 py-2.5 rounded-full jtube-accent-bg text-white text-sm font-bold flex items-center gap-2 shrink-0"
              >
                <Play className="w-4 h-4" fill="currentColor" /> Play Smart Mix
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {mixItems.map((item) => (
              <MediaCard key={`sm-${item.id}`} item={item} queueContext={mixItems} />
            ))}
          </div>
        </section>
      )}

      {/* TAB: Flow */}
      {tab === 'flow' && (
        <section className="jtube-surface border rounded-3xl p-8 text-center space-y-5">
          <div className="w-20 h-20 rounded-full jtube-accent-bg mx-auto flex items-center justify-center shadow-2xl">
            <Radio className="w-10 h-10 text-white" />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h2 className="text-2xl font-extrabold">JTube Flow — Endless Adaptive Radio</h2>
            <p className="text-sm jtube-muted">
              Generates an uninterrupted queue blending your favorite artists and genres with fresh independent discoveries.
            </p>
          </div>
          <button
            type="button"
            onClick={launchFlow}
            className="px-6 py-3 rounded-full jtube-accent-bg text-white font-bold text-sm inline-flex items-center gap-2 shadow-xl hover:scale-105 transition"
          >
            <Play className="w-4 h-4" fill="currentColor" /> Start My Flow
          </button>
        </section>
      )}

      {/* TAB: Focus */}
      {tab === 'focus' && (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pomodoro Timer */}
          <div className="jtube-surface border rounded-3xl p-6 space-y-5 text-center">
            <h2 className="text-lg font-bold flex items-center justify-center gap-2">
              <Clock className="w-5 h-5 text-emerald-400" /> Pomodoro Focus Timer
            </h2>
            <div className="flex justify-center gap-2">
              {[
                { m: 'focus' as const, label: 'Focus (25m)', mins: 25 },
                { m: 'short' as const, label: 'Short Break (5m)', mins: 5 },
                { m: 'long' as const, label: 'Long Break (15m)', mins: 15 },
              ].map((p) => (
                <button
                  key={p.m}
                  type="button"
                  onClick={() => startPomodoroPreset(p.m, p.mins)}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium border ${
                    pomodoroMode === p.m ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'jtube-surface-2'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="text-6xl font-black tabular-nums tracking-tight py-4">
              {formatDuration(pomodoroSec)}
            </div>

            <div className="flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setPomodoroRunning((v) => !v)}
                className="px-6 py-2.5 rounded-full bg-emerald-500 text-slate-950 font-bold text-sm flex items-center gap-2"
              >
                {pomodoroRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {pomodoroRunning ? 'Pause' : 'Start Timer'}
              </button>
              <button
                type="button"
                onClick={() => startPomodoroPreset(pomodoroMode, pomodoroMode === 'focus' ? 25 : pomodoroMode === 'short' ? 5 : 15)}
                className="p-2.5 rounded-full jtube-surface-2 border"
                aria-label="Reset timer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Built-in Web Audio Ambient Soundscapes */}
          <div className="jtube-surface border rounded-3xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-bold flex items-center gap-2">
                <Waves className="w-5 h-5 text-cyan-400" /> Offline Focus Ambient Soundscape
              </h2>
              <p className="text-xs jtube-muted mt-1">
                Synthesized locally via Web Audio API — works 100% offline with zero bandwidth alongside your music.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {[
                { id: 'off' as const, label: 'Off', desc: 'Silence ambient layer' },
                { id: 'rain' as const, label: 'Steady Rain', desc: 'Filtered rainfall texture' },
                { id: 'brown' as const, label: 'Deep Brown Noise', desc: 'Warm low-frequency mask' },
                { id: 'pink' as const, label: 'Soft Pink Noise', desc: 'Balanced acoustic comfort' },
                { id: 'binaural' as const, label: 'Alpha Focus Drone', desc: '10Hz gentle stereo beat' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setAmbient(opt.id);
                    audioEngine.startAmbient(opt.id, ambientVol);
                  }}
                  className={`p-3 rounded-2xl border text-left transition ${
                    ambient === opt.id ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200' : 'jtube-surface-2 hover:bg-white/10'
                  }`}
                >
                  <div className="font-semibold text-sm">{opt.label}</div>
                  <div className="text-[11px] jtube-muted">{opt.desc}</div>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-2">
              <Volume2 className="w-4 h-4 jtube-muted" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={ambientVol}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setAmbientVol(v);
                  audioEngine.setAmbientVolume(v);
                }}
                className="flex-1 accent-cyan-400"
                aria-label="Ambient volume"
              />
              <span className="text-xs tabular-nums w-10 text-right">{Math.round(ambientVol * 100)}%</span>
            </div>
          </div>
        </section>
      )}

      {/* TAB: Party */}
      {tab === 'party' && (
        <section className="rounded-3xl jtube-surface border p-6 space-y-5 text-center">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-left">
              <h2 className="text-xl font-bold">JTube Party Visualizer</h2>
              <p className="text-xs jtube-muted">
                {player.currentItem ? `Now Playing: ${player.currentItem.title} — ${player.currentItem.artistOrChannel}` : 'Play any track to pulse with the visualizer.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => playerManager.togglePlayPause()}
              className="px-4 py-2 rounded-full jtube-accent-bg text-white text-xs font-bold"
            >
              {player.isPlaying ? 'Pause' : 'Play'}
            </button>
          </div>
          <canvas
            ref={setPartyCanvas}
            width={760}
            height={360}
            className="w-full max-w-3xl mx-auto rounded-2xl bg-[#07090f] border border-white/10"
          />
        </section>
      )}

      {/* TAB: Discover */}
      {tab === 'discover' && (
        <section className="space-y-4">
          <div className="jtube-surface border rounded-2xl p-5 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Underrated &amp; Fresh Discoveries</h2>
              <p className="text-xs jtube-muted">Explore independent artists and tracks outside your usual rotation.</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[...pool]
              .filter((p) => !history.some((h) => h.item.id === p.id))
              .slice(0, 12)
              .map((item) => (
                <MediaCard key={`disc-${item.id}`} item={item} queueContext={pool} />
              ))}
          </div>
        </section>
      )}

      {/* TAB: Time Machine */}
      {tab === 'time-machine' && (
        <section className="space-y-4">
          <div className="jtube-surface border rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold">JTube Time Machine</h2>
              <p className="text-xs jtube-muted">Jump back to classic eras across music and classic videos.</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {['1960s', '1970s', '1980s', '1990s', '2000s', '2010s', '2020s'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDecade(d)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold ${
                    decade === d ? 'jtube-accent-bg text-white' : 'jtube-surface-2 border jtube-muted hover:text-white'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
          {loadingEra ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-52 rounded-2xl bg-white/10" />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {eraItems.map((item) => (
                <MediaCard key={`era-${item.id}`} item={item} queueContext={eraItems} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: Mood */}
      {tab === 'mood' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {MOOD_DEFINITIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setSelectedMood(m.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition ${
                  selectedMood === m.id ? 'jtube-accent-bg text-white' : 'jtube-surface border jtube-muted hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {mixItems.map((item) => (
              <MediaCard key={`mood-${item.id}`} item={item} queueContext={mixItems} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
