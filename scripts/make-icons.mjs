// Draws the app icons and writes them as PNG files. Run with "npm run icons".
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const OUT = new URL('../src/mobile/public/', import.meta.url);
const ANDROID_RES = new URL('../android/app/src/main/res/', import.meta.url);

/** Color at a point of the unit square: aurora arcs above a curved horizon. */
function pixel(x, y) {
  const ground = Math.hypot(x - 0.5, y - 1.62) - 0.9;
  if (ground < 0) return [30, 37, 54];
  const height = ground / 0.5;
  // Keep the artwork inside the safe zone used for masked icons.
  const fade = Math.exp(-(((x - 0.5) / 0.27) ** 4));
  const green = Math.exp(-(((height - 0.28) / 0.1) ** 2)) * fade;
  const red = Math.exp(-(((height - 0.62) / 0.2) ** 2)) * fade * 0.85;
  const add = (base, r, g) => Math.min(255, Math.round(base + red * r + green * g));
  return [add(9, 235, 110), add(13, 20, 240), add(28, 25, 20)];
}

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/**
 * Encodes a square PNG. sample(u, v) returns [r, g, b] or [r, g, b, a] for a point of the unit square;
 * alpha selects RGBA output.
 */
function png(size, sample = pixel, alpha = false) {
  const channels = alpha ? 4 : 3;
  const stride = size * channels + 1;
  const rows = Buffer.alloc(size * stride);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const color = sample((x + 0.5) / size, (y + 0.5) / size);
      rows.set(alpha ? [...color.slice(0, 3), color[3] ?? 255] : color, y * stride + 1 + x * channels);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, alpha ? 6 : 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['apple-touch-icon.png', 180]]) {
  writeFileSync(new URL(name, OUT), png(size));
}

// Android: the adaptive icon's 108 dp foreground shows the artwork in its middle 72 dp,
// the part that every launcher mask keeps. The legacy icons are drawn for Android 7 and older launchers.
const adaptive = (u, v) => pixel((u * 108 - 18) / 72, (v * 108 - 18) / 72);
// Soften the edge of the round icon over about 1% of its width.
const round = (u, v) => {
  const edge = Math.min(1, Math.max(0, (0.5 - Math.hypot(u - 0.5, v - 0.5)) / 0.01 + 0.5));
  return [...pixel(u, v), Math.round(edge * 255)];
};
for (const [density, scale] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) {
  const dir = new URL(`mipmap-${density}/`, ANDROID_RES);
  writeFileSync(new URL('ic_launcher.png', dir), png(48 * scale));
  writeFileSync(new URL('ic_launcher_round.png', dir), png(48 * scale, round, true));
  writeFileSync(new URL('ic_launcher_foreground.png', dir), png(108 * scale, adaptive));
}
