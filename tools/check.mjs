// Checks a finished film: measures it and puts its frames on sheets, so that the director can see the result.
import fs from 'node:fs';
import path from 'node:path';
import {fail, list, options, pool, range, readJson, round, show, start} from './lib/core.mjs';
import {ffmpeg, graphFile, make, probe, videoFrame} from './lib/ffmpeg.mjs';
import {sheet} from './lib/pictures.mjs';

const HELP = `Checks a finished film. The sheets with its frames go into the given folder.

  node tools/check.mjs finished/NAME-1.mp4 trips/NAME/work/check                          two frames a second, length, loudness, black and frozen places
  node tools/check.mjs finished/NAME-1.mp4 trips/NAME/work/check --transitions trips/NAME/work/timeline-short.json     every transition in six frames
  node tools/check.mjs finished/NAME-1.mp4 trips/NAME/work/check --time 12-18             seconds 12 to 18, every second frame
  node tools/check.mjs finished/NAME-1.mp4 trips/NAME/work/check --frame 12.4             one frame as large as in the film, can be repeated

Use a folder of its own for every version of a film, for example work/check-short-2.`;

/** Saves the chosen frames of a film as small pictures. Returns their names in order. */
const grab = async (film, folder, width, filter, more = []) => {
  const dir = fs.mkdtempSync(path.join(folder, 'frames-'));
  const graph = path.join(dir, 'graph.txt');
  fs.writeFileSync(graph, `[0:v]${filter},scale=${width}:-2[v]`);
  await make([...more, '-i', film, ...(await graphFile(graph)), '-map', '[v]', '-fps_mode', 'passthrough', '-q:v', 3, path.join(dir, '%06d.jpg')]);
  return {
    dir,
    files: list(dir)
      .filter((f) => f.endsWith('.jpg'))
      .sort()
      .map((f) => path.join(dir, f)),
  };
};
/** An expression that is true for the given frames. ffmpeg allows only 100 levels in one, so it is built from groups in groups. */
const anyOf = (numbers) => {
  if (numbers.length <= 20) return numbers.map((n) => `eq(n,${n})`).join('+');
  const size = Math.ceil(numbers.length / 20);
  return range(Math.ceil(numbers.length / size))
    .map((i) => `(${anyOf(numbers.slice(i * size, (i + 1) * size))})`)
    .join('+');
};
const matches = (text, pattern) => [...text.matchAll(pattern)].map((m) => m.slice(1).map(Number));

const measure = async (film, seconds, fps) => {
  const light = 'scale=108:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-';
  const {stdout: levels, stderr} = await ffmpeg([
    ...['-i', film, '-vf', `blackdetect=d=0.25:pix_th=0.06,freezedetect=n=0.0008:d=0.7,${light}`],
    ...['-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'],
  ]);
  for (const [a, b] of matches(stderr, /black_start:([\d.]+) black_end:([\d.]+)/g)) console.log(`black from ${a.toFixed(1)} to ${b.toFixed(1)} s`);
  // up to three black frames between bright ones look like a flash, a fade gets dark slowly and is fine
  const bright = matches(levels, /YAVG=([\d.]+)/g).map(([y]) => y);
  const flashes = range(bright.length).filter((i) => bright[i] < 18 && bright[i - 1] > 30 && bright.slice(i + 1, i + 4).some((y) => y > 30));
  if (flashes.length)
    console.log(`MISTAKE: a flash of black at ${flashes.map((i) => (i / fps).toFixed(2)).join(', ')} s. Draw the film again under a new name`);
  const lasts = matches(stderr, /freeze_duration: ([\d.]+)/g);
  matches(stderr, /freeze_start: ([\d.]+)/g).forEach(([a], i) =>
    console.log(`the picture stands still from ${a.toFixed(1)} s for ${(lasts[i]?.[0] ?? seconds - a).toFixed(1)} s`),
  );
  const loud = matches(stderr, /I:\s+(-?[\d.]+) LUFS/g).at(-1);
  const peak = matches(stderr, /Peak:\s+(-?[\d.]+) dBFS/g).at(-1);
  if (!loud) return console.log('the film has no sound');
  console.log(`loudness ${loud[0]} LUFS (goal -14), peak ${peak?.[0] ?? '?'} dB (at most -1)`);
  // Claude cannot hear, but it can see holes in the sound as numbers
  const {stdout} = await ffmpeg([
    '-v',
    'error',
    '-i',
    film,
    '-vn',
    '-af',
    'aresample=48000,asetnsamples=n=24000,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-',
    '-f',
    'null',
    '-',
  ]);
  const halves = [...stdout.matchAll(/RMS_level=(\S+)/g)].map((m) => Math.max(-90, Number(m[1].replace('-inf', '-90')) || -90));
  const usual = halves.toSorted((a, b) => a - b)[Math.floor(halves.length / 2)];
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const quiet = [];
  halves.forEach((h, i) => {
    if (h >= usual - 11) return;
    if (quiet.at(-1)?.[1] === i) quiet.at(-1)[1]++;
    else quiet.push([i, i + 1]);
  });
  console.log(
    `usual loudness ${usual.toFixed(0)} dB; nearly silent: ${
      quiet
        .filter(([a, b]) => b - a > 1)
        .map(([a, b]) => `${a / 2} to ${b / 2} s (${mean(halves.slice(a, b)).toFixed(0)} dB)`)
        .join('; ') || 'nowhere'
    }`,
  );
  console.log(
    `every five seconds: ${range(Math.ceil(halves.length / 10))
      .map((i) => mean(halves.slice(i * 10, i * 10 + 10)).toFixed(0))
      .join(' ')}`,
  );
};

await start(import.meta.url, async () => {
  const o = options(HELP, {transitions: {type: 'string'}, time: {type: 'string'}, frame: {type: 'string', multiple: true}}, 2);
  const [film, folder] = o._;
  if (!fs.existsSync(film)) fail(`${film} does not exist`);
  fs.mkdirSync(folder, {recursive: true});
  const r = await probe(film, 'stream=codec_type,width,height,avg_frame_rate:format=duration,size');
  const v = r.streams.find((s) => s.codec_type === 'video') ?? fail('The file has no picture');
  const [a, b] = v.avg_frame_rate.split('/').map(Number);
  const fps = a / b;
  const seconds = Number(r.format.duration);
  const width = v.height > v.width ? 220 : 400;
  console.log(`${v.width} x ${v.height}, ${round(fps, 2)} frames a second, ${seconds.toFixed(1)} s, ${Math.round(r.format.size / 1e6)} MB`);

  if (o.frame) {
    for (const second of o.frame) {
      const file = path.join(folder, `frame-${second}.jpg`);
      fs.writeFileSync(file, (await videoFrame(film, second)) ?? fail(`The film has no picture at ${second} s`));
      console.log(show(path.resolve(file)));
    }
    return;
  }

  let [frames, labels, columns, perSheet, name] = [null, [], 8, 24, 'film'];
  if (o.time) {
    const [from, to] = o.time.split('-').map(Number);
    if (!(to > from)) fail('--time has to be like 12-18');
    frames = await grab(film, folder, width, "select='not(mod(n,2))'", ['-ss', from, '-t', to - from]);
    labels = frames.files.map((_, i) => (from + (2 * i) / fps).toFixed(2));
    [perSheet, name] = [40, 'part'];
  } else if (o.transitions) {
    const {scenes} = readJson(o.transitions);
    const wanted = [];
    let t = 0;
    for (const s of scenes) {
      const j = s.transition;
      if (j) {
        t -= j.n;
        for (const k of range(6)) wanted.push([t + Math.round(((j.n - 1) * k) / 5), `${s.i} ${j.type}`]);
      }
      t += s.n;
    }
    if (!wanted.length) fail('This film has no transitions');
    const numbers = [...new Set(wanted.map(([n]) => n))];
    frames = await grab(film, folder, width, `select='${anyOf(numbers)}'`);
    frames.files = wanted.map(([n]) => frames.files[numbers.indexOf(n)]);
    labels = wanted.map(([n, text]) => `${text} ${(n / fps).toFixed(2)}`);
    [columns, perSheet, name] = [12, 36, 'transitions'];
  } else {
    frames = await grab(film, folder, width, 'fps=2');
    labels = frames.files.map((_, i) => (i / 2 + 0.25).toFixed(1));
    await measure(film, seconds, fps);
  }
  for (const f of list(folder).filter((x) => new RegExp(`^${name}-\\d+\\.jpg$`).test(x))) fs.rmSync(path.join(folder, f)); // sheets of an older film
  const sheets = await pool(4, range(Math.ceil(labels.length / perSheet)), (i) => {
    const cells = labels.slice(i * perSheet, (i + 1) * perSheet).map((text, j) => ({text, picture: frames.files[i * perSheet + j]}));
    return sheet(cells, {
      columns,
      box: [width, Math.round((width * v.height) / v.width)],
      size: 17,
      gap: 6,
      out: path.join(folder, `${name}-${String(i + 1).padStart(2, '0')}.jpg`),
    });
  });
  fs.rmSync(frames.dir, {recursive: true});
  console.log(`sheets:\n${sheets.map((s) => `  ${show(path.resolve(s))}`).join('\n')}`);
});
