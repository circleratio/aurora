import { describe, expect, it } from 'vitest';
import { LINES } from '../../../src/core/physics/constants';
import { airMass, transmittance } from '../../../src/core/physics/atmosphere';
import { luminance, toSrgb } from '../../../src/core/physics/color';
import { emissionAt } from '../../../src/core/physics/emission';
import { curtainSegments, elevationOfAltitude, minVisibleAltitude } from '../../../src/core/physics/geometry';
import { radiance } from '../../../src/core/physics/radiance';
import { summarize } from '../../../src/core/physics/summary';
import { DEFAULT_PARAMS } from '../../../src/core/state';

describe('geometry', () => {
  it.each([[0, 0], [7, 47.8], [17, 291], [22, 500.3]])('min altitude at %d deg', (delta, km) => {
    expect(Math.abs(minVisibleAltitude(delta, true) - km)).toBeLessThan(0.5);
    expect(minVisibleAltitude(delta, false)).toBe(0);
  });

  it('places the green layer at about 4.5 degrees from 7 degrees away', () => {
    expect(elevationOfAltitude(7, 110, true)).toBeCloseTo(4.47, 1);
  });

  it('agrees on where the horizon cuts the aurora', () => {
    expect(elevationOfAltitude(17, minVisibleAltitude(17, true), true)).toBeCloseTo(0, 6);
  });

  it('returns no segment for rays that miss the curtain', () => {
    const p = { ...DEFAULT_PARAMS, observerLat: 50 };
    expect(curtainSegments({ azimuthDeg: 180, elevationDeg: 5 }, p)).toEqual([]);
    expect(curtainSegments({ azimuthDeg: 0, elevationDeg: 60 }, p)).toEqual([]);
    expect(curtainSegments({ azimuthDeg: 0, elevationDeg: -1 }, p)).toEqual([]);
    expect(curtainSegments({ azimuthDeg: 0, elevationDeg: 0 }, { ...p, curvature: false })).toEqual([]);
  });

  it('is symmetric when the aurora is on the equatorward side', () => {
    const north = radiance({ azimuthDeg: 0, elevationDeg: 20 }, { ...DEFAULT_PARAMS, observerLat: 57, auroraLat: 60 });
    const south = radiance({ azimuthDeg: 180, elevationDeg: 20 }, { ...DEFAULT_PARAMS, observerLat: 63, auroraLat: 60 });
    expect(luminance(north.observed)).toBeGreaterThan(0);
    expect(luminance(south.observed) / luminance(north.observed)).toBeCloseTo(1, 6);
  });
});

describe('emission', () => {
  it('peaks at 1 and vanishes outside the range', () => {
    for (const line of LINES) {
      expect(emissionAt(line.id, line.peakKm)).toBeCloseTo(1, 12);
      expect(emissionAt(line.id, 79.9)).toBe(0);
      expect(emissionAt(line.id, 500.1)).toBe(0);
    }
  });
});

describe('atmosphere', () => {
  it('has an air mass of 1 overhead and about 38 at the horizon', () => {
    expect(airMass(90)).toBeCloseTo(1, 2);
    expect(airMass(0)).toBeCloseTo(37.92, 1);
  });

  it('passes red best and blue worst', () => {
    for (const elevation of [0, 5, 30, 90]) {
      const [red, green, blue] = LINES.map((l) => transmittance(l.wavelengthNm, elevation, DEFAULT_PARAMS));
      expect(red).toBeGreaterThan(green);
      expect(green).toBeGreaterThan(blue);
    }
  });

  it('matches the documented horizon values', () => {
    expect(transmittance(630, 0, DEFAULT_PARAMS)).toBeCloseTo(0.12, 2);
    expect(transmittance(557.7, 0, DEFAULT_PARAMS)).toBeCloseTo(0.031, 2);
  });

  it('dims further with aerosol and is transparent when switched off', () => {
    const hazy = { ...DEFAULT_PARAMS, aerosol: 0.1 };
    expect(transmittance(630, 5, hazy)).toBeLessThan(transmittance(630, 5, DEFAULT_PARAMS));
    expect(transmittance(427.8, 0, { ...hazy, scattering: false })).toBe(1);
  });
});

describe('radiance', () => {
  it.each([[67, true], [60, true], [50, true], [50, false], [35, false]])(
    'converges at the default step count (observer %d, curvature %s)',
    (observerLat, curvature) => {
      const p = { ...DEFAULT_PARAMS, observerLat, curvature };
      const elevationDeg = summarize(p).peakElevationDeg;
      for (const azimuthDeg of [0, 30]) {
        const ray = { azimuthDeg, elevationDeg };
        const fine = luminance(radiance(ray, p, 1000).observed);
        const coarse = luminance(radiance(ray, p).observed);
        expect(Math.abs(coarse - fine)).toBeLessThanOrEqual(0.02 * fine);
      }
    },
  );
});

describe('color', () => {
  it('keeps the dominant channel for single lines', () => {
    const red = toSrgb({ red: 1, green: 0, blue: 0 }, 1);
    const green = toSrgb({ red: 0, green: 1, blue: 0 }, 1);
    const blue = toSrgb({ red: 0, green: 0, blue: 1 }, 1);
    expect(Math.max(...red)).toBe(red[0]);
    expect(Math.max(...green)).toBe(green[1]);
    expect(Math.max(...blue)).toBe(blue[2]);
  });

  it('stays within 0-255 at any exposure', () => {
    for (const exposure of [0, 1e-6, 1, 1e6]) {
      for (const c of toSrgb({ red: 2, green: 1, blue: 0.5 }, exposure)) {
        expect(c).toBeGreaterThanOrEqual(0);
        expect(c).toBeLessThanOrEqual(255);
      }
    }
  });
});
