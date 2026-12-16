import { describe, expect, it } from 'vitest';
import { applyPresetToConfig, BUILTIN_DSP_PRESETS, dbToLinear } from '../services/audioEngine';
import { DEFAULT_DSP_CONFIG } from '../services/db';

describe('audioEngine presets and math', () => {
  it('converts decibels to linear gain accurately', () => {
    expect(dbToLinear(0)).toBe(1);
    expect(dbToLinear(20)).toBeCloseTo(10, 4);
    expect(dbToLinear(-6)).toBeCloseTo(0.5012, 3);
  });

  it('provides all 14 built-in presets with 10 EQ bands', () => {
    const names = Object.keys(BUILTIN_DSP_PRESETS);
    expect(names).toHaveLength(14);
    for (const name of names) {
      const cfg = applyPresetToConfig(DEFAULT_DSP_CONFIG, name);
      expect(cfg.presetName).toBe(name);
      expect(cfg.bands).toHaveLength(10);
    }
  });
});
