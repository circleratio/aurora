import {
  CURTAIN_HALF_WIDTH_DEG,
  DEG,
  EARTH_RADIUS_KM as R,
  EMISSION_BOTTOM_KM,
  EMISSION_TOP_KM,
  type SimParams,
} from './constants';

/** Azimuth is measured from the poleward direction. */
export interface Ray {
  azimuthDeg: number;
  elevationDeg: number;
}

/** Distance range along a ray, in km. */
export interface Segment {
  start: number;
  end: number;
}

export interface RayPoint {
  altitudeKm: number;
  latDeg: number;
}

type GeometryParams = Pick<SimParams, 'observerLat' | 'auroraLat' | 'curvature'>;

/** Lowest altitude above the horizon at a given latitude difference. */
export function minVisibleAltitude(deltaLatDeg: number, curvature: boolean): number {
  return curvature ? R * (1 / Math.cos(deltaLatDeg * DEG) - 1) : 0;
}

/** Elevation angle of a point at the given latitude difference and altitude. */
export function elevationOfAltitude(
  deltaLatDeg: number,
  altitudeKm: number,
  curvature: boolean,
): number {
  const d = Math.abs(deltaLatDeg) * DEG;
  const angle = curvature
    ? Math.atan2(Math.cos(d) - R / (R + altitudeKm), Math.sin(d))
    : Math.atan2(altitudeKm, R * d);
  return angle / DEG;
}

/** Distance along the ray at which it reaches the given altitude. */
export function distanceAtAltitude(sinE: number, altitudeKm: number, curvature: boolean): number {
  if (!curvature) return sinE > 0 ? altitudeKm / sinE : Infinity;
  const b = R * sinE;
  return -b + Math.sqrt(b * b + 2 * R * altitudeKm + altitudeKm * altitudeKm);
}

/** Direction cosines of a ray and its position along the polar axis (axisStart + axisSlope * s). */
export function rayCoefficients(ray: Ray, p: GeometryParams) {
  const sinE = Math.sin(ray.elevationDeg * DEG);
  const poleward = Math.cos(ray.elevationDeg * DEG) * Math.cos(ray.azimuthDeg * DEG);
  const sinLat = Math.sin(p.observerLat * DEG);
  return {
    sinE,
    poleward,
    axisStart: R * sinLat,
    axisSlope: sinE * sinLat + poleward * Math.cos(p.observerLat * DEG),
  };
}

/** Returns a function that maps a distance along the ray to altitude and latitude. */
export function rayTracer(ray: Ray, p: GeometryParams): (s: number) => RayPoint {
  const { sinE, poleward, axisStart: a, axisSlope: b } = rayCoefficients(ray, p);
  if (!p.curvature) {
    return (s) => ({
      altitudeKm: s * sinE,
      latDeg: p.observerLat + (s * poleward) / R / DEG,
    });
  }
  return (s) => {
    const r = Math.sqrt(R * R + 2 * R * s * sinE + s * s);
    return { altitudeKm: r - R, latDeg: Math.asin((a + b * s) / r) / DEG };
  };
}

/** Distances at which the ray crosses a circle of latitude (may include mirrored roots). */
function latitudeCrossings(ray: Ray, p: GeometryParams, latDeg: number): number[] {
  const { sinE, poleward, axisStart: a, axisSlope: b } = rayCoefficients(ray, p);
  if (!p.curvature) {
    if (Math.abs(poleward) < 1e-9) return [];
    return [((latDeg - p.observerLat) * DEG * R) / poleward];
  }
  const k2 = Math.sin(latDeg * DEG) ** 2;
  const qa = b * b - k2;
  const qb = 2 * a * b - 2 * R * sinE * k2;
  const qc = a * a - R * R * k2;
  if (Math.abs(qa) < 1e-12) return Math.abs(qb) < 1e-12 ? [] : [-qc / qb];
  const disc = qb * qb - 4 * qa * qc;
  if (disc < 0) return [];
  const root = Math.sqrt(disc);
  return [(-qb + root) / (2 * qa), (-qb - root) / (2 * qa)];
}

/** Parts of the ray that lie inside the aurora curtain. */
export function curtainSegments(ray: Ray, p: GeometryParams): Segment[] {
  const { elevationDeg } = ray;
  if (elevationDeg < 0 || (!p.curvature && elevationDeg === 0)) return [];
  const sinE = Math.sin(elevationDeg * DEG);
  const near = distanceAtAltitude(sinE, EMISSION_BOTTOM_KM, p.curvature);
  const far = distanceAtAltitude(sinE, EMISSION_TOP_KM, p.curvature);
  const cuts = [near, far];
  for (const edge of [-CURTAIN_HALF_WIDTH_DEG, CURTAIN_HALF_WIDTH_DEG]) {
    for (const s of latitudeCrossings(ray, p, p.auroraLat + edge)) {
      if (s > near && s < far) cuts.push(s);
    }
  }
  cuts.sort((x, y) => x - y);

  const trace = rayTracer(ray, p);
  const segments: Segment[] = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const start = cuts[i];
    const end = cuts[i + 1];
    if (end - start < 1e-9) continue;
    const { latDeg } = trace((start + end) / 2);
    if (Math.abs(latDeg - p.auroraLat) <= CURTAIN_HALF_WIDTH_DEG) segments.push({ start, end });
  }
  return segments;
}
