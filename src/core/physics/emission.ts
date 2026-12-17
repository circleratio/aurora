import { EMISSION_BOTTOM_KM, EMISSION_TOP_KM, LINES, type LineId } from './constants';

const byId = Object.fromEntries(LINES.map((l) => [l.id, l])) as Record<
  LineId,
  (typeof LINES)[number]
>;

/** Chapman-type altitude profile, normalized to 1 at the peak. */
export function emissionAt(line: LineId, altitudeKm: number): number {
  if (altitudeKm < EMISSION_BOTTOM_KM || altitudeKm > EMISSION_TOP_KM) return 0;
  const { peakKm, scaleKm } = byId[line];
  const z = (altitudeKm - peakKm) / scaleKm;
  return Math.exp(1 - z - Math.exp(-z));
}
