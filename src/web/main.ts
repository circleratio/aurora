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

const store = createStore(render, (s) => drawComparison(s, false));

const explanationRoot = element('explanation');
const syncControls = createControls(element('controls'), store.update);
const drawSky = createSkyView(element('sky'));
const drawCrossSection = createCrossSectionView(element('cross-section'));
const drawComparison = createComparisonView(element('comparison'), (shared) =>
  store.update((s) => ({ ...s, sharedExposure: shared })),
);
const drawSpectrum = createSpectrumView(element('spectrum'));

function render(state: ViewState): void {
  performance.mark('render-start');
  const { params, exposureEv, fov } = state;
  const summary = summarize(params);
  const text = explain(params, summary);
  syncControls(state);
  drawSky(params, summary, autoExposure(summary) * 2 ** exposureEv, fov, `${text.title}。${text.body}`);
  const caution = text.caution ? `<p class="caution">${text.caution}</p>` : '';
  explanationRoot.innerHTML = `<h3>${text.title}</h3><p>${text.body}</p>${caution}${factsHtml(summary)}`;
  drawCrossSection(params, summary);
  drawComparison(state, true);
  drawSpectrum(params, summary);
  performance.measure('render', 'render-start');
}

render(store.get());
drawComparison(store.get(), false);
