// Turns a voice recording from a phone into a short, lively line for the film. Everything stays on this computer.
import fs from 'node:fs';
import path from 'node:path';
import {clamp, fail, options, range, show, start} from './lib/core.mjs';
import {ffmpeg, lengthOf, make, samples} from './lib/ffmpeg.mjs';

const HELP = `Turns a voice recording into a line for the film.

  node tools/voice.mjs RECORDING                                                     finds every attempt: when it starts, how long and how lively it is
  node tools/voice.mjs RECORDING --piece 3.20-4.05 trips/NAME/work/sounds/hello.wav  saves one of them, cleaned, brighter and with an even loudness

  --longest 1.1     speeds a longer line up, by a fifth at most
  --pitch 2         two semitones higher, negative numbers lower
  --raw             leaves out the noise reduction
In the edit list the line is then a sound: {"sound": "hello", "at": "title", "volume": 0}. An older line is kept as hello-old.wav.`;

const RATE = 16000;
const FRAME = 320; // 20 ms
const db = (x) => 20 * Math.log10(Math.max(x, 1e-6));
const rms = (a) => Math.sqrt(a.reduce((sum, x) => sum + x * x, 0) / Math.max(1, a.length));

/** Pitch of a voice in Hz from its loudest places, 0 when there is none. */
const pitchOf = (sound) => {
  const x = sound.filter((_, i) => i % 2 === 0);
  const n = 480;
  const found = [];
  const places = range(Math.max(0, Math.floor(x.length / n) - 2))
    .map((i) => i * n)
    .sort((a, b) => rms(x.subarray(b, b + n)) - rms(x.subarray(a, a + n)));
  for (const from of places.slice(0, 12)) {
    const u = x.subarray(from, from + 2 * n);
    const like = (lag) => range(n).reduce((sum, i) => sum + u[i] * u[i + lag], 0);
    const lag = range(95)
      .map((i) => i + 20)
      .reduce((a, b) => (like(b) > like(a) ? b : a));
    if (like(lag) / (like(0) || 1) > 0.35) found.push(RATE / 2 / lag);
  }
  return found.sort((a, b) => a - b)[Math.floor(found.length / 2)] ?? 0;
};

const attempts = async (file) => {
  const x = await samples(file, {rate: RATE});
  const bright = await samples(file, {rate: RATE, filter: 'highpass=f=1000,lowpass=f=5000'});
  const e = range(Math.floor(x.length / FRAME)).map((i) => rms(x.subarray(i * FRAME, (i + 1) * FRAME)));
  const sorted = e.toSorted((a, b) => a - b);
  const noise = sorted[Math.floor(sorted.length / 10)] ?? 0;
  const least = Math.max((sorted.at(-Math.max(1, Math.floor(e.length / 100))) ?? 1) * 0.045, noise * 3);
  const parts = [];
  e.forEach((v, i) => {
    if (v <= least) return;
    if (parts.length && i - parts.at(-1)[1] <= 12)
      parts.at(-1)[1] = i; // a gap up to a quarter of a second still belongs to the same sentence
    else parts.push([i, i]);
  });
  const lines = parts.filter(([a, b]) => b - a >= 8);
  console.log(`${(x.length / RATE).toFixed(1)} s, noise ${db(noise).toFixed(0)} dB${lines.length ? '' : ', nobody speaks here'}`);
  lines.forEach(([a, b], i) => {
    const [from, to] = [Math.max(0, a * FRAME - 480), Math.min(x.length, (b + 1) * FRAME + 1120)];
    const part = x.subarray(from, to);
    const loud = db(rms(part));
    const clipped = part.some((v) => Math.abs(v) > 0.992) ? '  DISTORTED, too loud' : '';
    console.log(
      `${String(i + 1).padStart(3)}  --piece ${(from / RATE).toFixed(2)}-${(to / RATE).toFixed(2)}  ${(part.length / RATE).toFixed(2)} s  loudness ${loud.toFixed(1)} dB  brightness ${(db(rms(bright.subarray(from, to))) - loud).toFixed(1)} dB  pitch ${pitchOf(part).toFixed(0)} Hz${clipped}`,
    );
  });
  if (lines.length > 1) console.log('The liveliest line is usually the one with the highest brightness and pitch.');
};

const volume = async (file, filter = '') => {
  const {stderr} = await ffmpeg(['-i', file, '-vn', '-af', `${filter}volumedetect`, '-f', 'null', '-']);
  return ['mean', 'max'].map((k) => Number(stderr.match(new RegExp(`${k}_volume: (-?[\\d.]+)`))?.[1] ?? -90));
};

const makeLine = async (file, target, {piece, longest, pitch, raw}) => {
  const [from, to] = piece.split('-').map(Number);
  if (!(to > from)) fail('--piece has to be like 3.20-4.05');
  const p = 2 ** (Number(pitch) / 12);
  const faster = longest ? clamp((to - from) / Number(longest), 1, 1.2) : 1;
  const tempo = faster / p;
  const filter = [
    `atrim=${from.toFixed(3)}:${to.toFixed(3)}`,
    'asetpts=N/SR/TB',
    'aformat=channel_layouts=mono',
    'aresample=48000',
    ...(raw ? [] : ['afftdn=nr=14:nf=-48:tn=1']),
    ...(p === 1 ? [] : [`asetrate=${Math.round(48000 * p)}`, 'aresample=48000']),
    ...(Math.abs(tempo - 1) > 0.002 ? [`atempo=${tempo.toFixed(4)}`] : []),
    // less rumble, more light, even strength, like in an advert
    'highpass=f=85',
    'equalizer=f=250:t=q:w=1:g=-1.5',
    'equalizer=f=3400:t=q:w=0.9:g=3',
    'highshelf=f=8000:g=2',
    'deesser=i=0.3',
    'acompressor=threshold=-24dB:ratio=4:attack=4:release=70:makeup=6dB',
  ].join(',');
  const gain = -14.5 - (await volume(file, `${filter},`))[0];
  fs.mkdirSync(path.dirname(path.resolve(target)), {recursive: true});
  if (fs.existsSync(target)) {
    const base = target.replace(/\.wav$/i, '');
    let old = `${base}-old.wav`;
    for (let i = 2; fs.existsSync(old); i++) old = `${base}-old-${i}.wav`;
    fs.renameSync(target, old);
  }
  await make([
    '-i',
    file,
    '-vn',
    '-af',
    `${filter},volume=${gain.toFixed(2)}dB,alimiter=limit=0.84:attack=2:release=40:level=disabled,afade=t=in:d=0.008,areverse,afade=t=in:d=0.03,areverse,aformat=channel_layouts=stereo`,
    '-c:a',
    'pcm_s16le',
    target,
  ]);
  const [mean, peak] = await volume(target);
  const length = await lengthOf(target);
  console.log(
    `${show(path.resolve(target))}: ${length.toFixed(2)} s, average ${mean} dB, peak ${peak} dB${faster > 1 ? `, ${faster.toFixed(2)} times faster` : ''}${longest && length > Number(longest) + 0.02 ? '   NOTE: still longer than wanted' : ''}`,
  );
};

await start(import.meta.url, async () => {
  const o = options(HELP, {piece: {type: 'string'}, longest: {type: 'string'}, pitch: {type: 'string', default: '0'}, raw: {type: 'boolean'}});
  const [file, target] = o._;
  if (!fs.existsSync(file)) fail(`${file} does not exist`);
  if (!o.piece) return attempts(file);
  if (!target) fail('Tell where the line should be saved, for example trips/NAME/work/sounds/hello.wav');
  return makeLine(file, target, o);
});
