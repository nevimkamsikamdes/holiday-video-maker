// Finds tempo, beats, bars and the places where a song picks up. Uses nothing but ffmpeg and arithmetic.
import path from 'node:path';
import fs from 'node:fs';
import {fail, isSong, list, options, pool, range, readJson, round, start} from './lib/core.mjs';
import {lengthOf, samples} from './lib/ffmpeg.mjs';
import {JINGLES} from './lib/sounds.mjs';

const HELP = `Shows tempo, beats and the energy of a song.

  node tools/beats.mjs trips/2026-08-greece/music/song.mp3     map of one song, bar by bar
  node tools/beats.mjs trips/2026-08-greece/music              one line for every song in a folder
  node tools/beats.mjs imovie --min 60                         the same for the songs of iMovie on a Mac, only those that last at least 60 seconds

The film is cut to the beats automatically. The map helps to put the best shots where the song is strongest.
When the cuts are clearly off the beat, write the truth into song.beats.json next to the song: {"tempo": 120, "first": 0.35, "bar": 0}
(first: second of the first beat, bar: number of the beat that starts the first bar).`;

const RATE = 11025;
const STEP = 128;
const FPS = RATE / STEP; // steps per second
const sum = (a) => a.reduce((x, y) => x + y, 0);
const best = (items, score) => items.reduce((a, b) => (score(b) > score(a) ? b : a));

/** How suddenly the loudness rises in every step, compared with the average. */
const hits = async (file, filter) => {
  const x = await samples(file, {rate: RATE, filter});
  const e = [];
  for (let i = 0; i + STEP < x.length; i += STEP) {
    let s = 0;
    for (let j = i; j < i + STEP; j++) s += x[j] * x[j];
    e.push(Math.sqrt(s));
  }
  const d = range(Math.max(0, e.length - 1)).map((i) => Math.max(0, e[i + 1] - e[i]));
  const mean = sum(d) / Math.max(1, d.length) || 1;
  return d.map((v) => Math.min(v / mean, 12)); // one unusually loud beat must not outweigh the rest
};

const known = new Map();
/** Tempo, times of all beats, which beat starts a bar (0 to 3), the strength of every beat from 0 to 100 and when the music ends. */
export const analyse = (file) => {
  if (!known.has(file)) known.set(file, analyseSong(file));
  return known.get(file);
};
const analyseSong = async (file) => {
  const sound = await samples(file, {rate: RATE});
  const length = sound.length / RATE;
  const given = path.join(path.dirname(file), `${path.parse(file).name}.beats.json`);
  const {tempo, beats, bar} = fs.existsSync(given) ? countBeats(readJson(given), length) : await findBeats(file);
  const loud = beats.map((t) => {
    const part = sound.subarray(Math.floor(Math.max(0, t) * RATE), Math.floor((t + 60 / tempo) * RATE));
    let e = 0;
    for (const v of part) e += v * v;
    return part.length ? Math.sqrt(e / part.length) : 0;
  });
  const top = Math.max(...loud) || 1;
  const strength = loud.map((e) => Math.round((100 * e) / top));
  const end = beats[strength.findLastIndex((x) => x > 4)] + 120 / tempo; // silence at the end does not count as music
  return {tempo: round(tempo, 1), beats, bar, strength, length: round(Math.min(length, end || length), 2)};
};
const countBeats = ({tempo, first = 0, bar = 0}, length) => ({
  tempo,
  bar,
  beats: range(Math.floor(((length - first) * tempo) / 60) + 1).map((i) => round(first + (i * 60) / tempo, 3)),
});
const findBeats = async (file) => {
  const [low, middle, high] = await Promise.all(['lowpass=f=160', 'bandpass=f=900:width_type=o:w=2', 'highpass=f=2500'].map((f) => hits(file, f)));
  const n = Math.min(low.length, middle.length, high.length);
  if (n < FPS * 4) fail(`${path.basename(file)} is too short for music`);
  const s = range(n).map((i) => low[i] + 0.6 * middle[i] + 0.4 * high[i]);
  const mean = sum(s) / n;
  const u = s.slice(0, Math.floor(100 * FPS)).map((x) => x - mean);
  const longest = Math.min(Math.floor((8 * 60 * FPS) / 68) + 3, Math.floor(u.length / 2));
  const match = new Float64Array(longest + 1); // how much the song resembles itself after a given time
  for (let lag = 15; lag <= longest; lag++) {
    let m = 0;
    for (let i = lag; i < u.length; i++) m += u[i] * u[i - lag];
    match[lag] = m / (u.length - lag);
  }
  const at = (lag) => (Math.floor(lag) + 1 <= longest ? match[Math.floor(lag)] * (1 - (lag % 1)) + match[Math.floor(lag) + 1] * (lag % 1) : 0);
  // one beat, two beats, a bar and two bars have to fit at the same time
  const fit = (t) => (at((60 * FPS) / t) + 0.8 * at((120 * FPS) / t) + 1.4 * at((240 * FPS) / t) + 0.8 * at((480 * FPS) / t)) * (1 - Math.abs(t - 110) / 220);
  const rough = best(
    range(408).map((i) => 68 + i * 0.25),
    fit,
  );
  const tempo = best(
    range(61).map((i) => rough + (i - 30) * 0.02),
    (t) => at((240 * FPS) / t) + at((480 * FPS) / t),
  );
  const p = (60 * FPS) / tempo;
  const phase = best(range(Math.floor(p)), (o) => sum(range(Math.floor((n - o) / p)).map((j) => s[Math.floor(o + j * p)])));
  const beats = [];
  for (let x = phase; x < n; x += p) {
    // keeps the rhythm and gently follows the real beats
    const near = range(Math.min(n, Math.floor(x + p * 0.1) + 1) - Math.max(0, Math.floor(x - p * 0.1))).map((i) => i + Math.max(0, Math.floor(x - p * 0.1)));
    const j = near.length ? best(near, (i) => s[i]) : Math.floor(x);
    if (s[j] > 2 * mean) x += 0.25 * (j - x);
    beats.push(round((x + 1) / FPS, 2));
  }
  const kick = (t) => Math.max(0, ...low.slice(Math.max(0, Math.floor(t * FPS) - 4), Math.floor(t * FPS) + 6));
  const bar = best([0, 1, 2, 3], (f) => {
    const mine = beats.filter((_, i) => i % 4 === f);
    return sum(mine.map(kick)) / Math.max(1, mine.length);
  });
  return {tempo, beats, bar};
};

/** Time of a beat; works between beats (2.5) and outside of the song too. */
export const beatTime = (song, x) => {
  const u = song.beats;
  const d = 60 / song.tempo;
  if (x <= 0) return u[0] + x * d;
  if (x >= u.length - 1) return u.at(-1) + (x - u.length + 1) * d;
  const i = Math.floor(x);
  return u[i] + (x - i) * (u[i + 1] - u[i]);
};
export const bars = (song) => {
  const out = [];
  for (let i = song.bar; i < song.strength.length; i += 4) {
    const s = song.strength.slice(i, i + 4);
    out.push({beat: i, time: song.beats[i], strength: sum(s) / s.length});
  }
  return out;
};
/** Bars where the song adds most: two bars after compared with two bars before. */
export const lifts = (song) => {
  const b = bars(song);
  return range(Math.max(0, b.length - 3))
    .map((k) => k + 2)
    .map((i) => ({...b[i], plus: Math.round((b[i].strength + b[i + 1].strength - b[i - 1].strength - b[i - 2].strength) / 2)}))
    .sort((a, c) => c.plus - a.plus)
    .slice(0, 3)
    .filter((x) => x.plus > 8);
};
const line = (song, width) =>
  bars(song)
    .slice(0, width * 4)
    .map((b) => '▁▂▃▄▅▆▇█'[Math.min(7, Math.floor(b.strength / 12.6))])
    .join('');

await start(import.meta.url, async () => {
  const o = options(HELP, {min: {type: 'string'}});
  const [wanted] = o._;
  const target = wanted === 'imovie' && !fs.existsSync(wanted) ? JINGLES : wanted;
  if (!fs.existsSync(target)) fail(target === JINGLES ? 'There is no iMovie on this computer' : `${target} does not exist`);
  if (fs.statSync(target).isDirectory()) {
    const all = list(target).filter(isSong).sort();
    const lengths = await pool(8, all, (f) => lengthOf(path.join(target, f)));
    const files = all.filter((_, i) => !(lengths[i] < Number(o.min ?? 0))); // reading the length is quick, looking for the beats is not
    const songs = await pool(4, files, (f) => analyse(path.join(target, f)));
    files.forEach((f, i) => {
      const song = songs[i];
      const [up] = lifts(song);
      const facts = `${song.length.toFixed(0).padStart(4)} s ${song.tempo.toFixed(1).padStart(6)} bpm`;
      console.log(`${f.slice(0, 34).padEnd(34)} ${facts}  ${line(song, 40)}  ${up ? `picks up at ${up.time.toFixed(0)} s` : ''}`);
    });
    return;
  }
  const song = await analyse(target);
  console.log(`tempo ${song.tempo} beats per minute, length ${song.length} s, ${song.beats.length} beats, the first bar starts with beat ${song.bar}`);
  console.log(`strength by bars: ${line(song, 200)}`);
  const b = bars(song);
  for (let i = 0; i < b.length; i += 8)
    console.log(
      `  ${b
        .slice(i, i + 8)
        .map((x) => `beat ${x.beat} at ${x.time.toFixed(1)} s: ${x.strength.toFixed(0)}`)
        .join('   ')}`,
    );
  console.log(
    `picks up most: ${
      lifts(song)
        .map((l) => `beat ${l.beat} at ${l.time.toFixed(1)} s (+${l.plus})`)
        .join('; ') || 'nowhere, it plays evenly'
    }`,
  );
});
