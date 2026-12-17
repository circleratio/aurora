import { LINES } from '../physics/constants';
import { applyPreset, PRESETS, RANGES, type FieldOfView, type SimParams, type ViewState } from '../state';

type Update = (change: (s: ViewState) => ViewState) => void;

interface SliderSpec {
  label: string;
  range: { min: number; max: number; step: number };
  get: (s: ViewState) => number;
  set: (s: ViewState, value: number) => ViewState;
  format: (value: number) => string;
}

const withParams = (s: ViewState, change: Partial<SimParams>): ViewState => ({
  ...s,
  params: { ...s.params, ...change },
});

const degrees = (v: number) => `${v}度`;

const OBSERVER_SLIDER: SliderSpec = {
  label: '観測者の磁気緯度',
  range: RANGES.observerLat,
  get: (s) => s.params.observerLat,
  set: (s, v) => withParams(s, { observerLat: v }),
  format: degrees,
};

const AURORA_SLIDER: SliderSpec = {
  label: 'オーロラの磁気緯度',
  range: RANGES.auroraLat,
  get: (s) => s.params.auroraLat,
  set: (s, v) => withParams(s, { auroraLat: v }),
  format: degrees,
};

const INTENSITY_SLIDERS: SliderSpec[] = LINES.map((line) => ({
  label: `${line.label}（${line.wavelengthNm.toFixed(1)} nm）`,
  range: RANGES.intensity,
  get: (s) => s.params.intensity[line.id],
  set: (s, v) => withParams(s, { intensity: { ...s.params.intensity, [line.id]: v } }),
  format: (v) => v.toFixed(2),
}));

const AEROSOL_SLIDER: SliderSpec = {
  label: '空気のかすみ',
  range: RANGES.aerosol,
  get: (s) => s.params.aerosol,
  set: (s, v) => withParams(s, { aerosol: v }),
  format: (v) => (v === 0 ? '澄んだ空' : v < 0.1 ? `ややかすむ ${v.toFixed(2)}` : `かすんだ空 ${v.toFixed(2)}`),
};

const EXPOSURE_SLIDER: SliderSpec = {
  label: '表示の明るさ',
  range: RANGES.exposureEv,
  get: (s) => s.exposureEv,
  set: (s, v) => ({ ...s, exposureEv: v }),
  format: (v) => (v === 0 ? '自動' : `自動 ${v > 0 ? '+' : '−'}${Math.abs(v)}段`),
};

/**
 * Builds the form once and returns a function that syncs it with the state.
 * The observer latitude can be placed outside the form to keep it always visible.
 */
export function createControls(
  root: HTMLElement,
  update: Update,
  observerRoot?: HTMLElement,
): (s: ViewState) => void {
  const syncs: ((s: ViewState) => void)[] = [];
  root.addEventListener('submit', (event) => event.preventDefault());

  const group = (title: string, className = ''): HTMLElement => {
    const fieldset = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = title;
    const body = document.createElement('div');
    body.className = className;
    fieldset.append(legend, body);
    root.append(fieldset);
    return body;
  };

  const slider = (parent: HTMLElement, spec: SliderSpec) => {
    const label = document.createElement('label');
    label.className = 'slider';
    const head = document.createElement('span');
    const output = document.createElement('output');
    head.append(spec.label, output);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(spec.range.min);
    input.max = String(spec.range.max);
    input.step = String(spec.range.step);
    input.addEventListener('input', () => update((s) => spec.set(s, input.valueAsNumber)));
    label.append(head, input);
    parent.append(label);
    syncs.push((s) => {
      const value = spec.get(s);
      input.value = String(value);
      output.textContent = spec.format(value);
      input.setAttribute('aria-valuetext', spec.format(value));
    });
  };

  const toggle = (parent: HTMLElement, text: string, key: 'curvature' | 'scattering') => {
    const label = document.createElement('label');
    label.className = 'check';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => update((s) => withParams(s, { [key]: input.checked })));
    label.append(input, text);
    parent.append(label);
    syncs.push((s) => {
      input.checked = s.params[key];
    });
  };

  const presets = group('代表的な条件', 'presets');
  for (const preset of PRESETS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.innerHTML = `${preset.label}<small>${preset.note}</small>`;
    button.addEventListener('click', () => update((s) => applyPreset(s, preset)));
    presets.append(button);
    syncs.push((s) => {
      const active = JSON.stringify(applyPreset(s, preset).params) === JSON.stringify(s.params);
      button.setAttribute('aria-pressed', String(active));
    });
  }

  const latitude = group('緯度');
  slider(observerRoot ?? latitude, OBSERVER_SLIDER);
  slider(latitude, AURORA_SLIDER);

  const effects = group('色が変わる要因');
  toggle(effects, '地球の丸み', 'curvature');
  toggle(effects, '大気の散乱', 'scattering');
  slider(effects, AEROSOL_SLIDER);

  const intensity = group('発光の強さ');
  INTENSITY_SLIDERS.forEach((spec) => slider(intensity, spec));

  const display = group('表示');
  slider(display, EXPOSURE_SLIDER);
  const fovLabel = document.createElement('label');
  fovLabel.textContent = '空の視野';
  const select = document.createElement('select');
  const options: [FieldOfView, string][] = [['auto', '自動'], ['allsky', '全天'], ['horizon', '地平線拡大']];
  for (const [value, text] of options) select.add(new Option(text, value));
  select.addEventListener('change', () => update((s) => ({ ...s, fov: select.value as FieldOfView })));
  fovLabel.append(select);
  display.append(fovLabel);
  syncs.push((s) => {
    select.value = s.fov;
  });

  return (s) => syncs.forEach((sync) => sync(s));
}
