import type { LineId, PerLine, SimParams } from './physics/constants';

export type { SimParams } from './physics/constants';

export type FieldOfView = 'auto' | 'allsky' | 'horizon';

export interface ViewState {
  params: SimParams;
  exposureEv: number;
  fov: FieldOfView;
  /** Applies to the comparison panels only. */
  sharedExposure: boolean;
}

export const RANGES = {
  observerLat: { min: 30, max: 75, step: 0.5 },
  auroraLat: { min: 45, max: 75, step: 0.5 },
  intensity: { min: 0, max: 2, step: 0.01 },
  aerosol: { min: 0, max: 0.2, step: 0.01 },
  exposureEv: { min: -3, max: 3, step: 0.5 },
} as const;

export const DEFAULT_INTENSITY: PerLine = { red: 0.07, green: 1, blue: 0.3 };

export const DEFAULT_PARAMS: SimParams = {
  observerLat: 67,
  auroraLat: 67,
  intensity: DEFAULT_INTENSITY,
  curvature: true,
  scattering: true,
  aerosol: 0,
};

export interface Preset {
  label: string;
  note: string;
  observerLat: number;
  auroraLat: number;
  intensity: PerLine;
}

export const PRESETS: readonly Preset[] = [
  { label: '真下で見る', note: '観測者67度', observerLat: 67, auroraLat: 67, intensity: DEFAULT_INTENSITY },
  { label: '地平線近くに見る', note: '観測者60度', observerLat: 60, auroraLat: 67, intensity: DEFAULT_INTENSITY },
  { label: '赤い上部だけ見る', note: '観測者50度', observerLat: 50, auroraLat: 67, intensity: DEFAULT_INTENSITY },
  {
    label: '日本で見る低緯度オーロラ',
    note: '北海道付近・大規模な磁気嵐',
    observerLat: 35,
    auroraLat: 48,
    intensity: { red: 1.5, green: 1, blue: 0.3 },
  },
];

function clamp(value: number, range: { min: number; max: number }, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, value));
}

export function clampParams(p: SimParams): SimParams {
  const line = (id: LineId) => clamp(p.intensity[id], RANGES.intensity, DEFAULT_INTENSITY[id]);
  return {
    observerLat: clamp(p.observerLat, RANGES.observerLat, DEFAULT_PARAMS.observerLat),
    auroraLat: clamp(p.auroraLat, RANGES.auroraLat, DEFAULT_PARAMS.auroraLat),
    intensity: { red: line('red'), green: line('green'), blue: line('blue') },
    curvature: p.curvature,
    scattering: p.scattering,
    aerosol: clamp(p.aerosol, RANGES.aerosol, DEFAULT_PARAMS.aerosol),
  };
}

export function clampState(s: ViewState): ViewState {
  return { ...s, params: clampParams(s.params), exposureEv: clamp(s.exposureEv, RANGES.exposureEv, 0) };
}

export function initialState(): ViewState {
  return { params: DEFAULT_PARAMS, exposureEv: 0, fov: 'auto', sharedExposure: true };
}

/** Applies a preset and resets the other settings that affect the view. */
export function applyPreset(s: ViewState, preset: Preset): ViewState {
  return {
    ...s,
    exposureEv: 0,
    fov: 'auto',
    params: {
      ...DEFAULT_PARAMS,
      observerLat: preset.observerLat,
      auroraLat: preset.auroraLat,
      intensity: preset.intensity,
    },
  };
}
