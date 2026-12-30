// Phones film in HDR (iPhone and Pixel: HLG, Samsung: PQ). A film for a phone screen, WhatsApp or Instagram
// needs normal colours, and a plain conversion looks grey and flat. These lookup tables give the same bright,
// natural look as the conversion built into macOS (average difference under 0.5 %), so films made on Windows
// and on a Mac look alike.
import fs from 'node:fs';
import path from 'node:path';
import {TOOLS, clamp, range} from './core.mjs';

const POINTS = 33;
const TO_709 = [
  [1.6605, -0.5876, -0.0728],
  [-0.1246, 1.1329, -0.0083],
  [-0.0182, -0.1006, 1.1187],
];
const encode = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const decode = (x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const luminance = ([r, g, b]) => 0.2627 * r + 0.678 * g + 0.0593 * b;
const finish = (light, gain) => TO_709.map((row) => encode(gain * (row[0] * light[0] + row[1] * light[1] + row[2] * light[2])));

const hlgToLight = (e) => (e <= 0.5 ? (e * e) / 3 : (Math.exp((e - 0.55991073) / 0.17883277) + 0.28466892) / 12);
const hlg = (colour) => {
  const light = colour.map(hlgToLight);
  const level = (luminance(light) + Math.max(...light)) / 2;
  return finish(light, level > 0 ? level ** -0.155 : 0);
};

const [M1, M2, C1, C2, C3] = [2610 / 16384, (2523 / 4096) * 128, 3424 / 4096, (2413 / 4096) * 32, (2392 / 4096) * 32];
const pqToNits = (e) => 10000 * (Math.max(e ** (1 / M2) - C1, 0) / (C2 - C3 * e ** (1 / M2))) ** (1 / M1);
const nitsToPq = (n) => ((C1 + C2 * (n / 10000) ** M1) / (1 + C3 * (n / 10000) ** M1)) ** M2;
// how bright a grey of the PQ value 0/12, 1/12, 2/12 … should look on a normal screen
const GREYS = [0, 0.0559, 0.1244, 0.2158, 0.339, 0.5023, 0.7203, 0.9075, 0.9874, 0.9989, 0.9989, 0.9989, 0.9989];
const toneCurve = (nits) => {
  const x = clamp(nitsToPq(nits) * 12, 0, 11.999);
  const i = Math.floor(x);
  const [a, b, c, d] = [i - 1, i, i + 1, i + 2].map((k) => GREYS[clamp(k, 0, 12)]);
  const u = x - i;
  return decode(clamp(b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a))), 0, 1));
};
const pq = (colour) => {
  const light = colour.map(pqToNits);
  const level = luminance(light);
  return finish(light, level > 0 ? toneCurve(level) / level : 0);
};

/** Writes hlg.cube and pq.cube once and returns the folder they are in. */
export const writeHdrTables = (dir = path.join(TOOLS, '.cache')) => {
  for (const [name, convert] of Object.entries({hlg, pq})) {
    const file = path.join(dir, `${name}.cube`);
    if (fs.existsSync(file)) continue;
    fs.mkdirSync(dir, {recursive: true});
    const steps = range(POINTS).map((i) => i / (POINTS - 1));
    const lines = [`LUT_3D_SIZE ${POINTS}`];
    for (const b of steps)
      for (const g of steps)
        for (const r of steps)
          lines.push(
            convert([r, g, b])
              .map((x) => x.toFixed(5))
              .join(' '),
          );
    fs.writeFileSync(`${file}.part`, lines.join('\n') + '\n');
    fs.renameSync(`${file}.part`, file);
  }
  return dir;
};
