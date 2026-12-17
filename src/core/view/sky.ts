import { DEG, type SimParams } from '../physics/constants';
import { toSrgb } from '../physics/color';
import { radiance } from '../physics/radiance';
import { auroraAzimuth, type Summary } from '../physics/summary';
import type { FieldOfView } from '../state';

export const HORIZON_AZIMUTH_DEG = 60;
export const HORIZON_ELEVATION_DEG = 30;
const ALLSKY_MIN_PEAK_DEG = 25;
const NIGHT = '#070a14';
const GROUND = '#171a20';

export const NO_CANVAS_MESSAGE =
  'このブラウザでは空を描画できません（Canvas 2Dが使えません）。断面図とグラフは利用できます。';

type Context = CanvasRenderingContext2D;

export function resolveFov(fov: FieldOfView, s: Summary): 'allsky' | 'horizon' {
  if (fov !== 'auto') return fov;
  return s.visible && s.peakElevationDeg >= ALLSKY_MIN_PEAK_DEG ? 'allsky' : 'horizon';
}

/** Computes a small image, mirroring the left half because the view is symmetric. */
function paintGrid(
  ctx: Context,
  p: SimParams,
  exposure: number,
  direction: (u: number, v: number) => { azimuthDeg: number; elevationDeg: number } | null,
): void {
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const half = Math.ceil(width / 2);
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < half; col++) {
      const ray = direction((col + 0.5) / width, (row + 0.5) / height);
      const rgb = ray ? toSrgb(radiance(ray, p).observed, exposure) : [0, 0, 0];
      for (const c of [col, width - 1 - col]) {
        const i = (row * width + c) * 4;
        image.data[i] = rgb[0];
        image.data[i + 1] = rgb[1];
        image.data[i + 2] = rgb[2];
        image.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Creates an offscreen context, or null when Canvas 2D is unavailable. */
export function createGrid(width: number, height: number): Context | null {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d');
}

/** Panorama toward the aurora. Leaves a strip of ground at the bottom. */
export function drawHorizon(
  ctx: Context,
  grid: Context,
  p: SimParams,
  exposure: number,
  groundPx: number,
): void {
  const { width, height } = ctx.canvas;
  const skyPx = height - groundPx;
  const center = auroraAzimuth(p);
  paintGrid(grid, p, exposure, (u, v) => ({
    azimuthDeg: center + (2 * u - 1) * HORIZON_AZIMUTH_DEG,
    elevationDeg: (1 - v) * HORIZON_ELEVATION_DEG,
  }));
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(grid.canvas, 0, 0, width, skyPx);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, skyPx, width, groundPx);
}

function drawHorizonLabels(ctx: Context, p: SimParams, groundPx: number): void {
  const { width, height } = ctx.canvas;
  const skyPx = height - groundPx;
  ctx.strokeStyle = 'rgba(232, 234, 240, 0.18)';
  ctx.fillStyle = 'rgba(232, 234, 240, 0.85)';
  ctx.textAlign = 'left';
  for (const elevation of [5, 10, 20]) {
    const y = skyPx * (1 - elevation / HORIZON_ELEVATION_DEG);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
    ctx.fillText(`仰角${elevation}°`, 8, y - 5);
  }
  const north = auroraAzimuth(p) === 0;
  const labels = north ? ['北西', '北', '北東'] : ['南東', '南', '南西'];
  ctx.textAlign = 'center';
  labels.forEach((label, i) => {
    const offset = (i - 1) * 45;
    ctx.fillText(label, width * (0.5 + offset / (2 * HORIZON_AZIMUTH_DEG)), height - groundPx / 2 + 6);
  });
}

/** Full sky as seen lying on the ground: zenith at the center, north up, east left. */
function drawAllSky(ctx: Context, grid: Context, p: SimParams, exposure: number, textScale: number): void {
  const { width, height } = ctx.canvas;
  const radius = height / 2 - 26 * textScale;
  const cx = width / 2;
  const cy = height / 2;
  paintGrid(grid, p, exposure, (u, v) => {
    const x = 2 * u - 1;
    const y = 1 - 2 * v;
    const r = Math.hypot(x, y);
    return r > 1.03 ? null : { azimuthDeg: Math.atan2(x, y) / DEG, elevationDeg: Math.max(0, 90 * (1 - r)) };
  });
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = GROUND;
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, 2 * Math.PI);
  ctx.clip();
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = 'lighter';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(grid.canvas, cx - radius, cy - radius, 2 * radius, 2 * radius);
  ctx.restore();

  ctx.strokeStyle = 'rgba(232, 234, 240, 0.25)';
  ctx.fillStyle = 'rgba(232, 234, 240, 0.85)';
  for (const elevation of [0, 30, 60]) {
    ctx.beginPath();
    ctx.arc(cx, cy, radius * (1 - elevation / 90), 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.textAlign = 'left';
  for (const elevation of [30, 60]) ctx.fillText(`${elevation}°`, cx + 5, cy + radius * (1 - elevation / 90) - 5);
  ctx.textAlign = 'center';
  ctx.fillText('北', cx, 18 * textScale);
  ctx.fillText('南', cx, height - 7 * textScale);
  ctx.fillText('東', cx - radius - 16 * textScale, cy + 6);
  ctx.fillText('西', cx + radius + 16 * textScale, cy + 6);
  ctx.textAlign = 'left';
  ctx.fillText('全天（中心が真上）', 12, 24 * textScale);
}

export function createSkyView(root: HTMLElement, size = { width: 960, height: 440 }) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  canvas.setAttribute('role', 'img');
  const ctx = canvas.getContext('2d');
  const horizonGrid = createGrid(160, 90);
  const allSkyGrid = createGrid(120, 120);
  if (!ctx || !horizonGrid || !allSkyGrid) {
    root.textContent = NO_CANVAS_MESSAGE;
    return () => {};
  }
  root.append(canvas);
  return (p: SimParams, s: Summary, exposure: number, fov: FieldOfView, description: string) => {
    // Enlarge the labels when the canvas is shown much smaller than its pixel size.
    const textScale = Math.min(1.7, Math.max(1, (0.75 * canvas.width) / (canvas.clientWidth || canvas.width)));
    ctx.font = `${16 * textScale}px system-ui, sans-serif`;
    if (resolveFov(fov, s) === 'allsky') {
      drawAllSky(ctx, allSkyGrid, p, exposure, textScale);
    } else {
      const groundPx = 36 * textScale;
      drawHorizon(ctx, horizonGrid, p, exposure, groundPx);
      drawHorizonLabels(ctx, p, groundPx);
    }
    canvas.setAttribute('aria-label', description);
  };
}
