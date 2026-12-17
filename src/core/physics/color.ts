import { LINES, type PerLine } from './constants';

type Triple = [number, number, number];

function lobe(x: number, mean: number, left: number, right: number): number {
  const t = (x - mean) / (x < mean ? left : right);
  return Math.exp(-0.5 * t * t);
}

/** CIE 1931 color matching functions (multi-lobe fit by Wyman et al. 2013). */
export function colorMatching(nm: number): Triple {
  return [
    1.056 * lobe(nm, 599.8, 37.9, 31.0) +
      0.362 * lobe(nm, 442.0, 16.0, 26.7) -
      0.065 * lobe(nm, 501.1, 20.4, 26.2),
    0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
    1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
  ];
}

const [RED, GREEN, BLUE] = LINES.map((l) => colorMatching(l.wavelengthNm));

export function luminance(v: PerLine): number {
  return v.red * RED[1] + v.green * GREEN[1] + v.blue * BLUE[1];
}

function encode(c: number): number {
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
  return Math.round(255 * s);
}

/** Converts line intensities to an sRGB color in the 0-255 range. */
export function toSrgb(v: PerLine, exposure: number): Triple {
  const x = exposure * (v.red * RED[0] + v.green * GREEN[0] + v.blue * BLUE[0]);
  const y = exposure * luminance(v);
  const z = exposure * (v.red * RED[2] + v.green * GREEN[2] + v.blue * BLUE[2]);
  // Spectral colors fall outside sRGB, so negative components are clipped.
  const r = Math.max(0, 3.2406 * x - 1.5372 * y - 0.4986 * z);
  const g = Math.max(0, -0.9689 * x + 1.8758 * y + 0.0415 * z);
  const b = Math.max(0, 0.0557 * x - 0.204 * y + 1.057 * z);
  // Scale down overexposed colors together to keep the hue.
  const scale = 1 / Math.max(1, r, g, b);
  return [encode(r * scale), encode(g * scale), encode(b * scale)];
}

export function cssColor(v: PerLine, exposure: number): string {
  return `rgb(${toSrgb(v, exposure).join(', ')})`;
}
