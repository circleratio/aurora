import { describe, expect, it } from 'vitest';
import { applyPreset, clampParams, clampState, DEFAULT_PARAMS, initialState, PRESETS } from '../../src/core/state';

describe('state', () => {
  it('clamps out-of-range values', () => {
    const p = clampParams({
      ...DEFAULT_PARAMS,
      observerLat: 10,
      auroraLat: 90,
      aerosol: -1,
      intensity: { red: 5, green: -1, blue: 0.5 },
    });
    expect(p).toMatchObject({ observerLat: 30, auroraLat: 75, aerosol: 0 });
    expect(p.intensity).toEqual({ red: 2, green: 0, blue: 0.5 });
  });

  it('replaces NaN with defaults', () => {
    const p = clampParams({ ...DEFAULT_PARAMS, observerLat: NaN, intensity: { red: NaN, green: 1, blue: 1 } });
    expect(p.observerLat).toBe(67);
    expect(p.intensity.red).toBe(0.07);
    expect(clampState({ ...initialState(), exposureEv: NaN }).exposureEv).toBe(0);
  });

  it('resets the other settings when a preset is applied', () => {
    const s = initialState();
    const changed = { ...s, fov: 'allsky' as const, exposureEv: 2, params: { ...s.params, curvature: false, aerosol: 0.2 } };
    const next = applyPreset(changed, PRESETS[2]);
    expect(next).toMatchObject({ fov: 'auto', exposureEv: 0 });
    expect(next.params).toMatchObject({ observerLat: 50, curvature: true, aerosol: 0 });
  });
});
