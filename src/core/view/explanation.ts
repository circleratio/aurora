import type { SimParams } from '../physics/constants';
import type { Summary } from '../physics/summary';

export interface Explanation {
  title: string;
  body: string;
  /** Present when a physical effect is switched off. */
  caution?: string;
}

const NEARLY_HIDDEN_KM = 470;
const GREEN_HIDDEN_KM = 150;
const LOW_ELEVATION_DEG = 15;

/** Picks the message for the current view. The first matching rule wins. */
export function explain(p: SimParams, s: Summary): Explanation {
  return { ...mainMessage(p, s), caution: cautionFor(p) };
}

function mainMessage(p: SimParams, s: Summary): Explanation {
  const cut = Math.round(s.minAltitudeKm);
  if (!s.emitting) {
    return {
      title: 'オーロラは発光していません',
      body: '赤・緑・青紫の発光強度がすべて0です。いずれかの強度を上げてください。',
    };
  }
  if (!s.visible && s.minAltitudeKm >= NEARLY_HIDDEN_KM) {
    return {
      title: 'この緯度からは見えません',
      body: `この距離で地平線の上に出るのは、高度約${cut} kmより上だけです。オーロラの発光はそれより低いため、全体が地平線の下に隠れています。`,
    };
  }
  if (!s.visible) {
    return {
      title: 'この緯度からは見えません',
      body: '地平線の上に届く光が弱すぎます。発光の多くが地平線に隠れているか、大気で失われています。',
    };
  }
  if (s.minAltitudeKm >= GREEN_HIDDEN_KM) {
    if (p.intensity.red === 0) {
      return {
        title: '上部のかすかな光だけが見えます',
        body: `高度約${cut} kmより下は、地球の丸みで地平線に隠れています。高い場所で光る赤の発光が0のため、ほとんど光が残りません。`,
      };
    }
    const scatter = p.scattering
      ? '赤い光は緑や青紫より散乱されにくく、地平線近くでも比較的届きます。'
      : '';
    return {
      title: '赤い上部だけが見えます',
      body: `高度約${cut} kmより下は、地球の丸みで地平線に隠れています。主に高度100〜150 kmで光る緑は見えず、200 km以上で光る赤だけが残ります。${scatter}`,
    };
  }
  if (s.peakElevationDeg < LOW_ELEVATION_DEG && p.scattering) {
    return {
      title: '青紫が弱まって見えます',
      body: '緑の層はまだ地平線の上にあります。ただし、低い角度の光は大気を長く通るため、波長の短い青紫が特に失われ、緑も弱まります。',
    };
  }
  return {
    title: '発光に近い色で見えます',
    body: '緑の層も赤い上部も、地平線の上にあります。真下に近い場所では、高さの違う緑と赤の光が重なって、黄緑に見えることがあります。',
  };
}

function cautionFor(p: SimParams): string | undefined {
  const off = [
    ...(p.curvature ? [] : ['地球の丸み']),
    ...(p.scattering ? [] : ['大気の散乱']),
  ];
  if (off.length === 0) return undefined;
  return `「${off.join('」と「')}」をオフにしています。要因を比べるための設定で、現実の見え方とは異なります。`;
}
