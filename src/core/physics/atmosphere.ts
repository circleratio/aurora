import { DEG, type SimParams } from './constants';

/** Relative optical air mass (Kasten & Young 1989). */
export function airMass(elevationDeg: number): number {
  const e = Math.max(0, elevationDeg);
  return 1 / (Math.sin(e * DEG) + 0.50572 * (e + 6.07995) ** -1.6364);
}

/** Vertical Rayleigh optical depth at sea level (Hansen & Travis 1974). */
export function rayleighDepth(wavelengthNm: number): number {
  const w2 = (wavelengthNm / 1000) ** -2;
  return 0.008569 * w2 * w2 * (1 + 0.0113 * w2 + 0.00013 * w2 * w2);
}

/** Vertical aerosol optical depth (Angstrom law with exponent 1.3). */
export function aerosolDepth(wavelengthNm: number, beta: number): number {
  return beta * (wavelengthNm / 1000) ** -1.3;
}

/** Fraction of light that reaches the observer along the given elevation. */
export function transmittance(
  wavelengthNm: number,
  elevationDeg: number,
  p: Pick<SimParams, 'scattering' | 'aerosol'>,
): number {
  if (!p.scattering) return 1;
  const depth = rayleighDepth(wavelengthNm) + aerosolDepth(wavelengthNm, p.aerosol);
  return Math.exp(-airMass(elevationDeg) * depth);
}
