import { describe, expect, it } from 'vitest';
import { summarize } from '../../../src/core/physics/summary';
import { DEFAULT_PARAMS, type SimParams } from '../../../src/core/state';
import { explain } from '../../../src/core/view/explanation';

function run(change: Partial<SimParams>) {
  const p = { ...DEFAULT_PARAMS, ...change };
  return explain(p, summarize(p));
}

describe('explanation', () => {
  it.each<[Partial<SimParams>, string]>([
    [{ intensity: { red: 0, green: 0, blue: 0 } }, 'オーロラは発光していません'],
    [{ observerLat: 45 }, 'この緯度からは見えません'],
    [{ observerLat: 50, intensity: { red: 0, green: 1, blue: 0 } }, 'この緯度からは見えません'],
    [{ observerLat: 50 }, '赤い上部だけが見えます'],
    [{ observerLat: 54.5, intensity: { red: 0, green: 1, blue: 0 } }, '上部のかすかな光だけが見えます'],
    [{ observerLat: 60 }, '青紫が弱まって見えます'],
    [{ observerLat: 67 }, '発光に近い色で見えます'],
    [{ observerLat: 60, scattering: false }, '発光に近い色で見えます'],
  ])('%o -> %s', (change, title) => {
    expect(run(change).title).toBe(title);
  });

  it('warns only while an effect is off', () => {
    expect(run({}).caution).toBeUndefined();
    expect(run({ curvature: false }).caution).toContain('地球の丸み');
  });
});
