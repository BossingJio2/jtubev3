import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Info,
  RotateCcw,
  Save,
  Sliders,
  Sparkles,
  Upload,
} from 'lucide-react';
import { applyPresetToConfig, audioEngine, BUILTIN_DSP_PRESETS } from '../../services/audioEngine';
import { DEFAULT_DSP_CONFIG } from '../../services/db';
import { useApp } from '../../state/AppContext';

export const SoundLabView: React.FC = () => {
  const { dspConfig, updateDspConfig, customPresets, saveCustomPreset, player, showToast } = useApp();
  const [presetInput, setPresetInput] = useState('');
  const spectrumRef = useRef<HTMLCanvasElement | null>(null);
  const waveRef = useRef<HTMLCanvasElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  // Real-time Frequency Spectrum + Waveform Analyzer Loop
  useEffect(() => {
    let raf = 0;
    const freqBuf = new Uint8Array(new ArrayBuffer(96));
    const timeBuf = new Uint8Array(new ArrayBuffer(256));

    const draw = () => {
      raf = requestAnimationFrame(draw);
      const specCanvas = spectrumRef.current;
      if (specCanvas) {
        const ctx = specCanvas.getContext('2d');
        if (ctx) {
          const w = specCanvas.width;
          const h = specCanvas.height;
          ctx.clearRect(0, 0, w, h);
          const ok = player.dspAvailable && audioEngine.getFrequencyData(freqBuf);
          const barW = w / freqBuf.length;
          for (let i = 0; i < freqBuf.length; i++) {
            const val = ok ? freqBuf[i] / 255 : 0.04;
            const barH = Math.max(2, val * h * 0.92);
            const grad = ctx.createLinearGradient(0, h, 0, h - barH);
            grad.addColorStop(0, '#f43f5e');
            grad.addColorStop(1, '#8b5cf6');
            ctx.fillStyle = grad;
            ctx.fillRect(i * barW + 1, h - barH, Math.max(2, barW - 2), barH);
          }
        }
      }

      const wCanvas = waveRef.current;
      if (wCanvas) {
        const ctx = wCanvas.getContext('2d');
        if (ctx) {
          const w = wCanvas.width;
          const h = wCanvas.height;
          ctx.clearRect(0, 0, w, h);
          const ok = player.dspAvailable && audioEngine.getTimeDomainData(timeBuf);
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          for (let i = 0; i < timeBuf.length; i++) {
            const x = (i / (timeBuf.length - 1)) * w;
            const v = ok ? timeBuf[i] / 128 - 1 : 0;
            const y = h / 2 + v * (h * 0.42);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
    };

    draw();
    return () => cancelAnimationFrame(raf);
  }, [player.dspAvailable]);

  const exportDsp = () => {
    const blob = new Blob([JSON.stringify(dspConfig, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `jtube-sound-preset-${dspConfig.presetName.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importDsp = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed.bands) && parsed.bands.length === 10) {
        updateDspConfig({ ...DEFAULT_DSP_CONFIG, ...parsed });
        showToast('Imported audio DSP preset.');
      } else {
        showToast('Invalid audio preset JSON.');
      }
    } catch {
      showToast('Failed to read audio preset file.');
    }
  };

  const allPresetNames = [...Object.keys(BUILTIN_DSP_PRESETS), ...Object.keys(customPresets)];

  return (
    <div className="space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold flex items-center gap-2">
            <Sliders className="w-6 h-6 jtube-accent-text" /> JTube Sound Lab
          </h1>
          <p className="text-xs jtube-muted mt-0.5">
            Real-time Web Audio API Digital Signal Processing, 10-band Graphic EQ, Parametric Band, Dynamics &amp; Analyzers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateDspConfig({ ...dspConfig, enabled: !dspConfig.enabled })}
            className={`px-4 py-2 rounded-full text-xs font-bold border transition ${
              dspConfig.enabled ? 'jtube-accent-bg text-white border-transparent' : 'jtube-surface-2 jtube-muted'
            }`}
          >
            DSP: {dspConfig.enabled ? 'Enabled' : 'Bypassed'}
          </button>
          <button
            type="button"
            onClick={exportDsp}
            className="p-2 rounded-full jtube-surface border jtube-muted hover:text-white"
            title="Export DSP Settings"
          >
            <Download className="w-4 h-4" />
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) importDsp(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="p-2 rounded-full jtube-surface border jtube-muted hover:text-white"
            title="Import DSP Settings"
          >
            <Upload className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              updateDspConfig(DEFAULT_DSP_CONFIG);
              showToast('Reset audio settings to Flat.');
            }}
            className="p-2 rounded-full jtube-surface border jtube-muted hover:text-white"
            title="Reset to Flat"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Honest Capability Banner */}
      {!player.dspAvailable && (
        <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex items-start gap-2.5">
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <strong>DSP Status: Waiting for direct audio stream.</strong> Currently playing{' '}
            {player.activeEngine === 'youtube-iframe'
              ? 'a YouTube IFrame embed (cross-origin browser sandboxing prevents capturing audio samples from YouTube iframes).'
              : 'no active direct stream.'}{' '}
            YouTube embeds do not expose raw audio to Web Audio; EQ and live analyzers are unavailable for this source.
          </div>
        </div>
      )}

      {/* Live Spectrum & Waveform Analyzers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="jtube-surface border rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs jtube-muted">
            <span className="font-semibold flex items-center gap-1.5"><Sparkles className="w-3.5 h-3.5 jtube-accent-text" /> Frequency Spectrum (FFT)</span>
            <span>{player.dspAvailable ? 'Live' : 'Idle'}</span>
          </div>
          <canvas ref={spectrumRef} width={480} height={110} className="w-full h-28 rounded-xl bg-black/40" />
        </div>
        <div className="jtube-surface border rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between text-xs jtube-muted">
            <span className="font-semibold">Waveform Oscilloscope</span>
            <span>{player.dspAvailable ? 'Live' : 'Idle'}</span>
          </div>
          <canvas ref={waveRef} width={480} height={110} className="w-full h-28 rounded-xl bg-black/40" />
        </div>
      </div>

      {/* Presets Strip */}
      <div className="jtube-surface border rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold text-sm">Audio Presets</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!presetInput.trim()) return;
              saveCustomPreset(presetInput.trim(), dspConfig);
              updateDspConfig({ ...dspConfig, presetName: presetInput.trim() });
              setPresetInput('');
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={presetInput}
              onChange={(e) => setPresetInput(e.target.value)}
              placeholder="Save custom preset name..."
              className="px-3 py-1.5 rounded-xl jtube-surface-2 border text-xs"
            />
            <button type="submit" className="px-3 py-1.5 rounded-xl jtube-accent-bg text-white text-xs font-semibold flex items-center gap-1">
              <Save className="w-3.5 h-3.5" /> Save
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {allPresetNames.map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => {
                if (customPresets[name]) {
                  updateDspConfig(customPresets[name]);
                } else {
                  updateDspConfig(applyPresetToConfig(dspConfig, name));
                }
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition ${
                dspConfig.presetName === name ? 'jtube-accent-bg text-white' : 'jtube-surface-2 border jtube-muted hover:text-white'
              }`}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {/* 10-Band Graphic Equalizer */}
      <div className="jtube-surface border rounded-2xl p-5 space-y-4">
        <h2 className="font-bold text-sm">10-Band Graphic Equalizer (-12 dB to +12 dB)</h2>
        <div className="grid grid-cols-5 sm:grid-cols-10 gap-3">
          {dspConfig.bands.map((band, idx) => (
            <div key={band.label} className="flex flex-col items-center gap-2 p-2 rounded-xl jtube-surface-2 border">
              <span className="text-[11px] font-mono tabular-nums jtube-accent-text">
                {band.gain > 0 ? `+${band.gain}` : band.gain}dB
              </span>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={band.gain}
                onChange={(e) => {
                  const bands = dspConfig.bands.map((b, i) => (i === idx ? { ...b, gain: Number(e.target.value) } : b));
                  updateDspConfig({ ...dspConfig, presetName: 'Custom User Preset', bands });
                }}
                aria-label={`${band.label} gain`}
                className="h-28 w-2 accent-rose-500 cursor-pointer"
                style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
              />
              <span className="text-[11px] font-semibold jtube-muted">{band.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Enhancement, Spatial & Dynamics Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="jtube-surface border rounded-2xl p-5 space-y-4">
          <h2 className="font-bold text-sm">Tone &amp; Spatial Shaping</h2>
          {[
            { label: 'Preamp Gain', val: dspConfig.preampDb, min: -12, max: 12, step: 0.5, unit: 'dB', key: 'preampDb' as const },
            { label: 'Bass Enhancement', val: dspConfig.bassBoostDb, min: 0, max: 12, step: 0.5, unit: 'dB', key: 'bassBoostDb' as const },
            { label: 'Vocal Clarity', val: dspConfig.vocalClarityDb, min: 0, max: 12, step: 0.5, unit: 'dB', key: 'vocalClarityDb' as const },
            { label: 'Treble Enhancement', val: dspConfig.trebleBoostDb, min: 0, max: 12, step: 0.5, unit: 'dB', key: 'trebleBoostDb' as const },
            { label: 'Stereo Widening', val: dspConfig.stereoWidth, min: 0, max: 2, step: 0.05, unit: 'x', key: 'stereoWidth' as const },
            { label: 'Channel Balance (L / R)', val: dspConfig.channelBalance, min: -1, max: 1, step: 0.05, unit: '', key: 'channelBalance' as const },
          ].map((ctrl) => (
            <div key={ctrl.key} className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>{ctrl.label}</span>
                <span className="font-mono jtube-accent-text">{ctrl.val}{ctrl.unit}</span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={ctrl.val}
                onChange={(e) => updateDspConfig({ ...dspConfig, [ctrl.key]: Number(e.target.value) })}
                className="w-full accent-rose-500"
              />
            </div>
          ))}
        </div>

        <div className="jtube-surface border rounded-2xl p-5 space-y-4">
          <h2 className="font-bold text-sm">Parametric EQ &amp; Dynamics Protection</h2>

          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>Enable Parametric Filter</span>
            <input
              type="checkbox"
              checked={dspConfig.parametric.enabled}
              onChange={(e) => updateDspConfig({ ...dspConfig, parametric: { ...dspConfig.parametric, enabled: e.target.checked } })}
              className="accent-rose-500"
            />
          </label>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="space-y-1">
              <span className="jtube-muted block">Freq (Hz)</span>
              <input
                type="number"
                min={20}
                max={16000}
                value={dspConfig.parametric.frequency}
                onChange={(e) => updateDspConfig({ ...dspConfig, parametric: { ...dspConfig.parametric, frequency: Number(e.target.value) } })}
                className="w-full px-2.5 py-1.5 rounded-lg jtube-surface-2 border"
              />
            </label>
            <label className="space-y-1">
              <span className="jtube-muted block">Q Factor</span>
              <input
                type="number"
                min={0.3}
                max={10}
                step={0.1}
                value={dspConfig.parametric.q}
                onChange={(e) => updateDspConfig({ ...dspConfig, parametric: { ...dspConfig.parametric, q: Number(e.target.value) } })}
                className="w-full px-2.5 py-1.5 rounded-lg jtube-surface-2 border"
              />
            </label>
            <label className="space-y-1">
              <span className="jtube-muted block">Gain (dB)</span>
              <input
                type="number"
                min={-12}
                max={12}
                step={0.5}
                value={dspConfig.parametric.gainDb}
                onChange={(e) => updateDspConfig({ ...dspConfig, parametric: { ...dspConfig.parametric, gainDb: Number(e.target.value) } })}
                className="w-full px-2.5 py-1.5 rounded-lg jtube-surface-2 border"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-white/10 space-y-3">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span>Volume Booster (Clipping Protected)</span>
                <span className="font-mono jtube-accent-text">+{dspConfig.volumeBoosterDb} dB</span>
              </div>
              <input
                type="range"
                min={0}
                max={9}
                step={0.5}
                value={dspConfig.volumeBoosterDb}
                onChange={(e) => updateDspConfig({ ...dspConfig, volumeBoosterDb: Number(e.target.value) })}
                className="w-full accent-rose-500"
              />
            </div>

            {[
              { label: 'Loudness Normalization', key: 'loudnessNormalization' as const },
              { label: 'Dynamic Range Compressor', key: 'compressorEnabled' as const },
              { label: 'Brickwall Anti-Clip Limiter', key: 'limiterEnabled' as const },
            ].map((tog) => (
              <label key={tog.key} className="flex items-center justify-between text-xs cursor-pointer">
                <span>{tog.label}</span>
                <input
                  type="checkbox"
                  checked={dspConfig[tog.key]}
                  onChange={(e) => updateDspConfig({ ...dspConfig, [tog.key]: e.target.checked })}
                  className="accent-rose-500"
                />
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
