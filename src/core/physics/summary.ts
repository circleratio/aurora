import type { PerLine, SimParams } from './constants';
import { luminance } from './color';
import { minVisibleAltitude } from './geometry';
import { radiance, type Radiance } from './radiance';

export const VISIBLE_THRESHOLD = 2e-4;
export const TARGET_LUMINANCE = 0.8;

export interface Summary {
  visible: boolean;
  emitting: boolean;
  minAltitudeKm: number;
  peakElevationDeg: number;
  /** Peak luminance in the meridian plane. */
  peakLuminance: number;
  /** Same aurora seen from directly below without an atmosphere. */
  referenceLuminance: number;
  relativeBrightness: number;
  emitted: PerLine;
  observed: PerLine;
}

/** Azimuth of the aurora as seen from the observer. */
export function auroraAzimuth(p: SimParams): number {
  return p.auroraLat >= p.observerLat ? 0 : 180;
}

export function referenceLuminance(p: SimParams): number {
  const overhead = { ...p, observerLat: p.auroraLat, scattering: false };
  return luminance(radiance({ azimuthDeg: 0, elevationDeg: 90 }, overhead).observed);
}

/** Finds the brightest point in the meridian plane and describes the view. */
export function summarize(p: SimParams): Summary {
  const azimuthDeg = auroraAzimuth(p);
  let peakElevationDeg = 0;
  let peak: Radiance = radiance({ azimuthDeg, elevationDeg: 0 }, p);
  let peakLuminance = luminance(peak.observed);
  const scan = (from: number, to: number, step: number) => {
    const count = Math.round((to - from) / step);
    for (let i = 0; i <= count; i++) {
      const elevationDeg = Math.min(90, Math.max(0, from + i * step));
      const value = radiance({ azimuthDeg, elevationDeg }, p);
      const y = luminance(value.observed);
      if (y > peakLuminance) {
        peak = value;
        peakLuminance = y;
        peakElevationDeg = elevationDeg;
      }
    }
  };
  scan(0, 90, 0.5);
  scan(peakElevationDeg - 0.5, peakElevationDeg + 0.5, 0.05);

  const reference = referenceLuminance(p);
  const emitting = reference > 0;
  const relativeBrightness = emitting ? peakLuminance / reference : 0;
  return {
    visible: emitting && relativeBrightness >= VISIBLE_THRESHOLD,
    emitting,
    minAltitudeKm: minVisibleAltitude(p.auroraLat - p.observerLat, p.curvature),
    peakElevationDeg,
    peakLuminance,
    referenceLuminance: reference,
    relativeBrightness,
    emitted: peak.emitted,
    observed: peak.observed,
  };
}

/** Exposure that shows this view at the target brightness. */
export function autoExposure(s: Summary): number {
  const base = s.visible ? s.peakLuminance : s.referenceLuminance;
  return base > 0 ? TARGET_LUMINANCE / base : 0;
}

/** Exposure shared by every latitude for the same aurora. */
export function sharedExposure(s: Summary): number {
  return s.referenceLuminance > 0 ? TARGET_LUMINANCE / s.referenceLuminance : 0;
}
