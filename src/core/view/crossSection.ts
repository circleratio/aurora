import { cssColor, luminance } from '../physics/color';
import {
  DEG,
  EARTH_RADIUS_KM as R,
  EMISSION_BOTTOM_KM,
  EMISSION_TOP_KM,
  LINES,
  type PerLine,
  type SimParams,
} from '../physics/constants';
import { emissionAt } from '../physics/emission';
import { distanceAtAltitude, rayTracer } from '../physics/geometry';
import { auroraAzimuth, type Summary } from '../physics/summary';

const WIDTH = 1000;
const HEIGHT = 350;
const SCALE = 0.13;
const EXAGGERATION = 3;
const CENTER_LAT = 53;
const MIN_LAT = 28;
const MAX_LAT = 78;
const TOP_MARGIN = 20;
const GROUND_DEPTH_KM = 400;
const CURTAIN_DRAW_HALF_WIDTH_DEG = 0.6;
const BAND_KM = 10;

type Point = [number, number];

/** Maps latitude and altitude to the drawing, stretching altitudes only. */
function project(latDeg: number, altitudeKm: number, curvature: boolean): Point {
  const phi = (latDeg - CENTER_LAT) * DEG;
  const r = R + altitudeKm * (altitudeKm > 0 ? EXAGGERATION : 1);
  const x = curvature ? r * Math.sin(phi) : R * phi;
  const y = curvature ? r * Math.cos(phi) : r;
  const top = R + EMISSION_TOP_KM * EXAGGERATION;
  return [WIDTH / 2 + x * SCALE, TOP_MARGIN + (top - y) * SCALE];
}

function path(points: Point[], close = false): string {
  return 'M' + points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + (close ? 'Z' : '');
}

function arc(altitudeKm: number, from: number, to: number, curvature: boolean): Point[] {
  return Array.from({ length: 51 }, (_, i) => project(from + ((to - from) * i) / 50, altitudeKm, curvature));
}

/** Line of sight from the observer, clipped to the drawing. */
function sightLine(p: SimParams, elevationDeg: number): Point[] {
  if (!p.curvature && elevationDeg <= 0) {
    return arc(0, p.observerLat, auroraAzimuth(p) === 0 ? MAX_LAT : MIN_LAT, false);
  }
  const trace = rayTracer({ azimuthDeg: auroraAzimuth(p), elevationDeg }, p);
  const length = distanceAtAltitude(Math.sin(elevationDeg * DEG), EMISSION_TOP_KM, p.curvature);
  const points: Point[] = [];
  for (let i = 0; i <= 80; i++) {
    const { altitudeKm, latDeg } = trace((length * i) / 80);
    if (latDeg < MIN_LAT || latDeg > MAX_LAT) break;
    points.push(project(latDeg, Math.max(0, altitudeKm), p.curvature));
  }
  return points;
}

function curtain(p: SimParams, cutKm: number): string {
  const left = p.auroraLat - CURTAIN_DRAW_HALF_WIDTH_DEG;
  const right = p.auroraLat + CURTAIN_DRAW_HALF_WIDTH_DEG;
  const strongest = Math.max(p.intensity.red, p.intensity.green, p.intensity.blue);
  if (strongest === 0) return '';
  const quad = (from: number, to: number) =>
    path([
      project(left, from, p.curvature),
      project(right, from, p.curvature),
      project(right, to, p.curvature),
      project(left, to, p.curvature),
    ], true);
  const parts: string[] = [];
  for (let h = EMISSION_BOTTOM_KM; h < EMISSION_TOP_KM; h += BAND_KM) {
    const mid = h + BAND_KM / 2;
    const value = Object.fromEntries(
      LINES.map((l) => [l.id, emissionAt(l.id, mid) * p.intensity[l.id]]),
    ) as PerLine;
    const y = luminance(value);
    if (y === 0) continue;
    // Hue from the mixture, opacity from the altitude profile, so weak red stays visible.
    const opacity = Math.max(...LINES.map((l) => (p.intensity[l.id] > 0 ? emissionAt(l.id, mid) : 0)));
    const hidden = mid < cutKm;
    parts.push(
      `<path d="${quad(h, h + BAND_KM + 1)}" fill="${cssColor(value, 0.6 / y)}" opacity="${(opacity * (hidden ? 0.35 : 1)).toFixed(2)}"/>`,
    );
  }
  const hiddenTop = Math.min(EMISSION_TOP_KM, cutKm);
  if (hiddenTop > EMISSION_BOTTOM_KM) {
    parts.push(`<path d="${quad(EMISSION_BOTTOM_KM, hiddenTop)}" fill="url(#hatch)"/>`);
  }
  parts.push(`<path d="${quad(EMISSION_BOTTOM_KM, EMISSION_TOP_KM)}" fill="none" stroke="#a4abbd" stroke-opacity="0.5"/>`);
  return parts.join('');
}

/** Compact mode crops the empty sides and shortens the labels for narrow screens. */
export function createCrossSectionView(root: HTMLElement, compact = false) {
  const viewBox = compact ? `130 0 740 ${HEIGHT + 20}` : `0 0 ${WIDTH} ${HEIGHT}`;
  const groundDepth = compact ? 560 : GROUND_DEPTH_KM;
  return (p: SimParams, s: Summary) => {
    const c = p.curvature;
    const cut = s.minAltitudeKm;
    const ground = [...arc(0, MIN_LAT, MAX_LAT, c), ...arc(-groundDepth, MAX_LAT, MIN_LAT, c)];
    const horizon = sightLine(p, 0);
    const horizonEndLat = c
      ? p.observerLat + (auroraAzimuth(p) === 0 ? 1 : -1) * (Math.acos(R / (R + EMISSION_TOP_KM)) / DEG)
      : p.observerLat;
    const shadowEnd = Math.min(MAX_LAT, Math.max(MIN_LAT, horizonEndLat));
    const shadow = c ? path([...horizon, ...arc(0, shadowEnd, p.observerLat, c)], true) : '';

    const ticks = [30, 40, 50, 60, 70]
      .map((lat) => {
        const [x0, y0] = project(lat, 0, c);
        const [x1, y1] = project(lat, -50, c);
        const [tx, ty] = project(lat, -130, c);
        return `<path d="M${x0} ${y0}L${x1} ${y1}" stroke="#a4abbd"/><text class="muted" x="${tx}" y="${ty + 5}" text-anchor="middle">${lat}°</text>`;
      })
      .join('');

    const labels = [
      { h: 300, text: compact ? '赤' : '赤（200〜400 km）' },
      { h: 125, text: compact ? '緑・青紫' : '緑・青紫（90〜150 km）' },
    ]
      .map(({ h, text }) => {
        // Labels on the right would be cut off at high latitudes in compact mode.
        const left = compact && p.auroraLat > 60;
        const [x, y] = project(p.auroraLat + (left ? -1.4 : 1.2), h, c);
        return `<text x="${x}" y="${y + 5}" text-anchor="${left ? 'end' : 'start'}">${text}</text>`;
      })
      .join('');

    const [ox, oy] = project(p.observerLat, 0, c);
    const [lx, ly] = project(p.observerLat, compact ? -400 : -280, c);
    const peak = s.visible
      ? `<path d="${path(sightLine(p, s.peakElevationDeg))}" fill="none" stroke="#e8eaf0" stroke-width="1.5"/>`
      : '';
    const cutText = !c
      ? '地球の丸みがオフのため、地平線に隠れる部分はありません'
      : cut >= EMISSION_TOP_KM
        ? `地平線の上に出るのは高度約${Math.round(cut)} kmより上だけで、発光層はすべて隠れています`
        : `オーロラの位置では、高度約${Math.round(cut)} kmより上が見えます`;

    root.innerHTML = `
      <svg viewBox="${viewBox}" role="img" aria-label="地球の断面図。${cutText}">
        <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V6" stroke="#e8eaf0" stroke-opacity="0.6" stroke-width="1.2"/></pattern></defs>
        <path d="${path(ground, true)}" fill="#232a3a"/>
        ${shadow ? `<path d="${shadow}" fill="#8fb8ff" fill-opacity="0.1"/>` : ''}
        <path d="${path(arc(0, MIN_LAT, MAX_LAT, c))}" fill="none" stroke="#a4abbd"/>
        ${curtain(p, cut)}
        <path d="${path(horizon)}" fill="none" stroke="#8fb8ff" stroke-width="1.5" stroke-dasharray="6 4"/>
        ${peak}${ticks}${labels}
        <circle cx="${ox}" cy="${oy}" r="5" fill="#e8eaf0" stroke="#131722" stroke-width="2"/>
        <text x="${lx}" y="${ly + 5}" text-anchor="middle">観測者 ${p.observerLat}°</text>
      </svg>
      <p class="note">${cutText}。破線は地平線の方向、実線は最も明るい部分への視線、斜線は隠れた部分です。</p>`;
  };
}
