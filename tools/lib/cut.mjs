// Work with cut-out people: where they are, white sticker edges, cleaning. Pictures are handled as raw pixels here.
import {MAC, clamp, fail} from './core.mjs';
import {hasSwift, swift} from './mac.mjs';
import {foregroundMask, hasModels} from './models.mjs';
import {sharp} from './pictures.mjs';

/** How people can be cut out on this computer: "apple", "model" or null. */
export const cutter = async () => ((await hasSwift()) ? 'apple' : hasModels() ? 'model' : null);
export const HOW_TO_GET_ONE = MAC
  ? "Cutting people out needs either Apple's command line tools (xcode-select --install) or the free extra: node tools/setup.mjs --people"
  : 'Cutting people out needs the free extra: node tools/setup.mjs --people';

export const pixels = async (picture) => {
  const {data, info} = await sharp(picture).ensureAlpha().raw().toBuffer({resolveWithObject: true});
  return {data, width: info.width, height: info.height};
};
export const toPng = ({data, width, height}) => sharp(data, {raw: {width, height, channels: 4}}).png({compressionLevel: 6});
/** The smallest box that holds everything visible: {left, top, width, height}, or null for an empty picture. */
export const visibleBox = ({data, width, height}, least = 8) => {
  let [x0, y0, x1, y1] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[4 * (y * width + x) + 3] > least) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : {left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1};
};
export const trim = async (picture) => {
  const p = await pixels(picture);
  return sharp(p.data, {raw: {width: p.width, height: p.height, channels: 4}})
    .extract(visibleBox(p) ?? fail('The cut-out is empty'))
    .png()
    .toBuffer();
};
/** Darkest and lightest part of the transparency are cut off: below `from` nothing, above `to` solid (0 to 1). */
export const levelAlpha = async (picture, from, to) => {
  const p = await pixels(picture);
  for (let i = 3; i < p.data.length; i += 4) p.data[i] = Math.round(255 * clamp((p.data[i] / 255 - from) / (to - from), 0, 1));
  return toPng(p).toBuffer();
};
/** White edge around a cut-out, like on a sticker. */
export const sticker = async (picture, edge, softness, reach) => {
  const padded = await sharp(picture)
    .extend({top: edge, bottom: edge, left: edge, right: edge, background: {r: 0, g: 0, b: 0, alpha: 0}})
    .png()
    .toBuffer();
  const p = await pixels(padded);
  const glow = await sharp(padded).ensureAlpha().extractChannel(3).blur(softness).raw().toBuffer();
  const white = Buffer.alloc(p.data.length, 255);
  for (let i = 0; i < glow.length; i++) white[4 * i + 3] = Math.round(255 * clamp(glow[i] / 255 / reach, 0, 1));
  return trim(
    await toPng({...p, data: white})
      .composite([{input: padded}])
      .png()
      .toBuffer(),
  );
};

/** Cuts the main person or thing out of prepared pictures. Each pair is {from: picture.jpg, to: cutout.png}. */
export const cutForeground = async (pairs) => {
  if ((await cutter()) === 'apple') {
    await swift(
      'foreground.swift',
      pairs.flatMap((p) => [p.from, p.to]),
    );
    return true;
  }
  if (!hasModels()) return false;
  for (const {from, to} of pairs) {
    const p = await pixels(from);
    const mask = await foregroundMask(sharp(from), p.width, p.height);
    for (let i = 0; i < mask.length; i++) p.data[4 * i + 3] = mask[i];
    await toPng(p).toFile(to);
  }
  return true;
};
