// Prepares photos and short clips for the film: crop, size, colours, speed and motion blur.
// Finished pieces stay in work/film, so a change in one scene never prepares the others again.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {clamp, fail, hash, range, round} from './core.mjs';
import {cutForeground, levelAlpha, pixels, sticker, trim, visibleBox} from './cut.mjs';
import {TAG709, clipEncoder, ffmpegInfo, make, normalColours} from './ffmpeg.mjs';
import {FPS, infoOf, noteOf, sourceOf} from './film.mjs';
import {openPicture, sharp} from './pictures.mjs';
import {placeText, textLimit} from './timeline.mjs';

const VERSION = 1; // raise it when pieces have to be prepared again
const LOOK = 'eq=contrast=1.04:saturation=1.1';
const even = (x) => Math.floor(x / 2) * 2;

const running = new Map();
/** Prepares a file only once, even when several scenes ask for it at the same moment. Returns its name. */
const once = async (target, prepare) => {
  if (!running.has(target))
    running.set(
      target,
      (async () => {
        if (fs.existsSync(target)) return;
        const draft = path.join(path.dirname(target), `draft-${path.basename(target)}`);
        await prepare(draft);
        fs.renameSync(draft, target);
      })(),
    );
  await running.get(target);
  return path.basename(target);
};
const key = (file, ...parts) => {
  const {size, mtimeMs} = fs.statSync(file);
  return hash(VERSION, path.basename(file), size, Math.round(mtimeMs), ...parts);
};

/** The largest crop with the given shape that keeps the main thing near the middle: [left, top, width, height]. */
const cropFor = (w, h, ratio, [cx, cy], zoom) => {
  const [cw, ch] = (w / h < ratio ? [w, w / ratio] : [h * ratio, h]).map((x) => x / zoom);
  return [clamp((w * cx) / 100 - cw / 2, 0, w - cw), clamp((h * cy) / 100 - ch * 0.42, 0, h - ch), cw, ch];
};

/** One frame of a video as a picture file. */
const grabFrame = async (file, info, second, target) => {
  const {before, filter, cwd} = await normalColours(info.hdr);
  await make(
    [
      ...before,
      '-ss',
      clamp(second, 0, info.length - 0.15),
      '-i',
      path.resolve(file),
      '-frames:v',
      1,
      '-vf',
      `${filter},scale=in_color_matrix=bt709:out_range=pc,format=rgb24`,
      path.resolve(target),
    ],
    {cwd},
  );
  if (!fs.existsSync(target)) fail(`${path.basename(file)} has no picture at ${second} s`);
};

/**
 * Prepares one shot in the given shape and width.
 * times: which second of the source every frame shows, only for moving clips. whole: no crop. mask: cut the person out later.
 */
export const prepare = async (film, item, ratio, wanted, {times, mask, whole} = {}) => {
  const file = sourceOf(film, item.shot);
  const info = await infoOf(file);
  const turn = (((item.rotate ?? 0) % 360) + 360) % 360;
  if (turn % 90) fail(`${item.shot}: rotate has to be 90, 180 or 270 (clockwise)`);
  const [w, h] = turn % 180 ? [info.height, info.width] : [info.width, info.height];
  const centre = item.center ?? noteOf(film, item.shot).center ?? [50, 45];
  const [x, y, cw, ch] = whole ? [0, 0, w, h] : cropFor(w, h, ratio, centre, Number(item.zoom ?? 1));
  const width = even(wanted);
  const height = even((width * ch) / cw);
  const inside = [clamp((((w * centre[0]) / 100 - x) / cw) * 100, 0, 100), clamp((((h * centre[1]) / 100 - y) / ch) * 100, 0, 100)].map((v) => round(v, 1));
  const look = item.filter ?? film.edit.filter;
  const out = {width, height, center: inside};

  if (info.type === 'photo' || 'still' in item) {
    if (width > cw * 1.6) film.warnings.add(`${item.shot}: the crop is only ${Math.round(cw)} pixels wide, it will look soft`);
    const target = path.join(film.cache, `${key(file, 'photo', x, y, cw, ch, width, item.still, look, turn)}.jpg`);
    const src = await once(target, async (draft) => {
      const temporary = [];
      let picture;
      if (info.type === 'video') {
        temporary.push(`${draft}.png`);
        await grabFrame(file, info, Number(item.still), temporary[0]);
        picture = sharp(temporary[0]);
      } else picture = await openPicture(file);
      if (turn) {
        const {data, info: raw} = await picture.rotate(turn).removeAlpha().raw().toBuffer({resolveWithObject: true});
        picture = sharp(data, {raw: {width: raw.width, height: raw.height, channels: raw.channels}});
      }
      const [left, top] = [Math.round(x), Math.round(y)];
      picture = picture
        .extract({left, top, width: Math.min(w - left, Math.round(cw)), height: Math.min(h - top, Math.round(ch))})
        .resize(width, height, {fit: 'fill'})
        .flatten({background: '#fff'});
      if (width > cw) picture = picture.sharpen({sigma: 0.8, m1: 0.3, m2: 1});
      if (look) {
        temporary.push(`${draft}.in.png`);
        await picture.png({compressionLevel: 1}).toFile(temporary.at(-1));
        await make(['-i', temporary.at(-1), '-frames:v', 1, '-vf', look, '-q:v', 2, draft]);
      } else await picture.jpeg({quality: 93, chromaSubsampling: '4:4:4'}).toFile(draft);
      for (const f of temporary) fs.rmSync(f, {force: true});
    });
    const media = {...out, type: 'photo', src};
    if (mask) film.masks.add(media); // only here: the same photo in another scene stays whole
    return media;
  }

  if (width > cw * 2.4) film.warnings.add(`${item.shot}: this video is too small for such a tall crop, better use it in split or with frame`);
  const target = path.join(
    film.cache,
    `${key(
      file,
      'video',
      x,
      y,
      cw,
      ch,
      width,
      times.map((t) => round(t, 3)),
      look,
      turn,
    )}.mp4`,
  );
  return {
    ...out,
    type: 'video',
    src: await once(target, (draft) => cutClip({file, info, times, crop: [x, y, cw, ch], size: [width, height], turn, look, draft, name: item.shot})),
  };
};

/** Cuts a clip whose every frame shows exactly the wanted second of the source. Fast movement is blurred like in a real camera. */
const cutClip = async ({file, info, times, crop: [x, y, cw, ch], size: [width, height], turn, look, draft, name}) => {
  let rate = Math.min(120, info.fps > 33 ? info.fps : FPS);
  const steps = range(times.length - 1).map((i) => Math.abs(times[i + 1] - times[i]));
  const slow = rate < 50 && Math.min(...steps.filter((d) => d > 0), 1 / FPS) * rate < 0.8;
  if (slow) rate = 60; // slow motion needs frames that the camera did not record
  const from = Math.max(0, Math.min(...times) - 0.15);
  const to = Math.min(info.length, Math.max(...times) + 0.15);
  const colours = await normalColours(info.hdr);
  const filters = [
    colours.filter,
    `fps=${rate}`,
    ...(slow ? ['minterpolate=fps=60:mi_mode=mci:mc_mode=aobmc:me_mode=bidir:vsbmc=1'] : []),
    ...(turn ? [{90: 'transpose=1', 180: 'hflip,vflip', 270: 'transpose=2'}[turn]] : []),
    `crop=${even(Math.round(cw))}:${even(Math.round(ch))}:${Math.round(x)}:${Math.round(y)}`,
    `scale=${width}:${height}:flags=lanczos`,
    look ?? LOOK,
    ...(width > cw * 1.1 ? ['cas=0.45'] : []),
    'format=yuv420p',
  ];
  const moves = steps.length ? steps.map((d) => d * rate) : [1];
  moves.push(moves.at(-1));
  const blurOf = (move) => (move > (rate < 50 ? 1.7 : 2.6) ? ([2, 3, 4, 6, 8, 12].find((s) => move <= s + 0.5) ?? 12) : 1);
  const bytes = (width * height * 3) / 2;
  const folder = fs.mkdtempSync(path.join(path.dirname(draft), 'raw-'));
  const raw = new Map();
  try {
    for (const blur of new Set(moves.map(blurOf))) {
      const part = path.join(folder, `${blur}.yuv`);
      await make(
        [
          ...colours.before,
          '-ss',
          from.toFixed(4),
          '-t',
          (to - from).toFixed(4),
          '-i',
          path.resolve(file),
          '-an',
          '-vf',
          [...filters, ...(blur > 1 ? [`tmix=frames=${blur}`] : [])].join(','),
          '-f',
          'rawvideo',
          path.resolve(part),
        ],
        {cwd: colours.cwd},
      );
      raw.set(blur, {file: fs.openSync(part, 'r'), frames: Math.floor(fs.statSync(part).size / bytes)});
    }
    await encodeFrames(draft, [width, height], times.length, (i, buffer) => {
      const blur = blurOf(moves[i]);
      const source = raw.get(blur);
      if (source.frames < 1) fail(`${name}: the video has nothing at ${times[i].toFixed(1)} s`);
      const frame = clamp(Math.round((times[i] - from) * rate) + (blur > 1 ? Math.floor(blur / 2) : 0), 0, source.frames - 1);
      fs.readSync(source.file, buffer, 0, bytes, frame * bytes);
    });
  } finally {
    for (const r of raw.values()) fs.closeSync(r.file);
    fs.rmSync(folder, {recursive: true, force: true});
  }
};

/** Writes an H.264 file from raw frames. fill(i, buffer) puts frame i into the buffer. */
export const encodeFrames = async (target, [width, height], count, fill) => {
  const {program} = await ffmpegInfo();
  const args = [
    '-v',
    'error',
    '-y',
    '-f',
    'rawvideo',
    '-pix_fmt',
    'yuv420p',
    '-s',
    `${width}x${height}`,
    '-r',
    FPS,
    '-i',
    '-',
    '-vf',
    TAG709,
    ...(await clipEncoder(width, height)),
    target,
  ];
  const child = spawn(program, args.map(String), {stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true});
  let problem = '';
  child.stderr.on('data', (d) => (problem += d));
  child.stdin.on('error', () => undefined); // the reason is in stderr
  const done = new Promise((resolve, reject) => child.on('error', reject).on('close', resolve));
  for (let i = 0; i < count && child.exitCode === null; i++) {
    const buffer = Buffer.allocUnsafe((width * height * 3) / 2);
    fill(i, buffer);
    if (!child.stdin.write(buffer)) await Promise.race([new Promise((r) => child.stdin.once('drain', r)), done]);
  }
  child.stdin.end();
  if (await done) fail(`A clip could not be saved: ${problem.slice(-600)}`);
};

const SPEEDS = {even: () => 1, brake: (p) => 1 + 4.5 * (1 - p) ** 3, launch: (p) => 1 + 4.5 * p ** 3, wave: (p) => 1 + 5 * Math.abs(2 * p - 1) ** 3};

/** Which second of the source video every frame of a scene shows, including the frames under the transitions. */
export const sourceTimes = async (film, item, s) => {
  const info = await infoOf(sourceOf(film, item.shot));
  const last = info.length - 1.5 / Math.max(24, info.fps);
  const {length: L, lead, tail} = s;
  const ramp = SPEEDS[item.ramp ?? 'even'];
  const parts = range(L).map((i) => ramp((i + 0.5) / L));
  const total = parts.reduce((a, b) => a + b, 0) / FPS;
  let {from, to, speed} = item;
  if (from !== undefined && to !== undefined && speed === undefined) speed = (Number(to) - Number(from)) / total;
  speed = Number(speed ?? 1);
  if (speed < 0.3 || speed > 12) film.warnings.add(`Scene ${s.i}, ${item.shot}: the speed comes out as ${round(speed, 1)}, check from and to`);
  if (from === undefined && to !== undefined) from = Number(to) - total * speed;
  from = Number(from ?? noteOf(film, item.shot).from ?? 0);
  let t = [from];
  for (const p of parts) t.push(t.at(-1) + (p * speed) / FPS);
  if (t.at(-1) > last + 0.12 && item.trick !== 'boomerang')
    film.warnings.add(
      `Scene ${s.i}, ${item.shot}: the video ends at ${round(last, 1)} s, but the scene wants it until ${round(t.at(-1), 1)} s, the end will stand still`,
    );
  let before = range(lead).map((j) => from - ((lead - j) * parts[0] * speed) / FPS);
  let after = range(tail).map((j) => t.at(-1) + (j * parts.at(-1) * speed) / FPS);
  t.pop();
  if (item.trick === 'boomerang') {
    const there = range(Math.max(6, Math.round(Number(item.span ?? 0.7) * FPS))).map((j) => from + (j * speed) / FPS);
    const loop = [...there, ...there.slice(1, -1).reverse()];
    t = range(L).map((j) => loop[j % loop.length]);
    after = range(tail).map((j) => loop[(L + j) % loop.length]);
  } else if (item.trick === 'stutter') {
    const piece = Math.max(3, Math.floor(L / 8)); // a short piece three times, then it goes on
    t = range(L).map((j) => (j < 3 * piece ? t[j % piece] : t[Math.min(L - 1, j - 2 * piece)]));
  } else if (item.trick === 'freeze') {
    const still = Math.round(L * Number(item.hold ?? 0.45));
    t = range(L).map((j) => t[Math.min(j, L - still)]);
    after = range(tail).map(() => t.at(-1));
  } else if (item.trick === 'reverse') {
    t = t.reverse();
    before = range(lead).map((j) => t[0] + ((lead - j) * speed) / FPS);
    after = range(tail).map((j) => t.at(-1) - (j * speed) / FPS);
  }
  return {times: [...before, ...t, ...after].map((x) => clamp(x, 0, last)), from, speed};
};

/** Turns cut-out people from work/people into stickers with a white edge. */
export const crewStickers = async (film, crew, height = 760, keep = 100) =>
  Promise.all(
    (crew ?? []).map(async (member) => {
      const m = typeof member === 'string' ? {file: member} : {...member};
      const name = m.file ?? fail('Every person in crew needs a file');
      const file =
        [path.join(film.work, 'people', name), path.join(film.work, 'people', `${name}.png`), path.join(film.trip, name)].find((f) => fs.existsSync(f)) ??
        fail(`There is no cut-out person ${name} in ${path.join(film.work, 'people')}`);
      const edge = Math.round(14 * (height / 760) ** 0.6);
      const target = path.join(film.cache, `${key(file, 'crew', height, keep)}.png`);
      const src = await once(target, async (draft) => {
        let picture = await trim(await levelAlpha(file, 0.38, 0.72));
        if (keep < 100) {
          const {width, height: full} = await sharp(picture).metadata();
          picture = await trim(
            await sharp(picture)
              .extract({left: 0, top: 0, width, height: Math.round((full * keep) / 100)})
              .png()
              .toBuffer(),
          );
        }
        picture = await sharp(picture).resize({height}).png().toBuffer();
        await sharp(await sticker(picture, edge, (edge * 5) / 14, 0.14)).toFile(draft);
      });
      const size = await sharp(target).metadata();
      const out = {src, width: size.width, height: size.height};
      if (m.name) out.name = m.name;
      if (m.height) out.tall = m.height;
      // both are given in percent of the person without the white edge, the drawing part counts from 0 to 1 and with the edge
      const inside = (percent, full) => round(((percent / 100) * (full - 2 * edge) + edge) / full, 4);
      if (m.seat) out.seat = [inside(m.seat[0], size.width), inside(m.seat[1], size.height)];
      if (m.head) out.head = [inside(m.head[0], size.width), m.head[1] / 100];
      return out;
    }),
  );

/** Cuts people out of prepared photos for texts behind them, depth, the figure transition and stickers. */
export const cutMasks = async (film, scenes) => {
  const base = (src) => path.join(film.cache, path.parse(src).name);
  const missing = [...new Set([...film.masks].map((m) => m.src))].filter((src) => !fs.existsSync(`${base(src)}-mask.png`));
  if (missing.length && !(await cutForeground(missing.map((src) => ({from: path.join(film.cache, src), to: `${base(src)}-mask.png`})))))
    film.warnings.add(
      'People cannot be cut out on this computer yet (node tools/setup.mjs --people): a word behind a person stands in front, the other effects that need it are left out',
    );
  for (const scene of scenes)
    for (const m of scene.media) {
      if (!film.masks.has(m)) continue;
      const file = `${base(m.src)}-mask.png`;
      const small = fs.existsSync(file) ? await pixels(await sharp(file).resize(200, 200, {fit: 'inside'}).png().toBuffer()) : null;
      const box = small && visibleBox(small, 127);
      if (!box) {
        if (small) film.warnings.add(`Scene ${scene.i}: nothing in the photo can be cut out, the picture stays whole`);
        if (scene.textBehind) {
          const s = film.scenes[scene.i];
          scene.texts.push(placeText(film, s, {text: scene.textBehind, style: 'big', y: scene.textY ?? 18}, textLimit(s)));
        }
        delete scene.textBehind;
        delete scene.depth;
        continue;
      }
      let covered = 0;
      for (let i = 3; i < small.data.length; i += 4) if (small.data[i] > 127) covered++;
      const part = Math.round((100 * covered) / (small.width * small.height));
      if (part < 5 || part > 72) film.warnings.add(`Scene ${scene.i}: the cut-out covers ${part} % of the picture, check that it looks good`);
      m.box = [box.left / small.width, box.top / small.height, (box.left + box.width) / small.width, (box.top + box.height) / small.height].map((v) =>
        Math.round(100 * v),
      );
      m.mask = path.basename(file);
      if (scene.type === 'sticker') {
        const target = `${base(m.src)}-sticker.png`;
        if (!fs.existsSync(target))
          await sharp(
            await sticker(
              await sharp(await trim(file))
                .resize(1100, 1500, {fit: 'inside', withoutEnlargement: true})
                .png()
                .toBuffer(),
              26,
              9,
              0.12,
            ),
          ).toFile(target);
        const size = await sharp(target).metadata();
        Object.assign(m, {sticker: path.basename(target), width: size.width, height: size.height});
      }
    }
};
