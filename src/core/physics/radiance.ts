import {
  CURTAIN_SIGMA_DEG,
  DEG,
  EARTH_RADIUS_KM as R,
  EMISSION_BOTTOM_KM,
  EMISSION_TOP_KM,
  LINES,
  type PerLine,
  type SimParams,
} from './constants';
import { transmittance } from './atmosphere';
import { emissionAt } from './emission';
import { curtainSegments, rayCoefficients, type Ray } from './geometry';

export const DEFAULT_STEPS = 24;

// Altitude profiles sampled once and read back by linear interpolation.
const TABLE_STEP_KM = 0.5;
const TABLE_SIZE = (EMISSION_TOP_KM - EMISSION_BOTTOM_KM) / TABLE_STEP_KM + 1;
const tables = LINES.map((line) =>
  Float64Array.from({ length: TABLE_SIZE }, (_, i) =>
    emissionAt(line.id, EMISSION_BOTTOM_KM + i * TABLE_STEP_KM),
  ),
);

export interface Radiance {
  /** Light emitted toward the observer from the part above the horizon. */
  emitted: PerLine;
  /** Light remaining after the atmosphere. */
  observed: PerLine;
}

/** Integrates the emission along a ray. */
export function radiance(ray: Ray, p: SimParams, steps = DEFAULT_STEPS): Radiance {
  let red = 0;
  let green = 0;
  let blue = 0;
  const segments = curtainSegments(ray, p);
  if (segments.length > 0) {
    // Same geometry as rayTracer, inlined because this loop dominates the drawing time.
    const { sinE, poleward, axisStart, axisSlope } = rayCoefficients(ray, p);
    const sigma = CURTAIN_SIGMA_DEG * DEG;
    const sinAurora = Math.sin(p.auroraLat * DEG);
    const cosAurora = Math.cos(p.auroraLat * DEG);
    const halfTan = sinAurora / cosAurora / 2;
    const offset = (p.observerLat - p.auroraLat) * DEG;
    for (const { start, end } of segments) {
      const ds = (end - start) / steps;
      for (let i = 0; i < steps; i++) {
        const s = start + (i + 0.5) * ds;
        let altitudeKm: number;
        let u: number;
        if (p.curvature) {
          const r = Math.sqrt(R * R + 2 * R * s * sinE + s * s);
          altitudeKm = r - R;
          // Second-order inverse sine around the aurora latitude; valid for this thin curtain.
          const x = ((axisStart + axisSlope * s) / r - sinAurora) / cosAurora;
          u = (x + halfTan * x * x) / sigma;
        } else {
          altitudeKm = s * sinE;
          u = (offset + (s * poleward) / R) / sigma;
        }
        const x = (altitudeKm - EMISSION_BOTTOM_KM) / TABLE_STEP_KM;
        const k = Math.min(TABLE_SIZE - 2, Math.max(0, Math.floor(x)));
        const f = x - k;
        const weight = Math.exp(-0.5 * u * u) * ds;
        red += weight * (tables[0][k] * (1 - f) + tables[0][k + 1] * f);
        green += weight * (tables[1][k] * (1 - f) + tables[1][k + 1] * f);
        blue += weight * (tables[2][k] * (1 - f) + tables[2][k + 1] * f);
      }
    }
  }
  const emitted: PerLine = {
    red: red * p.intensity.red,
    green: green * p.intensity.green,
    blue: blue * p.intensity.blue,
  };
  if (segments.length === 0) return { emitted, observed: { ...emitted } };
  return {
    emitted,
    observed: {
      red: emitted.red * transmittance(LINES[0].wavelengthNm, ray.elevationDeg, p),
      green: emitted.green * transmittance(LINES[1].wavelengthNm, ray.elevationDeg, p),
      blue: emitted.blue * transmittance(LINES[2].wavelengthNm, ray.elevationDeg, p),
    },
  };
}
