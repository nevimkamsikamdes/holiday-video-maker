// Cuts people out of photos and videos, so that they can jump on board, sit on the deck and introduce themselves.
import fs from 'node:fs';
import path from 'node:path';
import {fail, list, options, readJson, round, show, start, tripDir, writeJson} from './lib/core.mjs';
import {HOW_TO_GET_ONE, cutter, pixels, toPng, trim, visibleBox} from './lib/cut.mjs';
import {videoFrame} from './lib/ffmpeg.mjs';
import {swift} from './lib/mac.mjs';
import {foregroundMask} from './lib/models.mjs';
import {openPicture, sharp, sheet} from './lib/pictures.mjs';

const HELP = `Cuts people out of photos and videos.

1. Try a few shots. A crop in percent (left,top,right,bottom) picks one person out of a group, @ is the second of a video:
  node tools/cutout.mjs trips/2026-08-greece P012 P034:20,5,55,98 V010@1.3
  writes work/people/try/P012-1.png … and work/people/try.jpg to look at. Numbers go on, nothing from an earlier try gets lost.

2. Save the best one under a name, cleaned up:
  node tools/cutout.mjs trips/2026-08-greece --save anna P012-1
  --erase "x,y x,y x,y"   shape to remove (leftovers of the background, somebody else's arm), can be repeated
  --add "x,y x,y x,y"     shape to bring back from the photo (a missing hand or shoe), can be repeated
  --pieces 2              keeps the two largest pieces, when a hat or a foot is not connected with the rest
  --from 30 --to 62       transparency under 30 % disappears, above 62 % becomes solid. When a pale arm or leg is missing: --from 8 --to 26
  --light 1.1             brighter (above 1) or darker. For people photographed against the sun about 1.35
  The points go from 0 to 100, they are percent of the cut-out: 0,0 is its top left corner, 100,100 the bottom right one.

A person can also be cut out on a phone (hold a finger on them in the photo, then share or save the picture).
Such a PNG goes into drop-here like everything else, the import puts it into work/people.`;

/** Understands "P034", "P034:20,5,55,98" and "V010@1.3". */
const readWish = (text, shots) => {
  const [, id, second, crop] = text.match(/^([^@:]+)(?:@([\d.]+))?(?::([\d.,]+))?$/) ?? fail(`${text} has to be like P012, P034:20,5,55,98 or V010@1.3`);
  const shot = shots.find((x) => x.id === id) ?? fail(`There is no shot ${id}`);
  if (shot.type === 'video' && !(Number(second) < shot.length))
    fail(`${id} is a video of ${shot.length} s, tell the second: ${id}@${round(shot.length / 2, 1)}`);
  const area = (crop ?? '0,0,100,100').split(',').map(Number);
  const [left, top, right, bottom] = area;
  if (!(area.length === 4 && left >= 0 && top >= 0 && right > left && bottom > top && right <= 100 && bottom <= 100))
    fail(`${text}: a crop is left,top,right,bottom in percent, for example ${id}:20,5,55,98`);
  return {text, shot, second, area: crop && area, name: shot.type === 'video' ? `${id}@${second}` : id};
};

const tryOut = async (trip, wanted) => {
  const how = (await cutter()) ?? fail(HOW_TO_GET_ONE);
  const dir = path.join(trip, 'work', 'people', 'try');
  fs.mkdirSync(dir, {recursive: true});
  const {shots} = readJson(path.join(trip, 'work', 'shots.json'));
  const cells = [];
  for (const {text, shot, second, area, name} of wanted.map((x) => readWish(x, shots))) {
    let file = path.join(trip, 'originals', shot.file);
    if (shot.type === 'video') {
      const frame = (await videoFrame(file, second, [], shot.hdr)) ?? fail(`${text}: there is no picture at this second`);
      file = path.join(dir, `frame-${name}.jpg`);
      fs.writeFileSync(file, frame);
    }
    const found = []; // [file, [left, top, width, height] in the whole picture]
    if (how === 'apple') {
      const lines = (await swift('people.swift', [dir, area ? `${file}|${area}` : file])).trim().split('\n').filter(Boolean);
      for (const line of lines) {
        const [picture, ...box] = line.split('\t');
        found.push([path.join(dir, picture), box.map(Number)]);
      }
    } else {
      const picture = sharp(await (await openPicture(file)).png().toBuffer());
      const {width, height} = await picture.metadata();
      const [l, t, r, b] = area ?? [0, 0, 100, 100];
      const crop = {
        left: Math.round((width * l) / 100),
        top: Math.round((height * t) / 100),
        width: Math.round((width * (r - l)) / 100),
        height: Math.round((height * (b - t)) / 100),
      };
      const part = await picture.extract(crop).png().toBuffer();
      const p = await pixels(part);
      const mask = await foregroundMask(sharp(part), p.width, p.height);
      for (let i = 0; i < mask.length; i++) p.data[4 * i + 3] = mask[i];
      const box = visibleBox(p, 100);
      if (box) {
        const target = path.join(dir, 'new.png');
        await toPng(p).extract(box).toFile(target);
        found.push([target, [crop.left + box.left, crop.top + box.top, box.width, box.height]]);
      }
    }
    if (!found.length) console.log(`${text}: nobody found, try a crop around one person`);
    const taken = list(dir).filter((f) => f.startsWith(`${name}-`) && f.endsWith('.png'));
    let number = Math.max(0, ...taken.map((f) => parseInt(f.slice(name.length + 1), 10) || 0));
    for (const [picture, [left, top, width, height]] of found) {
      const target = path.join(dir, `${name}-${++number}.png`);
      fs.renameSync(picture, target);
      writeJson(target.replace(/png$/, 'json'), {photo: path.relative(trip, file).split(path.sep).join('/'), left, top, width, height});
      cells.push({picture: await onGreen(target, 560, 760), text: `${name}-${number}  ${width} x ${height}`});
    }
  }
  if (cells.length)
    console.log(show(await sheet(cells, {columns: Math.min(4, cells.length), box: [560, 760], out: path.join(trip, 'work', 'people', 'try.jpg')})));
};
const onGreen = async (file, width, height) =>
  sharp(file).resize(width, height, {fit: 'inside'}).flatten({background: '#3fae6a'}).jpeg({quality: 88}).toBuffer();

/** Mask made of shapes given in percent. */
const shapes = async (list_, width, height) => {
  const polygons = list_.map((s) => {
    const points = s
      .trim()
      .split(/\s+/)
      .map((p) => p.split(',').map(Number));
    if (points.length < 3 || points.flat().some((x) => !Number.isFinite(x))) fail(`A shape needs at least three points like "10,20 30,20 30,45", not "${s}"`);
    return `<polygon points="${points.map(([x, y]) => `${(x * width) / 100},${(y * height) / 100}`).join(' ')}" fill="#fff"/>`;
  });
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#000"/>${polygons.join('')}</svg>`,
    ),
  )
    .extractChannel(0)
    .raw()
    .toBuffer();
};
/** Connected pieces, the largest first, and the number of the piece every pixel belongs to. */
const findPieces = (alpha, width) => {
  const mark = new Int32Array(alpha.length);
  const queue = new Int32Array(alpha.length);
  const pieces = [];
  for (let first = 0; first < alpha.length; first++) {
    if (mark[first] || alpha[first] < 90) continue;
    const id = pieces.length + 1;
    let [head, tail, left] = [0, 1, width];
    mark[first] = id;
    queue[0] = first;
    while (head < tail) {
      const i = queue[head++];
      const x = i % width;
      left = Math.min(left, x);
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width])
        if (j >= 0 && j < alpha.length && !mark[j] && alpha[j] >= 90) {
          mark[j] = id;
          queue[tail++] = j;
        }
    }
    pieces.push({id, size: tail, left, top: Math.floor(first / width)});
  }
  return {mark, pieces: pieces.sort((a, b) => b.size - a.size)};
};

const save = async (trip, name, from, o) => {
  const people = path.join(trip, 'work', 'people');
  const source =
    [path.join(people, 'try', `${from}.png`), path.join(people, from), path.resolve(from)].find((f) => fs.existsSync(f)) ?? fail(`There is no cut-out ${from}`);
  const cut = await pixels(source);
  const {width, height} = cut;
  let alpha = Buffer.alloc(width * height);
  const [low, high] = [Number(o.from ?? 30) / 100, Number(o.to ?? 62) / 100];
  for (let i = 0; i < alpha.length; i++) alpha[i] = Math.round(255 * Math.min(1, Math.max(0, (cut.data[4 * i + 3] / 255 - low) / (high - low))));
  const note = source.replace(/\.png$/, '.json');
  if (o.add?.length) {
    if (!fs.existsSync(note)) fail('--add works only with cut-outs made by this tool, it takes the missing part from the photo');
    const {photo, left, top} = readJson(note);
    const original = await (await openPicture(path.join(trip, photo))).extract({left, top, width, height}).removeAlpha().raw().toBuffer();
    for (let i = 0; i < alpha.length; i++) for (let c = 0; c < 3; c++) cut.data[4 * i + c] = original[3 * i + c];
    const more = await shapes(o.add, width, height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = Math.max(alpha[i], more[i]);
  }
  if (o.erase?.length) {
    const less = await shapes(o.erase, width, height);
    for (let i = 0; i < alpha.length; i++) alpha[i] = Math.min(alpha[i], 255 - less[i]);
  }
  const {mark, pieces} = findPieces(alpha, width);
  const count = Number(o.pieces ?? 1);
  const kept = new Set(pieces.slice(0, count).map((x) => x.id));
  const lost = pieces.slice(count).filter((x) => x.size > pieces[0].size / 100);
  if (lost.length) {
    const where = lost.map(
      (x) => `${Math.ceil((100 * x.size) / pieces[0].size)} % as large at ${Math.round((100 * x.left) / width)},${Math.round((100 * x.top) / height)}`,
    );
    console.log(`left out, not connected with the rest: ${where.join('; ')}. If it belongs to the person: --pieces ${count + 1}`);
  }
  const piece = await sharp(Buffer.from(mark.map((id) => (kept.has(id) ? 255 : 0))), {raw: {width, height, channels: 1}})
    .blur(2)
    .extractChannel(0)
    .raw()
    .toBuffer();
  for (let i = 0; i < alpha.length; i++) if (piece[i] < 20) alpha[i] = 0;
  alpha = await sharp(alpha, {raw: {width, height, channels: 1}})
    .blur(0.8)
    .extractChannel(0)
    .raw()
    .toBuffer();
  const light = Number(o.light ?? 1);
  for (let i = 0; i < alpha.length; i++) {
    cut.data[4 * i + 3] = Math.round(255 * Math.min(1, Math.max(0, (alpha[i] / 255 - 0.18) / 0.64)));
    if (light !== 1) for (let c = 0; c < 3; c++) cut.data[4 * i + c] = Math.round(255 * (cut.data[4 * i + c] / 255) ** (1 / light));
  }
  const target = path.join(people, `${name}.png`);
  await sharp(await trim(await toPng(cut).toBuffer())).toFile(target);
  const size = await sharp(target).metadata();
  await sheet([{picture: await onGreen(target, 900, 1300), text: name}], {columns: 1, box: [900, 1300], out: path.join(people, `${name}.jpg`)});
  console.log(`${show(target)}  ${size.width} x ${size.height}; to look at: ${show(path.join(people, `${name}.jpg`))}`);
};

await start(import.meta.url, async () => {
  const text = {type: 'string'};
  const many = {type: 'string', multiple: true};
  const o = options(HELP, {save: text, erase: many, add: many, pieces: text, from: text, to: text, light: text}, 2);
  const trip = tripDir(o._[0]);
  await (o.save ? save(trip, o.save, o._[1], o) : tryOut(trip, o._.slice(1)));
});
