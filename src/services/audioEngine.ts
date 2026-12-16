import type { AudioDspConfig } from '../types/media';
import { DEFAULT_DSP_CONFIG, DEFAULT_EQUALIZER_BANDS } from './db';

export const BUILTIN_DSP_PRESETS: Record<string, Partial<AudioDspConfig> & { bandGains: number[] }> = {
  Flat: { bandGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bassBoostDb: 0, trebleBoostDb: 0, vocalClarityDb: 0, stereoWidth: 1, compressorEnabled: false },
  'Bass Boost': { bandGains: [5, 4.5, 3, 1.5, 0, 0, 0, 0, 0, 0], bassBoostDb: 4, trebleBoostDb: 0, vocalClarityDb: 0, stereoWidth: 1.05, compressorEnabled: false },
  'Deep Bass': { bandGains: [7.5, 6.5, 4, 1, -0.5, 0, 0, 0.5, 1, 1], bassBoostDb: 6, trebleBoostDb: 1, vocalClarityDb: 0, stereoWidth: 1.1, compressorEnabled: true },
  'Vocal Clarity': { bandGains: [-2, -1.5, -1, 0, 2, 4, 5, 3.5, 1.5, 0], bassBoostDb: 0, trebleBoostDb: 1.5, vocalClarityDb: 5, stereoWidth: 0.95, compressorEnabled: true },
  Acoustic: { bandGains: [2.5, 2, 1, 0.5, 1.5, 2, 2.5, 3, 2.5, 1.5], bassBoostDb: 1.5, trebleBoostDb: 2, vocalClarityDb: 2, stereoWidth: 1.1, compressorEnabled: false },
  Pop: { bandGains: [-1, 1.5, 3, 3.5, 2, 0, -1, 1.5, 3, 3.5], bassBoostDb: 2, trebleBoostDb: 2, vocalClarityDb: 1.5, stereoWidth: 1.1, compressorEnabled: false },
  Rock: { bandGains: [4, 3, 1.5, -1, -1.5, 0.5, 2.5, 3.5, 4, 4.5], bassBoostDb: 3, trebleBoostDb: 3, vocalClarityDb: 1, stereoWidth: 1.15, compressorEnabled: false },
  Jazz: { bandGains: [3, 2, 1, 1.5, -1, -1, 0, 1.5, 3, 3.5], bassBoostDb: 1.5, trebleBoostDb: 2, vocalClarityDb: 1, stereoWidth: 1.15, compressorEnabled: false },
  Classical: { bandGains: [3.5, 2.5, 1.5, 0.5, -0.5, -0.5, 0, 2, 3, 4], bassBoostDb: 1, trebleBoostDb: 2.5, vocalClarityDb: 0.5, stereoWidth: 1.25, compressorEnabled: false },
  Cinema: { bandGains: [5.5, 4.5, 2, 0, -0.5, 1, 2.5, 3, 2.5, 2], bassBoostDb: 4.5, trebleBoostDb: 2, vocalClarityDb: 3, stereoWidth: 1.4, compressorEnabled: true },
  Podcast: { bandGains: [-4, -3, -1, 1, 3, 4.5, 4, 2.5, 1, -1], bassBoostDb: 0, trebleBoostDb: 1, vocalClarityDb: 6, stereoWidth: 0.85, compressorEnabled: true },
  'Night Listening': { bandGains: [-2, -1, 0, 1, 2, 2, 1.5, 0, -1.5, -2.5], bassBoostDb: 0, trebleBoostDb: 0, vocalClarityDb: 2.5, stereoWidth: 1, compressorEnabled: true, loudnessNormalization: true },
  'Headphone Enhancement': { bandGains: [3, 2.5, 1, -0.5, 0.5, 1.5, 2.5, 3.5, 4, 3], bassBoostDb: 2.5, trebleBoostDb: 2.5, vocalClarityDb: 2, stereoWidth: 1.35, compressorEnabled: false },
  'Custom User Preset': { bandGains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], bassBoostDb: 0, trebleBoostDb: 0, vocalClarityDb: 0, stereoWidth: 1, compressorEnabled: false },
};

export function dbToLinear(db: number): number {
  return Math.pow(10, db / 20);
}

export function applyPresetToConfig(current: AudioDspConfig, presetName: string): AudioDspConfig {
  const preset = BUILTIN_DSP_PRESETS[presetName];
  if (!preset) return current;
  return {
    ...current,
    presetName,
    bands: DEFAULT_EQUALIZER_BANDS.map((b, i) => ({
      ...b,
      gain: preset.bandGains[i] ?? 0,
    })),
    bassBoostDb: preset.bassBoostDb ?? 0,
    trebleBoostDb: preset.trebleBoostDb ?? 0,
    vocalClarityDb: preset.vocalClarityDb ?? 0,
    stereoWidth: preset.stereoWidth ?? 1,
    compressorEnabled: preset.compressorEnabled ?? false,
    loudnessNormalization: preset.loudnessNormalization ?? current.loudnessNormalization,
  };
}

export type AmbientSoundType = 'off' | 'rain' | 'brown' | 'pink' | 'binaural';

class AudioDspEngine {
  private ctx: AudioContext | null = null;
  private sources = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>();
  private connectedElement: HTMLMediaElement | null = null;

  private preampNode: GainNode | null = null;
  private bassNode: BiquadFilterNode | null = null;
  private vocalNode: BiquadFilterNode | null = null;
  private trebleNode: BiquadFilterNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private parametricNode: BiquadFilterNode | null = null;
  private pannerNode: StereoPannerNode | null = null;
  private compressorNode: DynamicsCompressorNode | null = null;
  private boosterNode: GainNode | null = null;
  private limiterNode: DynamicsCompressorNode | null = null;
  private analyserNode: AnalyserNode | null = null;

  // Mid/side stereo width nodes
  private splitter: ChannelSplitterNode | null = null;
  private merger: ChannelMergerNode | null = null;
  private gainLL: GainNode | null = null;
  private gainLR: GainNode | null = null;
  private gainRL: GainNode | null = null;
  private gainRR: GainNode | null = null;

  // Ambient focus synthesizer
  private ambientGain: GainNode | null = null;
  private ambientStops: Array<() => void> = [];
  private currentAmbient: AmbientSoundType = 'off';

  private config: AudioDspConfig = { ...DEFAULT_DSP_CONFIG };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.buildGraph(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private buildGraph(ctx: AudioContext): void {
    this.preampNode = ctx.createGain();
    this.bassNode = ctx.createBiquadFilter();
    this.bassNode.type = 'lowshelf';
    this.bassNode.frequency.value = 95;

    this.vocalNode = ctx.createBiquadFilter();
    this.vocalNode.type = 'peaking';
    this.vocalNode.frequency.value = 2800;
    this.vocalNode.Q.value = 1.1;

    this.trebleNode = ctx.createBiquadFilter();
    this.trebleNode.type = 'highshelf';
    this.trebleNode.frequency.value = 9500;

    this.eqNodes = DEFAULT_EQUALIZER_BANDS.map((band) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = band.frequency;
      f.Q.value = 1.4;
      f.gain.value = 0;
      return f;
    });

    this.parametricNode = ctx.createBiquadFilter();
    this.parametricNode.type = 'peaking';

    this.pannerNode = ctx.createStereoPanner();

    // Mid-side stereo width matrix
    this.splitter = ctx.createChannelSplitter(2);
    this.merger = ctx.createChannelMerger(2);
    this.gainLL = ctx.createGain();
    this.gainLR = ctx.createGain();
    this.gainRL = ctx.createGain();
    this.gainRR = ctx.createGain();

    this.compressorNode = ctx.createDynamicsCompressor();
    this.boosterNode = ctx.createGain();
    this.limiterNode = ctx.createDynamicsCompressor();
    this.limiterNode.threshold.value = -0.8;
    this.limiterNode.knee.value = 0;
    this.limiterNode.ratio.value = 20;
    this.limiterNode.attack.value = 0.002;
    this.limiterNode.release.value = 0.06;

    this.analyserNode = ctx.createAnalyser();
    this.analyserNode.fftSize = 2048;
    this.analyserNode.smoothingTimeConstant = 0.82;

    // Chain nodes
    let prev: AudioNode = this.preampNode;
    prev.connect(this.bassNode);
    prev = this.bassNode;
    prev.connect(this.vocalNode);
    prev = this.vocalNode;
    prev.connect(this.trebleNode);
    prev = this.trebleNode;
    for (const eq of this.eqNodes) {
      prev.connect(eq);
      prev = eq;
    }
    prev.connect(this.parametricNode);
    prev = this.parametricNode;
    prev.connect(this.pannerNode);
    prev = this.pannerNode;

    // Stereo matrix
    prev.connect(this.splitter);
    this.splitter.connect(this.gainLL, 0);
    this.splitter.connect(this.gainLR, 1);
    this.splitter.connect(this.gainRL, 0);
    this.splitter.connect(this.gainRR, 1);
    this.gainLL.connect(this.merger, 0, 0);
    this.gainLR.connect(this.merger, 0, 0);
    this.gainRL.connect(this.merger, 0, 1);
    this.gainRR.connect(this.merger, 0, 1);

    this.merger.connect(this.compressorNode);
    this.compressorNode.connect(this.boosterNode);
    this.boosterNode.connect(this.limiterNode);
    this.limiterNode.connect(this.analyserNode);
    this.analyserNode.connect(ctx.destination);

    this.applyConfig(this.config);
  }

  attachMediaElement(el: HTMLMediaElement): boolean {
    try {
      const ctx = this.ensureContext();
      if (!ctx || !this.preampNode) return false;

      if (this.connectedElement === el) return true;

      // Disconnect previously connected source if switching between <audio> and <video>
      if (this.connectedElement && this.sources.has(this.connectedElement)) {
        try {
          this.sources.get(this.connectedElement)!.disconnect();
        } catch {
          // Ignore disconnect errors
        }
      }

      let src = this.sources.get(el);
      if (!src) {
        src = ctx.createMediaElementSource(el);
        this.sources.set(el, src);
      }
      src.connect(this.preampNode);
      this.connectedElement = el;
      this.applyConfig(this.config);
      return true;
    } catch {
      return false;
    }
  }

  applyConfig(cfg: AudioDspConfig): void {
    this.config = cfg;
    if (!this.ctx || !this.preampNode) return;

    const bypass = !cfg.enabled;
    this.preampNode.gain.value = bypass ? 1 : dbToLinear(cfg.preampDb);
    if (this.bassNode) this.bassNode.gain.value = bypass ? 0 : cfg.bassBoostDb;
    if (this.vocalNode) this.vocalNode.gain.value = bypass ? 0 : cfg.vocalClarityDb;
    if (this.trebleNode) this.trebleNode.gain.value = bypass ? 0 : cfg.trebleBoostDb;

    this.eqNodes.forEach((node, idx) => {
      node.gain.value = bypass ? 0 : (cfg.bands[idx]?.gain ?? 0);
    });

    if (this.parametricNode) {
      this.parametricNode.frequency.value = Math.max(20, Math.min(18000, cfg.parametric.frequency));
      this.parametricNode.Q.value = Math.max(0.2, Math.min(12, cfg.parametric.q));
      this.parametricNode.gain.value = bypass || !cfg.parametric.enabled ? 0 : cfg.parametric.gainDb;
    }

    if (this.pannerNode) {
      this.pannerNode.pan.value = bypass ? 0 : Math.max(-1, Math.min(1, cfg.channelBalance));
    }

    // Stereo width matrix: L' = (1+w)/2 * L + (1-w)/2 * R
    const w = bypass ? 1 : Math.max(0, Math.min(2, cfg.stereoWidth));
    const same = (1 + w) / 2;
    const cross = (1 - w) / 2;
    if (this.gainLL && this.gainLR && this.gainRL && this.gainRR) {
      this.gainLL.gain.value = same;
      this.gainLR.gain.value = cross;
      this.gainRL.gain.value = cross;
      this.gainRR.gain.value = same;
    }

    if (this.compressorNode) {
      const activeComp = !bypass && (cfg.compressorEnabled || cfg.loudnessNormalization);
      this.compressorNode.threshold.value = cfg.loudnessNormalization ? -22 : -18;
      this.compressorNode.ratio.value = activeComp ? (cfg.loudnessNormalization ? 4.5 : 3.2) : 1;
      this.compressorNode.knee.value = 12;
      this.compressorNode.attack.value = 0.008;
      this.compressorNode.release.value = 0.22;
    }

    if (this.boosterNode) {
      const boost = bypass ? 0 : Math.max(0, Math.min(9, cfg.volumeBoosterDb));
      const normGain = !bypass && cfg.loudnessNormalization ? 2.5 : 0;
      this.boosterNode.gain.value = dbToLinear(boost + normGain);
    }

    if (this.limiterNode) {
      this.limiterNode.ratio.value = bypass || !cfg.limiterEnabled ? 1 : 20;
    }
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) return false;
    this.analyserNode.getByteFrequencyData(target);
    return true;
  }

  getTimeDomainData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyserNode) return false;
    this.analyserNode.getByteTimeDomainData(target);
    return true;
  }

  getAnalyserBinCount(): number {
    return this.analyserNode?.frequencyBinCount || 1024;
  }

  /**
   * Built-in procedural Web Audio ambient soundscapes for JTube Focus (zero network usage).
   */
  startAmbient(type: AmbientSoundType, volume = 0.35): void {
    this.stopAmbient();
    this.currentAmbient = type;
    if (type === 'off') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const master = ctx.createGain();
    master.gain.value = volume;
    master.connect(ctx.destination);
    this.ambientGain = master;

    if (type === 'binaural') {
      // Gentle 40Hz gamma / alpha harmonic drone
      const oscL = ctx.createOscillator();
      const oscR = ctx.createOscillator();
      const panL = ctx.createStereoPanner();
      const panR = ctx.createStereoPanner();
      oscL.type = 'sine';
      oscR.type = 'sine';
      oscL.frequency.value = 180;
      oscR.frequency.value = 190; // 10Hz alpha focus beat
      panL.pan.value = -0.8;
      panR.pan.value = 0.8;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.28;
      oscL.connect(panL).connect(subGain);
      oscR.connect(panR).connect(subGain);
      subGain.connect(master);
      oscL.start();
      oscR.start();
      this.ambientStops.push(() => {
        oscL.stop();
        oscR.stop();
        oscL.disconnect();
        oscR.disconnect();
      });
      return;
    }

    // Generate 3-second noise buffer (Brown, Pink, or Rain-filtered)
    const bufferSize = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(2, bufferSize, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'brown') {
          lastOut = (lastOut + 0.02 * white) / 1.02;
          data[i] = lastOut * 3.2;
        } else {
          b0 = 0.99765 * b0 + white * 0.099046;
          b1 = 0.963 * b1 + white * 0.2965164;
          b2 = 0.57 * b2 + white * 1.0526913;
          data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.16;
        }
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = type === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = type === 'rain' ? 1100 : type === 'brown' ? 380 : 1800;
    filter.Q.value = type === 'rain' ? 0.55 : 0.7;

    noise.connect(filter).connect(master);
    noise.start();
    this.ambientStops.push(() => {
      noise.stop();
      noise.disconnect();
    });
  }

  setAmbientVolume(vol: number): void {
    if (this.ambientGain) {
      this.ambientGain.gain.value = Math.max(0, Math.min(1, vol));
    }
  }

  getAmbientType(): AmbientSoundType {
    return this.currentAmbient;
  }

  stopAmbient(): void {
    for (const stop of this.ambientStops) {
      try {
        stop();
      } catch {
        // Ignore
      }
    }
    this.ambientStops = [];
    if (this.ambientGain) {
      try {
        this.ambientGain.disconnect();
      } catch {
        // Ignore
      }
      this.ambientGain = null;
    }
    this.currentAmbient = 'off';
  }
}

export const audioEngine = new AudioDspEngine();
