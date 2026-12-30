// Makes the film from an edit list. Everything runs on this computer.
import fs from 'node:fs';
import path from 'node:path';
import {fail, options, pool, show, start, writeJson} from './lib/core.mjs';
import {frameCount, make} from './lib/ffmpeg.mjs';
import {checkEdit, collectHints} from './lib/check-edit.mjs';
import {FPS, openFilm} from './lib/film.mjs';
import {cutMasks} from './lib/media.mjs';
import {sharp} from './lib/pictures.mjs';
import {rewindClip} from './lib/rewind.mjs';
import {drawScene} from './lib/scenes.mjs';
import {mixSound} from './lib/sound.mjs';
import {random} from './lib/synth.mjs';
import {layOut, placeLayer, printPlan} from './lib/timeline.mjs';

const HELP = `Makes the film from an edit list (docs/EDITING.md describes the list).

  node tools/build.mjs trips/NAME/work/edit-short.json --plan                          checks the whole list, shows when every scene starts and whether the music is long enough, takes a second
  node tools/build.mjs trips/NAME/work/edit-short.json --part 5-12                     a quick look at scenes 5 to 12, saved as work/part.mp4
  node tools/build.mjs trips/NAME/work/edit-short.json finished/NAME-short-1.mp4       the whole film
  node tools/build.mjs trips/NAME/work/edit-short.json finished/NAME-short-2.mp4 --sound    keeps the picture from last time and only mixes the sound again

A finished film is never overwritten, a new version needs a new name. Never run two builds at the same time.`;

/** Four pictures with fine grain for the style "film". */
const makeGrain = async (film) => {
  for (const j of [0, 1, 2, 3]) {
    const file = path.join(film.cache, `grain${j}.png`);
    if (fs.existsSync(file)) continue;
    const [w, h] = [film.width / 2, film.height / 2];
    const rnd = random(j + 1);
    const data = Buffer.alloc(w * h);
    for (let i = 0; i < data.length; i++) data[i] = 128 + 58 * (rnd() + rnd() + rnd() - 1.5);
    await sharp(data, {raw: {width: w, height: h, channels: 1}})
      .blur(0.5)
      .png()
      .toFile(file);
  }
};

const build = async (film, target, part, onlySound) => {
  printPlan(film);
  const scenes = await pool(4, film.scenes, (s) => drawScene(film, s));
  if (!onlySound) await cutMasks(film, scenes);
  if (film.edit.style === 'film') await makeGrain(film);
  const timeline = {
    language: film.edit.language ?? 'en',
    words: film.edit.words,
    width: film.width,
    height: film.height,
    fps: FPS,
    length: film.length,
    style: film.edit.style ?? 'fun',
    colors: film.colors,
    scenes,
    layers: (film.edit.layers ?? []).map((l) => placeLayer(film, l)),
  };
  writeJson(path.join(film.work, part ? 'timeline-part.json' : `timeline${film.suffix}.json`), timeline);

  const picture = path.join(film.cache, part ? 'picture-part.mp4' : `picture${film.suffix}.mp4`);
  const [from, to] = part ? [film.marks[part[0]], film.marks[Math.min(film.scenes.length, part[1] + 1)] - 1] : [0, film.length - 1];
  const rewind = film.scenes.find((s) => s.rewind);
  const turn = rewind ? film.marks[rewind.i] - rewind.lead : 0;
  if (onlySound) {
    const n = fs.existsSync(picture) ? await frameCount(picture) : 0;
    if (n !== film.length) fail(`The picture from last time has ${n} frames, the edit list ${film.length}. Build the whole film, without --sound.`);
  } else if (!rewind || to < turn) await drawFilmLazily(film, timeline, picture, [from, to]);
  else {
    // the film that is already drawn runs back: first the beginning, then the clip from it, then the rest
    const pieces = [1, 2].map((x) => path.join(film.cache, `picture${film.suffix}-piece${x}.mp4`));
    if (!part) await drawFilmLazily(film, timeline, pieces[0], [0, turn - 1]);
    if (!fs.existsSync(pieces[0]) || (await frameCount(pieces[0])) < Math.max(...rewind.rewind.times) * FPS)
      fail('A part with rewind needs the beginning of the film. Build the whole film once.');
    await rewindClip(film, pieces[0], rewind.rewind, path.join(film.cache, `rewind${film.suffix}.mp4`));
    if (part) await drawFilmLazily(film, timeline, picture, [from, to]);
    else {
      await drawFilmLazily(film, timeline, pieces[1], [turn, to]);
      const names = path.join(film.cache, 'pieces.txt');
      fs.writeFileSync(names, pieces.map((p) => `file '${path.basename(p)}'\n`).join(''));
      await make(['-f', 'concat', '-safe', 0, '-i', names, '-c', 'copy', picture]);
      const n = await frameCount(picture);
      if (n !== film.length) fail(`The joined picture has ${n} frames instead of ${film.length}`);
    }
  }
  const sound = path.join(film.cache, `sound${film.suffix}.wav`);
  await mixSound(film, sound);
  fs.mkdirSync(path.dirname(path.resolve(target)), {recursive: true});
  await make([
    '-i',
    picture,
    '-ss',
    (from / FPS).toFixed(4),
    '-t',
    ((to - from + 1) / FPS).toFixed(4),
    '-i',
    sound,
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '256k',
    '-map_metadata',
    -1,
    '-metadata',
    `title=${film.edit.title ?? ''}`,
    '-movflags',
    '+faststart',
    target,
  ]);
  for (const w of film.warnings) console.log(`CHECK: ${w}`);
  console.log(`done: ${show(path.resolve(target))}`);
};
// Remotion takes a second to load, --plan does not need it
const drawFilmLazily = async (...args) => (await import('./lib/render.mjs')).drawFilm(...args);

await start(import.meta.url, async () => {
  const o = options(HELP, {plan: {type: 'boolean'}, part: {type: 'string'}, sound: {type: 'boolean'}});
  const film = {...openFilm(o._[0]), masks: new Set()};
  await checkEdit(film);
  await layOut(film);
  await collectHints(film);
  if (o.plan) {
    printPlan(film);
    for (const w of film.warnings) console.log(`CHECK: ${w}`);
    return;
  }
  const part = o.part?.split('-').map(Number);
  if (part && (part.some((x) => !(x >= 0 && x < film.scenes.length)) || part[0] > (part[1] ?? part[0])))
    fail(`--part has to be like 5-12, the film has scenes 0 to ${film.scenes.length - 1}`);
  const target = part ? path.join(film.work, 'part.mp4') : (o._[1] ?? fail('Tell where the film should be saved, for example finished/greece-short-1.mp4'));
  if (!part && fs.existsSync(target)) fail(`${target} already exists. Films are not overwritten, use a new name.`);
  await build(film, target, part && [part[0], part[1] ?? part[0]], o.sound);
  process.exit(0); // the hidden browser sometimes keeps Node waiting
});
