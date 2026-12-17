export type LineId = 'red' | 'green' | 'blue';
export type PerLine = Record<LineId, number>;

export interface EmissionLine {
  id: LineId;
  label: string;
  wavelengthNm: number;
  peakKm: number;
  scaleKm: number;
}

/** Inputs of the physical model. Latitudes are magnetic, in degrees. */
export interface SimParams {
  observerLat: number;
  auroraLat: number;
  intensity: PerLine;
  curvature: boolean;
  scattering: boolean;
  /** Angstrom turbidity coefficient (beta). */
  aerosol: number;
}

export const EARTH_RADIUS_KM = 6371;
export const DEG = Math.PI / 180;

export const EMISSION_BOTTOM_KM = 80;
export const EMISSION_TOP_KM = 500;

/** Gaussian north-south spread of the curtain, truncated at the half width. */
export const CURTAIN_SIGMA_DEG = 0.1;
export const CURTAIN_HALF_WIDTH_DEG = 0.3;

export const LINES: readonly EmissionLine[] = [
  { id: 'red', label: '赤', wavelengthNm: 630.0, peakKm: 250, scaleKm: 50 },
  { id: 'green', label: '緑', wavelengthNm: 557.7, peakKm: 115, scaleKm: 15 },
  { id: 'blue', label: '青紫', wavelengthNm: 427.8, peakKm: 105, scaleKm: 12 },
];
