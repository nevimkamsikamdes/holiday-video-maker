// A small holiday made of drawings, from the first photo to the finished film.
// It shows what the tools can do and proves that everything works on this computer. No real photo is needed.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {importTrip} from './import.mjs';
import {ROOT, fail, list, options, show, start} from './lib/core.mjs';
import {PEOPLE, drawPerson, drawPhoto} from './lib/drawings.mjs';
import {make} from './lib/ffmpeg.mjs';
import {sharp} from './lib/pictures.mjs';
import {findSound} from './lib/sounds.mjs';
import {makeSong} from './music.mjs';
import {merge, prepare} from './preview.mjs';

const HELP = `Makes a film out of a drawn holiday, about 40 seconds long, to see whether everything works.

  node tools/demo.mjs            the whole film, saved into finished
  node tools/demo.mjs --plan     only the drawings and the plan of the film, takes a few seconds`;

const PLACES = {
  lisbon: [38.711, -9.137, '+01:00'],
  madeira: [32.651, -16.908, '+01:00'],
  zermatt: [46.021, 7.749, '+02:00'],
  venice: [45.438, 12.336, '+02:00'],
};
// time, place, what is on it, width, height, people, where they stand
const PHOTOS = [
  ['2026-07-04T10:05:00', 'lisbon', 'city', 2000, 1500, ['mia', 'ben', 'zoe', 'leo'], 0.62],
  ['2026-07-04T20:40:00', 'lisbon', 'sunset', 1500, 2000, ['zoe'], 0.3],
  ['2026-07-05T11:10:00', 'madeira', 'beach', 2000, 1500, ['ben', 'mia'], 0.4],
  ['2026-07-05T21:02:00', 'madeira', 'sunset', 1500, 2000, ['mia', 'leo'], 0.5],
  ['2026-07-06T09:30:00', 'madeira', 'balloons', 2000, 1500, ['leo'], 0.45],
  ['2026-07-07T09:45:00', 'zermatt', 'mountains', 2000, 1500, ['zoe', 'leo', 'mia'], 0.5],
  ['2026-07-07T10:20:00', 'zermatt', 'mountains', 1500, 2000, ['ben'], 0.6],
  ['2026-07-07T21:50:00', 'zermatt', 'camp', 1500, 2000, ['ben', 'zoe'], 0.5],
  ['2026-07-08T19:15:00', 'venice', 'sunset', 2000, 1500, ['mia', 'ben', 'zoe', 'leo'], 0.35],
  ['2026-07-08T22:30:00', 'venice', 'city', 1500, 2000, ['zoe', 'leo'], 0.45],
];
// time in UTC, place, drawing and its size, size of the video, how the camera moves over the drawing (p goes from 0 to 1)
const VIDEOS = [
  ['2026-07-05T10:20:00Z', 'madeira', 'beach', [3000, 1920], [1080, 1920], (p) => [`(iw-ow)*${p}`, 0]],
  ['2026-07-06T08:40:00Z', 'madeira', 'balloons', [1920, 2200], [1920, 1080], (p) => [0, `(ih-oh)*(1-${p})`]],
  ['2026-07-08T20:10:00Z', 'venice', 'city', [3600, 1920], [1080, 1920], (p) => [`(iw-ow)*(0.25*${p}+0.75*pow(${p},9))`, 0]],
];
const SECONDS = 6;

const degrees = (x) => {
  const minutes = Math.abs(x) * 60;
  return `${Math.floor(minutes / 60)}/1 ${Math.floor(minutes % 60)}/1 ${Math.round((minutes % 1) * 6000)}/100`;
};
const drawEverything = async (dir) => {
  for (const [i, [time, place, view, w, h, names, x]] of PHOTOS.entries()) {
    const [lat, lon, zone] = PLACES[place];
    const exif = {
      IFD0: {Make: 'Pencil', Model: 'Drawing'},
      IFD2: {DateTimeOriginal: time.replace(/-/g, ':').replace('T', ' '), OffsetTimeOriginal: zone},
      IFD3: {GPSLatitudeRef: lat < 0 ? 'S' : 'N', GPSLatitude: degrees(lat), GPSLongitudeRef: lon < 0 ? 'W' : 'E', GPSLongitude: degrees(lon)},
    };
    await sharp(drawPhoto(view, w, h, names, x))
      .flatten({background: '#fff'})
      .withExif(exif)
      .jpeg({quality: 90})
      .toFile(path.join(dir, `drawing-${i + 1}.jpg`));
  }
  for (const [i, [time, place, view, [w, h], [vw, vh], move]] of VIDEOS.entries()) {
    const picture = path.join(dir, 'wide.png');
    await sharp(drawPhoto(view, w, h))
      .png()
      .toFile(picture);
    const [lat, lon] = PLACES[place];
    const sign = (v, digits) =>
      `${v < 0 ? '-' : '+'}${Math.abs(v)
        .toFixed(3)
        .padStart(digits + 4, '0')}`;
    const [x, y] = move(`(t/${SECONDS})`);
    await make([
      '-loop',
      1,
      '-framerate',
      30,
      '-i',
      picture,
      '-i',
      findSound('sea', dir).file,
      '-t',
      SECONDS,
      '-vf',
      `crop=${vw}:${vh}:x='${x}':y='${y}',format=yuv420p`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      18,
      '-c:a',
      'aac',
      '-metadata',
      `creation_time=${time}`,
      '-metadata',
      `location=${sign(lat, 2)}${sign(lon, 3)}/`,
      path.join(dir, `drawing-${i + 1}.mov`),
    ]);
    fs.rmSync(picture);
  }
};

await start(import.meta.url, async () => {
  const o = options(HELP, {plan: {type: 'boolean'}}, 0);
  const trip = path.join(ROOT, 'trips', 'demo');
  const work = path.join(trip, 'work');
  if (!list(path.join(trip, 'originals')).length) {
    console.log('Drawing a holiday …');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'drawn-holiday-'));
    await drawEverything(dir);
    await importTrip('demo', {from: dir});
    fs.rmSync(dir, {recursive: true});
  }
  await prepare(trip);
  const shots = JSON.parse(fs.readFileSync(path.join(work, 'shots.json'), 'utf8')).shots;
  // in a real trip the helpers look at the sheets and write these notes
  fs.writeFileSync(
    path.join(work, 'notes', 'all-01.jsonl'),
    shots
      .map((s) => JSON.stringify({id: s.id, stars: 4, kind: 'place', what: 'a drawing', center: [50, 60], ...(s.type === 'video' ? {from: 1, to: 5} : {})}))
      .join('\n') + '\n',
  );
  merge(trip);
  fs.mkdirSync(path.join(work, 'people'), {recursive: true});
  for (const [name, look] of Object.entries(PEOPLE))
    await sharp(drawPerson(look))
      .png()
      .toFile(path.join(work, 'people', `${name}.png`));
  console.log(`song: ${show(makeSong(trip, {mood: 'sunny', seconds: 60}).file)}`);
  const edit = path.join(work, 'edit-demo.json');
  fs.copyFileSync(path.join(ROOT, 'docs', 'example.json'), edit);

  let n = 1;
  while (fs.existsSync(path.join(ROOT, 'finished', `demo-${n}.mp4`))) n++;
  const args = [path.join(ROOT, 'tools', 'build.mjs'), edit, ...(o.plan ? ['--plan'] : [path.join(ROOT, 'finished', `demo-${n}.mp4`)])];
  if (spawnSync(process.execPath, args, {stdio: 'inherit'}).status) fail('The film was not finished, the reason is above.');
});
