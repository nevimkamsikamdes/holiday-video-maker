// Writes a simple instrumental song for films without other music. Every note is computed here, so the result is free to use anywhere.
import fs from 'node:fs';
import path from 'node:path';
import {fail, options, range, show, start, tripDir, writeJson} from './lib/core.mjs';
import {RATE, bell, noise, random, save, tone} from './lib/synth.mjs';

const HELP = `Writes an instrumental song into trips/NAME/music, free to use anywhere.

  node tools/music.mjs trips/NAME --mood sunny --seconds 90
  node tools/music.mjs trips/NAME --mood calm --seconds 200 --seed 2      another melody

Moods: sunny (104 beats per minute), calm (84), party (122). The list of parts says on which beat every chorus and break starts,
so that the best shots can land there. A real song always sounds better, ask for one first.`;

// key: MIDI note of the tonic, chords: steps above it, kick, clap and shaker: places in a bar of 16
const MOODS = {
  sunny: {
    tempo: 104,
    key: 60,
    chords: [
      [0, 4, 7],
      [7, 11, 14],
      [9, 12, 16],
      [5, 9, 12],
    ],
    kick: [0, 6, 8],
    clap: [4, 12],
    shaker: [2, 6, 10, 14],
    swing: 0.12,
    bass: [0, 3, 6, 8, 11, 14],
  },
  calm: {
    tempo: 84,
    key: 53,
    chords: [
      [0, 4, 7],
      [9, 12, 16],
      [5, 9, 12],
      [7, 11, 14],
    ],
    kick: [0, 10],
    clap: [8],
    shaker: [0, 4, 8, 12],
    swing: 0,
    bass: [0, 8],
  },
  party: {
    tempo: 122,
    key: 60,
    chords: [
      [-3, 0, 4],
      [5, 9, 12],
      [0, 4, 7],
      [7, 11, 14],
    ],
    kick: [0, 4, 8, 12],
    clap: [4, 12],
    shaker: [2, 6, 10, 14],
    swing: 0,
    bass: [2, 3, 6, 7, 10, 11, 14, 15],
  },
};
const PARTS = {
  intro: {bars: 4, plays: ['pluck', 'pad']},
  verse: {bars: 8, plays: ['pluck', 'bass', 'kick', 'shaker']},
  lift: {bars: 4, plays: ['pluck', 'bass', 'kick', 'clap', 'shaker', 'pad', 'rise']},
  chorus: {bars: 8, plays: ['lead', 'pluck', 'bass', 'kick', 'clap', 'shaker', 'pad', 'crash']},
  break: {bars: 4, plays: ['pluck', 'pad', 'shaker', 'crash']},
  outro: {bars: 4, plays: ['pluck', 'pad', 'bass', 'crash']},
};
const PENTATONIC = [0, 2, 4, 7, 9];
const RHYTHMS = [
  [0, 3, 6, 8, 11, 14],
  [0, 2, 3, 6, 8, 10, 11, 14],
  [0, 3, 4, 6, 8, 12],
  [0, 2, 4, 7, 8, 11, 12],
];
const RING = 6; // seconds until the last chord is gone
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

const countBars = (parts) => parts.reduce((sum, p) => sum + PARTS[p].bars, 0);
/** Parts of a song that lasts at least the wanted time. The middle grows two parts at a time, so that a chorus always comes before the end. */
const arrange = (bars) => {
  const middle = [];
  const parts = () => ['intro', ...middle, 'chorus', 'outro'];
  for (let i = 0; countBars(parts()) < bars; i++) middle.push(...(i % 2 ? ['chorus', 'break'] : ['verse', 'lift']));
  return parts();
};

const reverb = (input, shift) => {
  const out = new Float32Array(input.length);
  for (const [delay, back] of [
    [1687, 0.77],
    [1601, 0.79],
    [2053, 0.74],
    [2251, 0.72],
  ]) {
    const buffer = new Float32Array(delay + shift);
    let [j, low] = [0, 0];
    for (let i = 0; i < input.length; i++) {
      const y = buffer[j];
      low = 0.62 * y + 0.38 * low;
      buffer[j] = input[i] + low * back;
      if (++j === buffer.length) j = 0;
      out[i] += 0.25 * y;
    }
  }
  return out;
};

export const compose = (mood, seconds, seed) => {
  const m = MOODS[mood] ?? fail(`mood has to be ${Object.keys(MOODS).join(', ')}`);
  const rnd = random(seed * 7 + 1);
  const beat = 60 / m.tempo;
  const parts = arrange(Math.ceil(seconds / beat / 4));
  const bars = countBars(parts);
  const n = Math.ceil(((bars - 1) * 4 * beat + RING) * RATE);
  const [left, right, sendL, sendR, pad] = range(5).map(() => new Float32Array(n));
  const add = (sound, second, loud, side = 0, echo = 0) => {
    const from = Math.round(second * RATE);
    const [l, r] = [loud * Math.min(1, 1 - side), loud * Math.min(1, 1 + side)];
    for (let i = 0; i < sound.length && from + i < n; i++) {
      left[from + i] += sound[i] * l;
      right[from + i] += sound[i] * r;
      if (echo) {
        sendL[from + i] += sound[i] * l * echo;
        sendR[from + i] += sound[i] * r * echo;
      }
    }
  };
  // every note of an instrument is computed once
  const notes = new Map();
  const note = (kind, pitch, make) => {
    const name = `${kind}${pitch}`;
    if (!notes.has(name)) notes.set(name, make(hz(pitch)));
    return notes.get(name);
  };
  const wood = (f) =>
    bell([
      [f, 1, 0.9],
      [f * 2, 0.18, 0.5],
      [f * 3.98, 0.24, 0.22],
      [f * 9.4, 0.07, 0.07],
    ]);
  const steel = (f) =>
    tone(
      0.85,
      (t) => f * (1 + 0.004 * Math.sin(t * 28)),
      (t) => Math.min(1, t * 120) * Math.exp(-t * 4.2),
      [1, 0.62, 0.34, 0.16, 0.07],
    );
  const low = (f) =>
    tone(
      0.42,
      () => f,
      (t) => Math.min(1, t * 60) * Math.exp(-t * 3) * Math.min(1, (1 - t) * 8),
      [1, 0.42, 0.16, 0.05],
    );
  const long = (f) =>
    bell([
      [f, 1, RING],
      [f * 2, 0.22, RING * 0.7],
      [f * 3, 0.09, RING * 0.5],
      [f * 3.98, 0.2, 0.4],
    ]);
  const deep = (f) =>
    tone(
      RING,
      () => f,
      (t) => Math.min(1, t * 200) * Math.exp(-t * 4) * Math.min(1, (1 - t) * 4),
      [1, 0.42, 0.16, 0.05],
    );
  const kick = tone(
    0.32,
    (t) => 47 + 130 * Math.exp(-t * 17),
    (t) => Math.min(1, t * 200) * Math.exp(-t * 5.5),
  );
  const clap = noise(
    0.2,
    () => 1700,
    0.9,
    (t) => (t < 0.18 ? ((t * 22) % 1 < 0.6 ? 0.7 : 0.1) : Math.exp(-(t - 0.18) * 8)),
    5,
  );
  const shaker = noise(
    0.07,
    () => 8200,
    0.9,
    (t) => Math.sin(Math.PI * t ** 0.5) ** 2,
    6,
  );
  const rise = noise(
    8 * beat,
    (t) => 500 * 14 ** t,
    0.8,
    (t) => t ** 2.4,
    7,
  );
  const crash = noise(
    2.2,
    () => 7000,
    1.3,
    (t) => Math.exp(-t * 4.6),
    8,
  );

  // the melody: one idea of two bars, played again with other notes, then a small ending
  const rhythm = RHYTHMS[Math.floor(rnd() * RHYTHMS.length)];
  let step = 5 + Math.floor(rnd() * 3);
  const idea = rhythm.map(() => (step = Math.max(3, Math.min(10, step + Math.floor(rnd() * 5) - 2))));
  const nearest = (pitch, chord) =>
    range(37)
      .map((i) => pitch - 18 + i)
      .filter((p) => chord.some((c) => (p - m.key - c) % 12 === 0))
      .reduce((a, b) => (Math.abs(b - pitch) < Math.abs(a - pitch) ? b : a));
  const melody = (bar) =>
    rhythm.map((at, i) => {
      const chord = m.chords[(bar + (at >= 8 ? 1 : 0)) % m.chords.length];
      const move = bar % 4 === 2 ? idea.length - 1 - i : i;
      const pitch = m.key + 12 * Math.floor(idea[move] / 5) + PENTATONIC[idea[move] % 5];
      return [at, at % 8 === 0 || i === rhythm.length - 1 ? nearest(pitch, chord) : pitch];
    });
  const arpeggio = [
    [0, 0],
    [2, 1],
    [3, 2],
    [6, 1],
    [8, 0],
    [10, 2],
    [11, 1],
    [14, 2],
  ];

  const list = [];
  let bar = 0;
  for (const [k, name] of parts.entries()) {
    const {bars: length, plays} = PARTS[name];
    const has = (x) => plays.includes(x);
    const last = k === parts.length - 1;
    list.push({part: name, beat: bar * 4, second: bar * 4 * beat});
    if (has('crash')) add(crash, bar * 4 * beat, 0.2, 0, 0.3);
    if (has('rise')) add(rise, (bar + length - 2) * 4 * beat, 0.2, 0, 0.2);
    for (const b of range(length)) {
      const chord = m.chords[(bar + b) % m.chords.length];
      const at = (sixteenth) => ((bar + b) * 4 + sixteenth / 4 + (sixteenth % 2 ? m.swing / 4 : 0)) * beat;
      if (last && b === length - 1) {
        // the last bar is one long chord that slowly fades away
        for (const [i, c] of [0, 4, 7, 12].entries()) add(note('long', m.key + 12 + c, long), at(0) + i * 0.05, 0.36, (i - 1.5) * 0.3, 0.6);
        add(note('deep', m.key - 24, deep), at(0), 0.55);
        add(kick, at(0), 0.8);
        add(crash, at(0), 0.16, 0, 0.4);
        continue;
      }
      if (has('pluck'))
        for (const [i, c] of arpeggio)
          add(note('wood', m.key + 12 + chord[c], wood), at(i), (i % 8 ? 0.2 : 0.27) * (has('lead') ? 0.7 : 1), c * 0.35 - 0.35, 0.35);
      if (has('bass')) for (const i of m.bass) add(note('low', m.key - 24 + chord[0] + (i % 8 === 6 ? 12 : 0), low), at(i), i ? 0.4 : 0.52);
      if (has('kick')) for (const i of m.kick) add(kick, at(i), i % 8 ? 0.6 : 0.85);
      if (has('clap')) for (const i of m.clap) add(clap, at(i), 0.34, 0.1, 0.35);
      if (has('shaker')) for (const i of range(8)) add(shaker, at(i * 2), m.shaker.includes(i * 2) ? 0.17 : 0.07, -0.35);
      if (has('lead') && b % 2 === 0) for (const [i, p] of melody(bar + b)) add(note('steel', p + 12, steel), at(i * 2), 0.27, 0.12, 0.5);
      if (has('pad'))
        for (const c of chord) {
          const held = 4 * beat + 0.35;
          const sound = note('pad', m.key + c, (f) =>
            tone(
              held,
              (t) => f * (1 + 0.0015 * Math.sin(t * 19)),
              (t) => Math.min(1, t * 5, (1 - t) * 6),
              [1, 0.5, 0.3, 0.18, 0.1, 0.06],
            ),
          );
          const from = Math.round(at(0) * RATE);
          for (let i = 0; i < sound.length && from + i < n; i++) pad[from + i] += sound[i] * 0.06;
        }
    }
    bar += length;
  }
  // the pad breathes with the beat, everything gets a little room and a soft limit
  const every = beat * RATE;
  const [roomL, roomR] = [reverb(sendL, 0), reverb(sendR, 23)];
  for (let i = 0; i < n; i++) {
    const breath = 0.35 + 0.65 * Math.min(1, (i % every) / (every * 0.6));
    left[i] = Math.tanh(1.15 * (left[i] + pad[i] * breath + 0.3 * roomL[i]));
    right[i] = Math.tanh(1.15 * (right[i] + (pad[i - 300] ?? 0) * breath + 0.3 * roomR[i]));
  }
  return {left, right, parts: list, tempo: m.tempo, seconds: n / RATE};
};

export const makeSong = (trip, {mood = 'sunny', seconds = 90, seed = 1} = {}) => {
  const song = compose(mood, seconds, seed);
  const file = path.join(trip, 'music', `own-${mood}-${seed}.wav`);
  fs.mkdirSync(path.dirname(file), {recursive: true});
  save(file, song.left, song.right, 0.84);
  writeJson(file.replace(/wav$/, 'beats.json'), {tempo: song.tempo, first: 0, bar: 0}); // nobody has to guess the beats of this song
  return {...song, file};
};

await start(import.meta.url, async () => {
  const o = options(HELP, {mood: {type: 'string', default: 'sunny'}, seconds: {type: 'string', default: '90'}, seed: {type: 'string', default: '1'}});
  const song = makeSong(tripDir(o._[0]), {
    mood: o.mood,
    seconds: Number(o.seconds) || fail('--seconds has to be a number'),
    seed: Math.trunc(Number(o.seed)) || 1,
  });
  console.log(`${show(song.file)}: ${Math.round(song.seconds)} s, ${song.tempo} beats per minute`);
  for (const p of song.parts) console.log(`  ${p.part.padEnd(7)} from beat ${String(p.beat).padStart(4)}  (${p.second.toFixed(1)} s)`);
});
