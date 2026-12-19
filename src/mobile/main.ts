import { autoExposure, summarize } from '../core/physics/summary';
import type { ViewState } from '../core/state';
import { createStore } from '../core/store';
import { createComparisonView } from '../core/view/comparison';
import { createControls } from '../core/view/controls';
import { createCrossSectionView } from '../core/view/crossSection';
import { element, factsHtml } from '../core/view/dom';
import { explain } from '../core/view/explanation';
import { createSkyView } from '../core/view/sky';
import { createSpectrumView } from '../core/view/spectrum';
import { isNativeApp } from './platform';

const TABS = ['controls', 'cross', 'comparison', 'spectrum'] as const;
type Tab = (typeof TABS)[number];

let active: Tab = 'controls';

const store = createStore(render, (s) => {
  if (active === 'comparison') drawComparison(s, false);
});

const summaryRoot = element('summary');
const explanationRoot = element('explanation');
const main = document.querySelector('main')!;
const syncControls = createControls(element('controls'), store.update, element('observer'));
const drawSky = createSkyView(element('sky'), { width: 780, height: 480 });
const drawCrossSection = createCrossSectionView(element('cross-section'), true);
const drawComparison = createComparisonView(element('comparison'), (shared) =>
  store.update((s) => ({ ...s, sharedExposure: shared })),
);
const drawSpectrum = createSpectrumView(element('spectrum'), 380);

/** Draws the fixed area and the open tab only. */
function render(state: ViewState): void {
  performance.mark('render-start');
  const { params, exposureEv, fov } = state;
  const summary = summarize(params);
  const text = explain(params, summary);
  syncControls(state);
  drawSky(params, summary, autoExposure(summary) * 2 ** exposureEv, fov, `${text.title}。${text.body}`);
  summaryRoot.innerHTML = `<h2>${text.title}</h2>${factsHtml(summary, true) || '<p class="facts">理由は「断面図」で確認できます</p>'}`;
  if (active === 'cross') {
    const caution = text.caution ? `<p class="caution">${text.caution}</p>` : '';
    explanationRoot.innerHTML = `<p>${text.body}</p>${caution}`;
    drawCrossSection(params, summary);
  } else if (active === 'comparison') {
    drawComparison(state, true);
  } else if (active === 'spectrum') {
    drawSpectrum(params, summary);
  }
  performance.measure('render', 'render-start');
}

function open(tab: Tab): void {
  active = tab;
  for (const id of TABS) {
    const button = element(`tab-${id}`);
    button.setAttribute('aria-selected', String(id === tab));
    button.tabIndex = id === tab ? 0 : -1;
    element(`panel-${id}`).hidden = id !== tab;
  }
  main.scrollTop = 0;
  store.refresh();
}

TABS.forEach((id, index) => {
  const button = element(`tab-${id}`);
  button.addEventListener('click', () => open(id));
  button.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    const next = TABS[(index + step + TABS.length) % TABS.length];
    open(next);
    element(`tab-${next}`).focus();
  });
});

// Label sizes depend on the displayed width, which changes on rotation.
window.addEventListener('resize', store.refresh);

open('controls');

// The Android app bundles every file, so a cache would only delay updates there.
if (import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeApp()) {
  navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
    console.warn('Offline support is unavailable:', error);
  });
}
