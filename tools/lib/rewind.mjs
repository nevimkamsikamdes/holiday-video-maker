// The scene "rewind": the whole film runs back like a video cassette. The picture is taken from the film drawn so far,
// the sound from its music: it brakes, the tape chatters backwards and clicks.
import fs from 'node:fs';
import path from 'node:path';
import {clamp, fail, pool, range} from './core.mjs';
import {make} from './ffmpeg.mjs';
import {FPS} from './film.mjs';
import {encodeFrames} from './media.mjs';
import {mix, noise, random, tone} from './synth.mjs';

export const BRAKE = 0.45; // seconds before the film stands still and starts to run back
const RATE = 48000;

/** Which moments of the film flash by, from the last to the first: {from, to, weight, scene} in seconds of the film. */
export const rewindMoments = (film, s) => {
  const limit = (film.marks[s.i] - s.lead - 1) / FPS;
  let wanted = s.spec.moments;
  if (!wanted) {
    // nothing chosen: longer scenes, spread evenly
    const long = range(s.i).filter((i) => film.scenes[i].length >= 1.3 * FPS);
    if (!long.length) fail(`Scene ${s.i}: rewind needs some film before it`);
    const count = Math.min(long.length, Math.max(4, Math.round(s.length / 7) - 3));
    wanted = range(count).map((j) => ({scene: long[Math.round((j * (long.length - 1)) / Math.max(1, count - 1))], weight: j && j < count - 1 ? 0.2 : 0.6}));
  }
  return wanted
    .map((w) => {
      const m = typeof w === 'object' ? w : {scene: w};
      const i = m.shot ? film.scenes.findIndex((x) => x.media.some((y) => y.shot === m.shot)) : film.where(m.scene, 'rewind');
      if (!(i >= 0 && i < s.i)) fail(`rewind: ${JSON.stringify(w)} is not in the film before scene ${s.i}`);
      const {start, end} = film.scenes[i];
      const usual = Math.min(1.2, (end - start) * 0.8);
      const from = Number(m.from ?? Math.max(0, (end - start) * 0.55 - usual / 2));
      const to = Number(m.to ?? from + usual);
      return {from: clamp(start + from, 0, limit - 0.1), to: Math.min(limit, start + to), weight: Number(m.weight ?? 0.2), scene: i};
    })
    .reverse();
};

/** Second of the film for every frame of the scene. The first `still` frames stand. */
export const rewindFrames = (moments, n, still) => {
  const all = moments.reduce((a, m) => a + m.weight, 0);
  const edges = [still];
  let sum = 0;
  for (const m of moments) edges.push(still + Math.round(((n - still) * (sum += m.weight)) / all));
  const times = range(still).map(() => moments[0].to);
  const group = range(still).map(() => 0);
  moments.forEach((m, k) => {
    const count = edges[k + 1] - edges[k];
    for (const j of range(count)) times.push(m.to - ((m.to - m.from) * (j + 0.5)) / count);
    for (let j = 0; j < count; j++) group.push(k);
  });
  return {times, group, edges};
};

/** Puts the clip together from frames of the film that is already drawn. */
export const rewindClip = async (film, picture, {times, group}, target) => {
  const {width, height} = film;
  const bytes = (width * height * 3) / 2;
  const frames = times.map((t) => Math.round(t * FPS));
  const folder = fs.mkdtempSync(path.join(film.cache, 'raw-'));
  const parts = [];
  try {
    await pool(3, [...new Set(group)], async (k) => {
      const mine = frames.filter((_, i) => group[i] === k);
      const [from, to] = [Math.min(...mine), Math.max(...mine)];
      const speed = (to - from) / Math.max(1, mine.length - 1);
      const raw = path.join(folder, `${k}.yuv`);
      await make([
        '-ss',
        (Math.max(0, from - 0.5) / FPS).toFixed(4),
        '-i',
        picture,
        '-an',
        '-frames:v',
        to - from + 1,
        '-vf',
        `format=yuv420p${speed > 2.5 ? ',tmix=frames=3' : ''}`,
        '-f',
        'rawvideo',
        raw,
      ]);
      parts[k] = {from, file: fs.openSync(raw, 'r'), count: Math.floor(fs.statSync(raw).size / bytes)};
    });
    await encodeFrames(target, [width, height], frames.length, (i, buffer) => {
      const part = parts[group[i]];
      fs.readSync(part.file, buffer, 0, bytes, clamp(frames[i] - part.from, 0, part.count - 1) * bytes);
    });
  } finally {
    for (const p of parts) if (p) fs.closeSync(p.file);
    fs.rmSync(folder, {recursive: true, force: true});
  }
};

/** Replaces a part of the mixed sound (32-bit WAV) with braking, chatter and clicks. */
export const rewindSound = async (film, mixed, s) => {
  const {moments, ends} = s.rewind;
  const raw = path.join(film.cache, 'rewind.f32');
  await make(['-i', mixed, '-t', (s.end + 1).toFixed(3), '-f', 'f32le', '-ac', 2, '-ar', RATE, raw]);
  const bytes = fs.readFileSync(raw);
  const music = new Float32Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 4));
  const last = music.length / 2 - 2;
  const n = Math.floor((s.end - s.start) * RATE);
  const out = new Float32Array(2 * n);
  const read = (x, side) => {
    const p = clamp(x, 0, last);
    const a = Math.floor(p);
    return music[2 * a + side] * (1 - (p - a)) + music[2 * a + 2 + side] * (p - a);
  };
  const brake = Math.floor(BRAKE * RATE);
  let x = s.start * RATE;
  for (let i = 0; i < brake; i++) {
    x += (1 - i / brake) ** 1.15; // the tape stops, the music slides down
    const loud = Math.min(1, (brake - i) / (0.06 * RATE));
    for (const side of [0, 1]) out[2 * i + side] = read(x, side) * loud;
  }
  const total = (n - brake) / RATE;
  const rnd = random(5);
  const low = [0, 0, 0, 0];
  const high = [0, 0];
  let [phase, hiss, k] = [0, 0, 0];
  x = moments[0].to * RATE;
  for (let i = brake; i < n; i++) {
    const q = (i - brake) / RATE;
    const motor = Math.min(1, q / 0.9) * Math.min(1, Math.max(0, total - q) / 0.8);
    if (k < moments.length - 1 && i / RATE >= ends[k]) x = moments[++k].to * RATE;
    x -= 1.15 + 2.5 * motor;
    const [from, to] = [Math.floor((k ? ends[k - 1] : BRAKE) * RATE), Math.floor(ends[k] * RATE)];
    const edge = Math.min(1, (i - from) / 288, Math.max(0, to - i) / 288);
    phase += (2 * Math.PI * (60 + 125 * motor)) / RATE;
    hiss += 0.5 * (rnd() * 2 - 1 - hiss);
    const hum = (Math.sin(phase) * 0.5 + Math.sin(2 * phase) * 0.32 + Math.sin(3 * phase) * 0.2) * 0.05 * (0.35 + 0.65 * motor) + hiss * 0.022 * motor;
    const close = Math.min(1, (n - i) / (0.05 * RATE));
    for (const side of [0, 1]) {
      // a tape has neither treble nor bass
      low[side] += 0.42 * (read(x, side) * edge - low[side]);
      low[2 + side] += 0.45 * (low[side] - low[2 + side]);
      high[side] += 0.035 * (low[2 + side] - high[side]);
      out[2 * i + side] = ((low[2 + side] - high[side]) * 0.95 + hum) * close;
    }
  }
  const click = mix(
    tone(
      0.13,
      (t) => 62 + 120 * Math.exp(-t * 9),
      (t) => 0.75 * Math.exp(-t * 6),
    ),
    noise(
      0.03,
      () => 2100,
      0.6,
      (t) => 0.55 * Math.exp(-t * 7),
      71,
    ),
    [
      noise(
        0.02,
        () => 3300,
        0.6,
        (t) => 0.35 * Math.exp(-t * 7),
        72,
      ),
      0.035,
    ],
  );
  for (const [at, loud] of [
    [Math.floor((BRAKE - 0.05) * RATE), 0.5],
    [n - click.length - 1, 0.62],
  ])
    click.forEach((c, i) => {
      if (at + i >= 0 && at + i < n) for (const side of [0, 1]) out[2 * (at + i) + side] += c * loud;
    });
  fs.writeFileSync(raw, Buffer.from(out.buffer));
  const changed = mixed.replace(/\.wav$/, '-rewind.wav');
  const graph = `[0:a]volume=0:enable='between(t,${s.start.toFixed(4)},${s.end.toFixed(4)})'[a];[1:a]adelay=${Math.round(s.start * RATE)}S:all=1[b];[a][b]amix=inputs=2:normalize=0:duration=first[out]`;
  await make(['-i', mixed, '-f', 'f32le', '-ar', RATE, '-ac', 2, '-i', raw, '-filter_complex', graph, '-map', '[out]', '-c:a', 'pcm_f32le', changed]);
  fs.rmSync(raw);
  fs.renameSync(changed, mixed);
};
