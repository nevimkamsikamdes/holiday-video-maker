// Every sound effect of the film. All of them are calculated here, so they are free to use and share.
// On a Mac with iMovie the recordings that belong to iMovie are used instead where they sound better.
import fs from 'node:fs';
import path from 'node:path';
import {MAC, TOOLS, list, range} from './core.mjs';
import {RATE, bell, mix, noise, random, save, tone} from './synth.mjs';

const DIR = path.join(TOOLS, '.cache', 'sounds');
const IMOVIE = '/Applications/iMovie.app/Contents/Resources/iLife Sound Effects';
export const JINGLES = `${IMOVIE}/Jingles`;

const {sin, cos, exp, PI, min, max} = Math;
const fall = (speed) => (t) => exp(-t * speed);

/** A swish that flies past: from f0 over f1 to f2 Hz, loudest at the moment `peak`. */
const swish = (seconds, f0, f1, f2, peak, seed) => {
  const centre = (t) => (t < peak ? f0 * (f1 / f0) ** (t / peak) : f1 * (f2 / f1) ** ((t - peak) / (1 - peak)));
  const loud = (t) => (t < peak ? sin((PI / 2) * (t / peak)) ** 2.6 : cos((PI / 2) * ((t - peak) / (1 - peak))) ** 2.2);
  const a = noise(seconds, centre, 0.9, loud, seed);
  const b = noise(seconds, (t) => centre(t) * 1.13, 0.9, loud, seed + 1);
  return [a.map((x, i) => x * (1.15 - (0.6 * i) / a.length) + b[i] * 0.3), b.map((x, i) => x * (0.55 + (0.6 * i) / a.length) + a[i] * 0.3)];
};
const gated = (f, pattern) =>
  mix(
    ...pattern.map(([from, to]) => [
      tone(
        to - from,
        () => f,
        (t) => min(1, t * 60, (1 - t) * 60),
        [1, 0.12],
      ),
      from,
    ]),
  );
const drum = (f, seconds) =>
  mix(
    tone(seconds, (t) => f * (1 + 0.9 * exp(-t * 22)), fall(6)),
    noise(0.03, () => 1800, 0.8, fall(7), f),
  );
const crash = (seconds, seed) =>
  mix(
    noise(
      seconds,
      () => 7200,
      1.4,
      (t) => exp(-t * 4.5),
      seed,
    ),
    noise(
      seconds,
      () => 4100,
      0.35,
      (t) => 0.5 * exp(-t * 6),
      seed + 1,
    ),
    bell([
      [3170, 0.05, 1],
      [4423, 0.05, 0.9],
      [5291, 0.04, 0.8],
    ]),
  );

const RECIPES = {
  swish: () => [swish(0.46, 380, 2600, 520, 0.52, 1)],
  swishShort: () => [swish(0.28, 900, 4600, 1500, 0.5, 5)],
  whoosh: () => [swish(0.8, 110, 850, 130, 0.62, 9)],
  hit: () => [
    mix(
      tone(0.75, (t) => 38 + 105 * exp(-t * 13), fall(5.2)),
      noise(
        0.05,
        () => 2600,
        0.8,
        (t) => 0.5 * exp(-t * 7),
        3,
      ),
      noise(
        0.75,
        () => 260,
        1.2,
        (t) => 0.28 * exp(-t * 6),
        4,
      ),
    ),
    0.85,
  ],
  riser: () => [
    mix(
      noise(
        1.7,
        (t) => 260 * 26 ** t,
        0.7,
        (t) => t ** 2.6,
        11,
      ),
      tone(
        1.7,
        (t) => 170 * 5.2 ** (t ** 1.4),
        (t) => 0.16 * t ** 2.2,
      ),
    ),
    0.6,
  ],
  pop: () => [
    tone(
      0.11,
      (t) => 330 + 620 * min(1, t * 3.2),
      (t) => min(1, t * 40) * exp(-t * 5.5),
    ),
    0.55,
  ],
  click: () => [mix([noise(0.03, () => 3400, 0.5, fall(8), 34)], [noise(0.03, () => 2300, 0.5, fall(8), 23), 0.062, 0.8], [new Float32Array(1), 0.16]), 0.6], // camera shutter
  paper: () => {
    const r = random(21);
    const crackle = range(400).map(() => 0.25 + 0.75 * r() ** 2.4);
    return [
      noise(
        0.42,
        (t) => 2400 + 2600 * t,
        0.9,
        (t) => (t < 0.92 ? crackle[Math.floor(t * 399)] * sin(PI * min(1, t * 1.08)) ** 0.7 : 0),
        22,
      ),
      0.6,
    ];
  },
  glitch: () => {
    const r = random(31);
    const out = [];
    while (out.length < RATE * 0.3) {
      const n = Math.floor(RATE * (0.012 + 0.033 * r()));
      const f = [90, 180, 720, 1400, 2900][Math.floor(r() * 5)];
      const kind = r();
      for (const i of range(n)) out.push(kind < 0.2 ? 0 : kind < 0.65 ? (sin((2 * PI * f * i) / RATE) > 0 ? 0.5 : -0.5) : i % 6 ? 0 : 1.6 * r() - 0.8);
    }
    return [Float32Array.from(out), 0.42];
  },
  wave: () => [
    mix(
      noise(
        1.3,
        (t) => 420 + 1500 * sin(PI * min(1, t * 1.6)) ** 2,
        1.3,
        (t) => sin(PI * t ** 0.7) ** 1.7,
        41,
      ),
      noise(
        1.3,
        () => 5200,
        0.9,
        (t) => 0.22 * sin(PI * t ** 0.6) ** 3,
        42,
      ),
    ),
    0.6,
  ],
  stamp: () => [
    mix(
      tone(0.22, (t) => 70 + 120 * exp(-t * 9), fall(7)),
      noise(
        0.07,
        () => 1500,
        0.8,
        (t) => 0.7 * exp(-t * 6),
        51,
      ),
    ),
    0.75,
  ],
  breath: () => {
    const loud = (t) => sin((PI / 2) * min(1, t / 0.32)) ** 1.8 * (t < 0.36 ? 1 : max(0, 1 - (t - 0.36) / 0.64) ** 1.7);
    return [
      mix(
        noise(1.9, (t) => 1500 - 500 * t, 1.5, loud, 61),
        noise(
          1.9,
          (t) => 4200 - 1500 * t,
          1.2,
          (t) => 0.45 * loud(t),
          62,
        ),
      ),
      0.5,
    ];
  },
  ring: () => {
    // old telephone: a clapper runs between two bells 23 times a second
    const bells = [1180, 1490].map((f) =>
      bell([
        [f, 1, 0.5],
        [f * 2.02, 0.35, 0.35],
        [f * 2.74, 0.5, 0.3],
        [f * 5.1, 0.16, 0.14],
      ]),
    );
    const strikes = [0, 2].flatMap((from) => range(28).map((i) => [bells[i % 2], from + i / 23, 0.9 + 0.1 * (i % 3)]));
    return [mix(...strikes), 0.6];
  },
  cellphone: () => {
    const note = (f) =>
      bell([
        [f, 1, 0.42],
        [f * 3.98, 0.22, 0.12],
        [f * 2, 0.12, 0.3],
      ]);
    const tune = [659, 784, 988, 784, 1175, 988, 784, 988];
    return [mix(...[0, 1.5].flatMap((from) => tune.map((f, i) => [note(f), from + i * 0.14]))), 0.55];
  },
  busy: () => [
    gated(
      425,
      range(4).map((i) => [i * 0.48, i * 0.48 + 0.24]),
    ),
    0.4,
  ],
  dial: () => [gated(425, [[0, 3]]), 0.4],
  horn: () => {
    const reed = (f, loud) =>
      tone(
        2.2,
        (t) => f * (1 - 0.05 * exp(-t * 22)),
        (t) => loud * min(1, t * 14) * min(1, (1 - t) * 4.5),
        range(16).map((k) => (k % 2 ? 0.75 : 1) / (k + 1) ** 0.75),
      );
    return [
      mix(
        reed(87, 1),
        reed(110.3, 0.8),
        noise(
          2.2,
          () => 420,
          1.4,
          (t) => 0.5 * min(1, t * 14) * min(1, (1 - t) * 4.5),
          71,
        ),
      ),
      0.7,
    ];
  },
  plane: () => {
    const loud = (t) => sin((PI / 2) * min(1, t / 0.62)) ** 2 * (t < 0.62 ? 1 : cos((PI / 2) * ((t - 0.62) / 0.38)) ** 1.6);
    return [
      mix(
        noise(4.5, (t) => 260 + 900 * sin(PI * min(1, t * 0.8)) ** 2, 1.5, loud, 81),
        noise(
          4.5,
          () => 110,
          1.2,
          (t) => 1.3 * loud(t),
          82,
        ),
        tone(
          4.5,
          (t) => 1150 + 900 * min(1, t * 1.5) - 700 * max(0, t - 0.62),
          (t) => 0.05 * loud(t),
        ),
      ),
      0.7,
    ];
  },
  engine: () => {
    // a car starts, shifts once and is gone
    const revs = (t) => (t < 0.45 ? 48 + 150 * t : 70 + 95 * (t - 0.45));
    const loud = (t) => min(1, t * 8) * (t < 0.5 ? 1 : max(0, 1 - (t - 0.5) / 0.5) ** 1.3);
    return [
      mix(
        tone(
          2.6,
          revs,
          loud,
          range(18).map((k) => (k % 3 === 1 ? 1 : 0.5) / (k + 1) ** 0.7),
        ),
        noise(
          2.6,
          (t) => 300 + 500 * t,
          1.4,
          (t) => 0.8 * loud(t),
          91,
        ),
      ),
      0.6,
    ];
  },
  train: () => {
    const loud = (t) => min(1, t * 12) * min(1, (1 - t) * 6);
    const whistle = [622, 740, 932].map((f, i) =>
      tone(
        1.2,
        (t) => f * (1 + 0.012 * sin(2 * PI * 5.5 * t)),
        (t) => (0.5 - 0.1 * i) * loud(t),
        [1, 0.35, 0.18],
      ),
    );
    const clack = mix(drum(150, 0.12), [drum(190, 0.1), 0.11, 0.8]);
    return [
      mix(
        ...whistle,
        noise(
          1.2,
          () => 1600,
          0.9,
          (t) => 0.3 * loud(t),
          95,
        ),
        ...range(4).map((i) => [clack, 1.15 + i * 0.42, 0.8 - 0.17 * i]),
      ),
      0.6,
    ];
  },
  brakes: () => [
    noise(
      0.9,
      (t) => 5200 - 2200 * t,
      1.1,
      (t) => min(1, t * 30) * exp(-t * 4.5),
      97,
    ),
    0.45,
  ], // bus door
  sea: () => [
    mix(
      noise(
        7,
        () => 480,
        1.5,
        (t) => 0.35 + 0.65 * sin(PI * 2 * t) ** 2,
        101,
      ),
      noise(
        7,
        () => 3600,
        1.2,
        (t) => 0.3 * sin(PI * 2 * t + 0.5) ** 4,
        102,
      ),
    ),
    0.5,
  ],
  splash: () => {
    const r = random(111);
    const drops = range(12).map(() => {
      const f = 420 + 700 * r();
      return [
        tone(
          0.05 + 0.05 * r(),
          (t) => f * (1 + 0.8 * t),
          (t) => 0.35 * sin(PI * t),
        ),
        0.12 + 0.6 * r(),
      ];
    });
    return [
      mix(
        noise(
          1.1,
          (t) => 2900 * 0.25 ** t,
          1.3,
          (t) => min(1, t * 60) * exp(-t * 5),
          112,
        ),
        tone(0.3, (t) => 130 - 70 * t, fall(5)),
        ...drops,
      ),
      0.7,
    ];
  },
  scratch: () => {
    const move = (t) => 0.5 - 0.5 * cos(2 * PI * t * 1.5);
    return [
      mix(
        noise(
          0.5,
          (t) => 500 + 3600 * move(t),
          0.45,
          (t) => sin(PI * t) ** 0.5 * (0.25 + move(t)),
          121,
        ),
        tone(
          0.5,
          (t) => 160 + 900 * move(t),
          (t) => 0.3 * sin(PI * t),
          [1, 0.6, 0.4, 0.3],
        ),
      ),
      0.55,
    ];
  },
  boing: () => [
    tone(
      1,
      (t) => 175 * (1 + 0.45 * sin(2 * PI * 11 * t) * exp(-t * 3.2)),
      (t) => min(1, t * 80) * exp(-t * 3.6),
      [1, 0.5, 0.3, 0.12],
    ),
    0.6,
  ],
  drums: () => [mix([drum(150, 0.35)], [drum(105, 0.4), 0.19], [drum(62, 0.45), 0.52], [crash(1.5, 131), 0.52, 0.8]), 0.75],
  till: () => [
    mix(
      [noise(0.05, () => 2600, 0.7, fall(7), 141)],
      [
        bell([
          [2093, 0.8, 0.5],
          [3951, 0.5, 0.4],
          [5274, 0.3, 0.3],
        ]),
        0.08,
      ],
      [
        bell([
          [2637, 1, 0.9],
          [4699, 0.5, 0.7],
          [6645, 0.3, 0.5],
        ]),
        0.2,
      ],
    ),
    0.5,
  ],
  cymbal: () => [crash(1.8, 151), 0.6],
  timpani: () => [
    mix(
      tone(1.5, (t) => 98 + 9 * exp(-t * 20), fall(4.2)),
      tone(
        1.5,
        () => 147,
        (t) => 0.4 * exp(-t * 6),
      ),
      tone(
        1.5,
        () => 196,
        (t) => 0.22 * exp(-t * 8),
      ),
    ),
    0.75,
  ],
};

// The peak of a sound (seconds) lands exactly on the beat. imovie: a better recording on Macs, from which second it plays.
export const EFFECTS = {
  swish: {peak: 0.24},
  swishShort: {peak: 0.14},
  whoosh: {peak: 0.5},
  hit: {},
  riser: {peak: 1.7},
  pop: {peak: 0.02},
  click: {},
  paper: {peak: 0.15},
  glitch: {peak: 0.1},
  wave: {peak: 0.5},
  stamp: {},
  breath: {peak: 0.75},
  ring: {imovie: 'Work - Home/Old Telephone Ring'},
  cellphone: {imovie: 'Work - Home/Cell Phone Ringing'},
  busy: {imovie: 'Work - Home/Telephone Busy Signal'},
  dial: {imovie: 'Work - Home/Telephone Dial Tone'},
  horn: {imovie: 'Transportation/Ferry Fog Horn'},
  plane: {imovie: 'Transportation/Airplane Take Off', from: 6},
  engine: {},
  train: {},
  brakes: {},
  sea: {imovie: 'Ambience/Ocean Surf', from: 3},
  splash: {imovie: 'Sports/Jumping in Pool'},
  scratch: {imovie: 'Machines/Record Player Scratching'},
  boing: {imovie: 'Stingers/Cartoon Boing'},
  drums: {imovie: 'Stingers/Comedy Drum Fill'},
  till: {imovie: 'Foley/Cash Register'},
  cymbal: {imovie: 'Stingers/Cartoon Cymbal Hit'},
  timpani: {imovie: 'Stingers/Cartoon Timpani'},
  // only with iMovie
  gulls: {imovie: 'Animals/Seagulls'},
  applause: {imovie: 'People/Kids Cheering'},
  cheer: {imovie: 'People/Cheering Crowd Studio'},
  crowd: {imovie: 'People/Arena Crowd Cheer'},
  dog: {imovie: 'Animals/Bark'},
  rooster: {imovie: 'Animals/Rooster Call'},
  jungle: {imovie: 'Ambience/Jungle', from: 2},
  waterfall: {imovie: 'Ambience/Big Waterfall', from: 2},
};

/** Finds the file of an effect: a recording in work/sounds first, then iMovie, then our own. Null when this computer has none. */
export const findSound = (name, ownDir) => {
  const own = list(ownDir).find((f) => path.parse(f).name === name);
  if (own) return {file: path.join(ownDir, own), from: 0, peak: 0};
  const effect = EFFECTS[name];
  if (!effect) return undefined;
  const recording = MAC && effect.imovie && path.join(IMOVIE, `${effect.imovie}.caf`);
  if (recording && fs.existsSync(recording)) return {file: recording, from: effect.from ?? 0, peak: 0};
  if (!RECIPES[name]) return null;
  const file = path.join(DIR, `${name}.wav`);
  if (!fs.existsSync(file)) {
    fs.mkdirSync(DIR, {recursive: true});
    const [sound, peak] = RECIPES[name]();
    if (Array.isArray(sound)) save(file, ...sound);
    else save(file, sound, sound, peak);
  }
  return {file, from: 0, peak: effect.peak ?? 0};
};
export const ownSounds = Object.keys(RECIPES);
