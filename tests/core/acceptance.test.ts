import { describe, expect, it } from 'vitest';
import { toSrgb } from '../../src/core/physics/color';
import { autoExposure, summarize } from '../../src/core/physics/summary';
import { DEFAULT_PARAMS, RANGES, type SimParams } from '../../src/core/state';

function peakColor(change: Partial<SimParams>) {
  const s = summarize({ ...DEFAULT_PARAMS, ...change });
  const [r, g, b] = toSrgb(s.observed, autoExposure(s));
  return { r, g, b, visible: s.visible };
}

describe('acceptance criteria (aurora at 67 degrees)', () => {
  it.each([67, 60])('observer at %d sees green as the main color', (observerLat) => {
    const c = peakColor({ observerLat });
    expect(c.visible).toBe(true);
    expect(c.g).toBeGreaterThan(c.r);
    expect(c.g).toBeGreaterThan(c.b);
  });

  it.each([true, false])('observer at 50 sees only red (scattering %s)', (scattering) => {
    const c = peakColor({ observerLat: 50, scattering });
    expect(c.visible).toBe(true);
    expect(c.r).toBeGreaterThan(200);
    expect(c.g).toBeLessThan(10);
  });

  it('observer at 50 sees green when the curvature is off', () => {
    const c = peakColor({ observerLat: 50, curvature: false });
    expect(c.g).toBeGreaterThan(c.r);
  });

  it.each([true, false])('observer at 45 sees nothing (scattering %s)', (scattering) => {
    expect(peakColor({ observerLat: 45, scattering }).visible).toBe(false);
  });

  it('low-latitude aurora over Japan looks red', () => {
    const c = peakColor({ observerLat: 35, auroraLat: 48, intensity: { red: 1.5, green: 1, blue: 0.3 } });
    expect(c.r).toBeGreaterThan(200);
    expect(c.g).toBeLessThan(40);
  });
});

describe('summary', () => {
  it('reports nothing visible without emission', () => {
    const s = summarize({ ...DEFAULT_PARAMS, intensity: { red: 0, green: 0, blue: 0 } });
    expect(s.visible).toBe(false);
    expect(autoExposure(s)).toBe(0);
  });

  it('stays finite over the whole input range', () => {
    for (let observerLat = RANGES.observerLat.min; observerLat <= RANGES.observerLat.max; observerLat += 5) {
      for (let auroraLat = RANGES.auroraLat.min; auroraLat <= RANGES.auroraLat.max; auroraLat += 5) {
        for (const curvature of [true, false]) {
          const s = summarize({ ...DEFAULT_PARAMS, observerLat, auroraLat, curvature });
          expect(Number.isFinite(s.peakLuminance)).toBe(true);
          expect(Number.isFinite(autoExposure(s))).toBe(true);
        }
      }
    }
  });
});
