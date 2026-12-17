/** Formats a brightness ratio as a percentage or a fraction. */
export function formatBrightness(ratio: number): string {
  if (ratio >= 0.095) return `約${Math.round(ratio * 100)}%`;
  const n = 1 / ratio;
  const digits = 10 ** Math.max(0, Math.floor(Math.log10(n)) - 1);
  return `約1/${(Math.round(n / digits) * digits).toLocaleString('ja-JP')}`;
}

export function formatPercent(ratio: number): string {
  if (ratio > 0 && ratio < 0.001) return '0.1%未満';
  return `${(ratio * 100).toFixed(1)}%`;
}
