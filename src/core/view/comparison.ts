import { cssColor } from '../physics/color';
import type { SimParams } from '../physics/constants';
import { autoExposure, sharedExposure, summarize, type Summary } from '../physics/summary';
import type { ViewState } from '../state';
import { formatBrightness } from './format';
import { createGrid, drawHorizon, HORIZON_ELEVATION_DEG, NO_CANVAS_MESSAGE } from './sky';

const LATITUDES = [67, 60, 50, 45];

export function createComparisonView(root: HTMLElement, onShared: (shared: boolean) => void) {
  const label = document.createElement('label');
  label.className = 'check';
  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.addEventListener('change', () => onShared(checkbox.checked));
  label.append(checkbox, '明るさの基準をそろえる（外すと、暗い空も地点ごとに明るく表示）');

  const panels = document.createElement('div');
  panels.className = 'panels';
  const grid = createGrid(80, 45);
  const draftGrid = createGrid(40, 23);
  const items = LATITUDES.map((lat) => {
    const figure = document.createElement('figure');
    figure.className = 'panel';
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 200;
    canvas.setAttribute('role', 'img');
    const caption = document.createElement('figcaption');
    figure.append(canvas, caption);
    panels.append(figure);
    return { lat, canvas, caption, ctx: canvas.getContext('2d') };
  });
  if (!grid || !draftGrid || items.some((item) => !item.ctx)) {
    root.textContent = NO_CANVAS_MESSAGE;
    return () => {};
  }
  root.append(label, panels);

  let lastKey = '';
  let lastDraft = false;
  /** Draft mode uses a coarser grid to keep slider movement smooth. */
  return (state: ViewState, draft: boolean) => {
    // The observer latitude does not affect these panels.
    const key = JSON.stringify([{ ...state.params, observerLat: 0 }, state.sharedExposure, state.exposureEv]);
    if (key === lastKey && (draft || !lastDraft)) return;
    lastKey = key;
    lastDraft = draft;
    checkbox.checked = state.sharedExposure;
    for (const { lat, canvas, caption, ctx } of items) {
      const p: SimParams = { ...state.params, observerLat: lat };
      const s = summarize(p);
      const exposure = (state.sharedExposure ? sharedExposure(s) : autoExposure(s)) * 2 ** state.exposureEv;
      drawHorizon(ctx!, draft ? draftGrid : grid, p, exposure, 14);
      const text = describe(s);
      canvas.setAttribute('aria-label', `磁気緯度${lat}度から見た空。${text}`);
      caption.innerHTML = `<strong>${lat}度</strong> ${
        s.visible ? `<span class="swatch" style="background:${cssColor(s.observed, autoExposure(s))}"></span>` : ''
      }<span class="status">${text}</span>`;
    }
  };
}

function describe(s: Summary): string {
  if (!s.visible) return '見えません';
  const where =
    s.peakElevationDeg > HORIZON_ELEVATION_DEG ? '上空にあります（この図の範囲より上）。' : '';
  return `${where}明るさは真下の${formatBrightness(s.relativeBrightness)}`;
}
