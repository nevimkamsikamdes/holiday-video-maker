// Opens photos from any phone, reads when and where they were taken and puts pictures together on contact sheets.
import exifr from 'exifr';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Worker} from 'node:worker_threads';
import sharp from 'sharp';
import {MAC, fail, range, round, run} from './core.mjs';

sharp.cache(false);
const RAW = /\.dng$/i;
/** Some apps save an iPhone photo as .jpg or a JPEG as .heic, so the first bytes decide and not the name. */
const isHeic = (file) => {
  const head = Buffer.alloc(40);
  const f = fs.openSync(file);
  fs.readSync(f, head);
  fs.closeSync(f);
  const kinds = head.toString('latin1', 4);
  return /^ftyp(hei|hev|mif|msf)/.test(kinds) && !kinds.includes('avif');
};
const wideColours = (icc) => Boolean(icc) && (icc.includes(Buffer.from('Display P3')) || icc.includes(Buffer.from('Display P3', 'utf16le').swap16()));

const decodeHeic = async (file) => {
  const {icc} = await sharp(file).metadata();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./heic-worker.mjs', import.meta.url), {workerData: {file, wideColours: wideColours(icc)}});
    worker.once('message', resolve).once('error', reject);
  });
};

/** Opens a photo the right way up. `side` is the longest side that is needed, it only makes opening faster. */
export const openPicture = async (file, side) => {
  if (MAC && (isHeic(file) || RAW.test(file))) {
    const temporary = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'photo-')), 'photo.tif');
    try {
      await run('sips', ['-s', 'format', 'tiff', ...(side ? ['-Z', side] : []), file, '--out', temporary]);
      return sharp(fs.readFileSync(temporary)).autoOrient();
    } finally {
      fs.rmSync(path.dirname(temporary), {recursive: true, force: true});
    }
  }
  if (isHeic(file)) {
    const {data, width, height} = await decodeHeic(file);
    return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {raw: {width, height, channels: 4}}).removeAlpha();
  }
  return sharp(file, {limitInputPixels: false}).autoOrient();
};

const degrees = (values, ref) => {
  if (!Array.isArray(values) || !values.every(Number.isFinite)) return null;
  const x = values.reduce((sum, v, i) => sum + v / 60 ** i, 0);
  return round(ref === 'S' || ref === 'W' ? -x : x, 5);
};
/** "2026:08:14 17:30:05" and similar → "2026-08-14T17:30:05" */
export const readTime = (text) => {
  const m = String(text ?? '').match(/(\d{4})[:-](\d\d)[:-](\d\d)[T ](\d\d):(\d\d):(\d\d)/);
  return m && m[1] !== '0000' ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}` : null;
};

// a phone screenshot has exactly the size of the phone's screen
const SCREENS = new Set([
  '1179x2556',
  '1206x2622',
  '1170x2532',
  '1290x2796',
  '1320x2868',
  '1284x2778',
  '1125x2436',
  '1080x2340',
  '1080x2400',
  '1080x2316',
  '1440x3120',
  '1440x3088',
  '1008x2244',
  '1344x2992',
  '828x1792',
  '1242x2688',
  '750x1334',
  '1242x2208',
  '640x1136',
  '886x1920',
]);
export const isScreenSize = (w, h) => SCREENS.has(`${Math.min(w, h)}x${Math.max(w, h)}`);

/** Size, time, place and what looks suspicious about a photo. */
export const photoInfo = async (file) => {
  const m = await sharp(file, {limitInputPixels: false}).metadata();
  const turned = !isHeic(file) && m.orientation >= 5;
  const [width, height] = turned ? [m.height, m.width] : [m.width, m.height];
  let tags = {};
  try {
    if (m.exif)
      tags =
        (await exifr.parse(m.exif.subarray(m.exif.toString('latin1', 0, 4) === 'Exif' ? 6 : 0), {gps: true, reviveValues: false, translateValues: false})) ??
        {};
  } catch {
    // broken or unusual details, the picture itself is fine
  }
  const comment = Buffer.from(tags.UserComment ?? [])
    .toString('latin1')
    .replace(/[^A-Za-z]/g, '');
  const lat = degrees(tags.GPSLatitude, tags.GPSLatitudeRef);
  const lon = degrees(tags.GPSLongitude, tags.GPSLongitudeRef);
  const camera = tags.Model || tags.Make;
  const warnings = [];
  if (/screenshot/i.test(comment + path.basename(file)) || (!camera && isScreenSize(width, height))) warnings.push('screenshot');
  else if (!camera) warnings.push('no camera');
  return {
    type: 'photo',
    width,
    height,
    time: readTime(tags.DateTimeOriginal),
    zone: tags.OffsetTimeOriginal || null,
    gps: lat === null || lon === null ? null : [lat, lon],
    warnings,
  };
};

const FONT = 'Arial, Helvetica, Liberation Sans, DejaVu Sans, sans-serif';
const escape = (t) => String(t).replace(/[&<>]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]);

/** A picture as a JPEG that fits into the given box. */
export const thumb = async (file, width, height) =>
  (await openPicture(file, Math.max(width, height) * 1.5))
    .resize(Math.round(width), Math.round(height), {fit: 'inside', withoutEnlargement: true})
    .jpeg({quality: 88})
    .toBuffer();

/**
 * Puts pictures on a white sheet with a caption under each one.
 * cells: [{picture, text}], box: size of one picture, header: optional yellow line on top.
 */
export const sheet = async (cells, {columns, box: [w, h], size = 24, gap = 8, header, width, quality = 88, out}) => {
  const top = header ? 46 : 0;
  const cellW = w + gap;
  const cellH = h + size + 12;
  const W = Math.round(width ?? columns * cellW + gap);
  const H = Math.round(top + Math.ceil(cells.length / columns) * cellH + gap);
  const layers = [];
  const texts = header ? [`<rect width="${W}" height="${top}" fill="#ffd400"/><text x="12" y="34" font-size="31">${escape(header)}</text>`] : [];
  for (const i of range(cells.length)) {
    const x = gap + (i % columns) * cellW;
    const y = top + gap / 2 + Math.floor(i / columns) * cellH;
    const m = cells[i].picture ? await sharp(cells[i].picture).metadata() : null;
    if (m) layers.push({input: cells[i].picture, left: Math.round(x + (w - m.width) / 2), top: Math.round(y + (h - m.height) / 2)});
    texts.push(`<text x="${x + w / 2}" y="${y + h + size}" font-size="${size}" text-anchor="middle">${escape(cells[i].text)}</text>`);
  }
  layers.push({
    input: Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="${FONT}" font-weight="bold" xml:space="preserve">${texts.join('')}</svg>`,
    ),
    left: 0,
    top: 0,
  });
  const picture = sharp({create: {width: W, height: H, channels: 3, background: '#fff'}})
    .composite(layers)
    .jpeg({quality});
  return out ? picture.toFile(out).then(() => out) : picture.toBuffer();
};

/** Puts finished pictures of the same width under each other. */
export const stack = async (pictures, out) => {
  const sizes = await Promise.all(pictures.map((p) => sharp(p).metadata()));
  let y = 0;
  const layers = pictures.map((input, i) => ({input, left: 0, top: (y += sizes[i].height) - sizes[i].height}));
  if (!layers.length) fail('Nothing to put on the sheet');
  await sharp({create: {width: Math.max(...sizes.map((s) => s.width)), height: y, channels: 3, background: '#fff'}})
    .composite(layers)
    .jpeg({quality: 86})
    .toFile(out);
  return out;
};
export {sharp};
