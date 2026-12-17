import { cssColor } from '../physics/color';
import { autoExposure, type Summary } from '../physics/summary';
import { formatBrightness } from './format';

export function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element: #${id}`);
  return found;
}

/** Color, elevation and brightness of the brightest part, or nothing when hidden. */
export function factsHtml(s: Summary, compact = false): string {
  if (!s.visible) return '';
  return `<dl class="facts">
    <div><dt>${compact ? '色' : '最も明るい部分の色'}</dt><dd><span class="swatch" style="background:${cssColor(s.observed, autoExposure(s))}"></span></dd></div>
    <div><dt>仰角</dt><dd>${s.peakElevationDeg.toFixed(1)}度</dd></div>
    <div><dt>${compact ? '明るさ' : '明るさ（真下との比）'}</dt><dd>${compact ? '真下の' : ''}${formatBrightness(s.relativeBrightness)}</dd></div>
  </dl>`;
}
