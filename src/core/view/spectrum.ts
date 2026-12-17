import { transmittance } from '../physics/atmosphere';
import { LINES, type SimParams } from '../physics/constants';
import type { Summary } from '../physics/summary';
import { formatPercent } from './format';

const LEFT = 56;
const RIGHT = 20;
const PLOT_TOP = 24;
const PLOT_BOTTOM = 150;
const HEIGHT = 186;
const MIN_NM = 400;
const MAX_NM = 700;
const BAR = 20;

/** `W` is the drawing width; use a value close to the displayed width to keep text readable. */
export function createSpectrumView(root: HTMLElement, W = 900) {
  const x = (nm: number) => LEFT + ((nm - MIN_NM) / (MAX_NM - MIN_NM)) * (W - LEFT - RIGHT);
  const y = (value: number) => PLOT_BOTTOM - value * (PLOT_BOTTOM - PLOT_TOP);

  function axes(): string {
    const rows = [0, 0.5, 1]
      .map((v) => `<path class="axis" d="M${LEFT} ${y(v)}H${W - RIGHT}"/><text class="muted" x="${LEFT - 8}" y="${y(v) + 5}" text-anchor="end">${v * 100}%</text>`)
      .join('');
    const cols = [400, 500, 600, 700]
      .map((nm) => `<text class="muted" x="${x(nm)}" y="${PLOT_BOTTOM + 26}" text-anchor="${nm === 700 ? 'end' : 'middle'}">${nm} nm</text>`)
      .join('');
    return rows + cols;
  }

  /** Bar with rounded top corners, anchored to the baseline. */
  function bar(left: number, value: number): string {
    const top = y(value);
    const r = Math.min(4, PLOT_BOTTOM - top);
    return `M${left} ${PLOT_BOTTOM}V${top + r}q0 ${-r} ${r} ${-r}h${BAR - 2 * r}q${r} 0 ${r} ${r}V${PLOT_BOTTOM}Z`;
  }

  return (p: SimParams, s: Summary) => {
    const elevation = s.visible ? s.peakElevationDeg : 0;
    const max = Math.max(s.emitted.red, s.emitted.green, s.emitted.blue);
    const rows = LINES.map((line) => ({
      line,
      emitted: s.visible ? s.emitted[line.id] / max : 0,
      observed: s.visible ? s.observed[line.id] / max : 0,
      passed: transmittance(line.wavelengthNm, elevation, p),
    }));

    const bars = rows
      .map(({ line, emitted, observed }) => {
        const cx = x(line.wavelengthNm);
        const color = `var(--${line.id})`;
        const name = `${line.label} ${line.wavelengthNm.toFixed(1)} nm`;
        return `<g><title>${name}: 発光時 ${formatPercent(emitted)}、観測時 ${formatPercent(observed)}</title>
          <rect x="${cx - 40}" y="${PLOT_TOP}" width="80" height="${PLOT_BOTTOM - PLOT_TOP}" fill="transparent"/>
          ${emitted > 0 ? `<path d="${bar(cx - BAR - 1, emitted)}" fill="${color}" fill-opacity="0.25" stroke="${color}"/>` : ''}
          ${observed > 0 ? `<path d="${bar(cx + 1, observed)}" fill="${color}"/>` : ''}
          <text x="${cx}" y="${PLOT_TOP - 8}" text-anchor="middle">${line.label}</text></g>`;
      })
      .join('');

    const at = (nm: number) => transmittance(nm, elevation, p);
    const curve = Array.from({ length: 61 }, (_, i) => {
      const nm = MIN_NM + i * 5;
      return `${x(nm).toFixed(1)} ${y(at(nm)).toFixed(1)}`;
    }).join('L');
    const dots = rows
      .map(({ line, passed }) => `<circle cx="${x(line.wavelengthNm)}" cy="${y(passed)}" r="5" fill="var(--${line.id})" stroke="var(--surface)" stroke-width="2"/>
        <text x="${x(line.wavelengthNm)}" y="${y(passed) > PLOT_TOP + 20 ? y(passed) - 11 : y(passed) + 22}" text-anchor="middle">${line.label} ${formatPercent(passed)}</text>`)
      .join('');

    const table = rows
      .map((r) => `<tr><th scope="row">${r.line.label} ${r.line.wavelengthNm.toFixed(1)} nm</th><td>${formatPercent(r.emitted)}</td><td>${formatPercent(r.passed)}</td><td>${formatPercent(r.observed)}</td></tr>`)
      .join('');

    const where = s.visible
      ? `最も明るい部分（仰角${elevation.toFixed(1)}度）`
      : 'オーロラは見えないため、仰角0度の透過率だけを表示';
    root.innerHTML = `<div class="charts">
      <div><h3>光の強さ（発光時の最大値を100%とする）</h3>
        <p class="legend"><span><i class="key"></i>発光時（地平線の上の部分）</span><span><i class="key solid"></i>観測時</span></p>
        <svg viewBox="0 0 ${W} ${HEIGHT}" role="img" aria-label="波長ごとの光の強さ。値は下の表に示す">${axes()}${bars}</svg></div>
      <div><h3>大気の透過率</h3>
        <p class="readout">${where}</p>
        <svg class="transmission" viewBox="0 0 ${W} ${HEIGHT}" role="img" aria-label="波長ごとの大気の透過率。値は下の表に示す">${axes()}
          <path d="M${curve}" fill="none" stroke="var(--text)" stroke-width="2"/>${dots}
          <path class="crosshair" stroke="var(--muted)" visibility="hidden"/></svg></div>
      <table><thead><tr><th scope="col">色</th><th scope="col">発光時</th><th scope="col">透過率</th><th scope="col">観測時</th></tr></thead><tbody>${table}</tbody></table>
    </div>`;

    const svg = root.querySelector<SVGSVGElement>('.transmission')!;
    const crosshair = svg.querySelector('.crosshair')!;
    const readout = root.querySelector('.readout')!;
    svg.addEventListener('pointermove', (event) => {
      const box = svg.getBoundingClientRect();
      const px = ((event.clientX - box.left) / box.width) * W;
      const ratio = Math.min(1, Math.max(0, (px - LEFT) / (W - LEFT - RIGHT)));
      const nm = Math.round(MIN_NM + ratio * (MAX_NM - MIN_NM));
      crosshair.setAttribute('d', `M${x(nm)} ${PLOT_TOP}V${PLOT_BOTTOM}`);
      crosshair.setAttribute('visibility', 'visible');
      readout.textContent = `${nm} nm: 透過率 ${formatPercent(at(nm))}`;
    });
    svg.addEventListener('pointerleave', () => {
      crosshair.setAttribute('visibility', 'hidden');
      readout.textContent = where;
    });
  };
}
