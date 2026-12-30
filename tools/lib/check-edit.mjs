// Reads the whole edit list before anything is drawn and finds everything that cannot work, all at once.
import fs from 'node:fs';
import path from 'node:path';
import {Problem, fail, pool} from './core.mjs';
import {FPS, infoOf, mediaOf, sourceOf} from './film.mjs';
import {sourceTimes} from './media.mjs';
import {
  CALLS,
  COLORS,
  DIRECTIONS,
  EXTRAS,
  FORMATS,
  LAYER_KEYS,
  LAYOUTS,
  MOVES,
  MUSIC_KEYS,
  PERSON_KEYS,
  RAMPS,
  SCENERY,
  SCENE_KEYS,
  SHOT_KEYS,
  SOUND_KEYS,
  STOP_KEYS,
  STYLES,
  TEXT_KEYS,
  TEXT_STYLES,
  TOP_KEYS,
  TRANSITIONS,
  TRANSITION_KEYS,
  TRICKS,
  TYPES,
  VEHICLES,
  WORDS,
} from './names.mjs';
import {EFFECTS, findSound} from './sounds.mjs';
import {findSong, placeText, textLimit} from './timeline.mjs';

// a rule is a test and the words for what would pass it
const number = (low, high, more = '') => [(v) => typeof v === 'number' && v >= low && v <= high, `a number from ${low} to ${high}${more}`];
const one = (names) => [(v) => names.includes(v), `one of: ${names.join(', ')}`];
const some = (names) => [(v) => Array.isArray(v) && v.every((x) => names.includes(x)), `a list with any of: ${names.join(', ')}`];
const point = [
  (v) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number' && x >= 0 && x <= 100),
  'two numbers in percent, from 0 to 100',
];
const pair = [(v) => Array.isArray(v) && v.length === 2 && v.every((x) => typeof x === 'number'), 'two numbers'];
const place = [(v) => pair[0](v) && Math.abs(v[0]) <= 90 && Math.abs(v[1]) <= 360, '[latitude, longitude]'];
const yes = [(v) => typeof v === 'boolean', 'true or false'];
const text = [(v) => typeof v === 'string', 'a text'];
const texts = [(v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), 'a list of texts'];
const vehicle = one(Object.keys(VEHICLES)); // these are drawn, a map shows only a small picture and takes any emoji
const vehicleOnMap = [(v) => v in VEHICLES || /\p{Extended_Pictographic}/u.test(v), `one of: ${Object.keys(VEHICLES).join(', ')}, or an emoji`];

const TIME = number(0, 1e5);
const SHOT = {
  from: TIME,
  to: TIME,
  still: TIME,
  speed: number(0.1, 30),
  ramp: one(RAMPS),
  trick: one(TRICKS),
  span: number(0.1, 10),
  hold: number(0.05, 0.95),
  center: point,
  zoom: number(1, 8),
  rotate: one([0, 90, 180, 270]),
  sound: number(0, 1),
  filter: text,
};
const SCENE = {
  id: text,
  beats: number(0.25, 400),
  seconds: number(0.1, 600),
  exact: yes,
  pulse: number(0, 3),
  sound: number(0, 1),
  music: number(0, 1),
  silence: yes,
  step: number(0.1, 50),
  move: one(MOVES),
  frame: yes,
  depth: yes,
  textBehind: text,
  textY: number(0, 100),
  layout: one(LAYOUTS),
  captions: texts,
  darken: number(0, 1),
  speed: number(0, 20),
  flyThrough: yes,
  rays: yes,
  state: one(CALLS),
  icon: text,
  keep: number(10, 100),
  hold: number(0, 60),
  zoom: number(0.1, 10),
  sea: text,
  sea2: text,
  land: text,
  leg: number(0, 1000),
  by: vehicle,
  jump: number(0.25, 60),
  heading: text,
  headingY: number(0, 90),
  names: yes,
  extras: some(EXTRAS),
  hornVolume: number(-60, 6),
  closeUp: number(1, 8),
  placeSize: number(80, 900),
  vehicleSize: number(100, 900),
  numbers: texts,
  km: number(0, 1e6),
  pattern: number(0, 16),
  strength: number(0, 1),
  saturation: number(0, 2),
  emoji: texts,
  fadeIn: number(0, 60),
  fadeOut: number(0, 60),
};
const TEXT = {
  text,
  style: one(TEXT_STYLES),
  x: number(-20, 120),
  y: number(-20, 120),
  size: number(0.2, 4, ', it multiplies the usual size (1.3 is a little larger)'),
  rotate: number(-360, 360),
  at: number(0, 400),
  beats: number(0.25, 400),
  pulse: number(0, 3),
  side: one(['left', 'right']),
  icon: text,
  sub: text,
  arrow: [(v) => v === true || pair[0](v), 'true or [to the right, down] from the middle of the text'],
};
const JOIN = {type: one(Object.keys(TRANSITIONS)), length: number(2, 90, ' (frames)'), direction: one(DIRECTIONS), center: point, volume: number(-60, 6)};
const STOP = {name: text, gps: place, via: place, by: vehicle, scenery: one(SCENERY), flag: text};
const PERSON = {file: text, name: text, height: number(0.3, 1.5), seat: point, head: point};
const MUSIC = {file: text, fromBeat: number(0, 1e5), volume: number(-40, 12), fadeIn: number(0, 60), fadeOut: number(0, 60)};
const SOUND = {sound: text, shift: number(-400, 400), volume: number(-60, 12), length: number(0.02, 600), fadeIn: number(0, 60), fadeOut: number(0, 60)};
// how many shots a scene needs
const NEEDS = {
  shot: [1, 1],
  montage: [1, 99],
  split: [2, 9],
  polaroids: [1, 5],
  sticker: [1, 1],
  wall: [1, 60],
  title: [1, 12],
  kaleidoscope: [1, 1],
  call: [0, 2],
  chat: [0, 2],
  stripes: [0, 1],
  card: [0, 1],
};

/** How many letters have to change to get from one word to the other. */
const edits = (a, b) => {
  let row = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++)
    row = row.reduce((next, _, j) => [...next, j ? Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i], []);
  return row.at(-1);
};
const guess = (name, names) => {
  const [best, n] = names.map((x) => [x, edits(String(name).toLowerCase(), x.toLowerCase())]).sort((a, b) => a[1] - b[1])[0];
  return n <= Math.max(1, best.length / 3) ? `, did you mean ${best}?` : '';
};

/** Stops with the complete list of what has to be corrected. */
export const checkEdit = async (film) => {
  const {edit} = film;
  const problems = [];
  const say = (where, what) => void problems.push(`${where}: ${what}`);
  /** Compares an object with the names it may use and with the rules for their values. */
  const look = (where, object, known, rules = {}) => {
    if (typeof object !== 'object' || object === null || Array.isArray(object)) return say(where, 'has to be an object {…}');
    for (const [key, value] of Object.entries(object)) {
      if (!known.includes(key)) say(where, `does not know ${key}${guess(key, known) || `. It knows: ${known.join(', ')}`}`);
      else if (rules[key] && !rules[key][0](value))
        say(
          where,
          `${key} is ${JSON.stringify(value)}, it has to be ${rules[key][1]}${typeof value === 'string' && rules[key][1].startsWith('one of') ? guess(value, rules[key][1].slice(8).split(', ')).replace(/\?$/, '') : ''}`,
        );
    }
    return undefined;
  };
  const listOf = (what) => (edit[what] === undefined ? [] : Array.isArray(edit[what]) ? edit[what] : (say(what, 'has to be a list […]'), []));
  const attempt = (where, fn) => {
    try {
      return fn();
    } catch (e) {
      if (!(e instanceof Problem)) throw e;
      return say(where, e.message);
    }
  };
  const soundExists = (where, name) => {
    if (name && findSound(name, path.join(film.work, 'sounds')) === undefined)
      say(
        where,
        `there is no sound ${name}${guess(name, Object.keys(EFFECTS)) || `. There are: ${Object.keys(EFFECTS).join(', ')}, and files in work/sounds`}`,
      );
  };

  look('edit list', edit, TOP_KEYS, {
    title: text,
    format: one(Object.keys(FORMATS)),
    language: text,
    style: one(STYLES),
    pulse: number(0, 3),
    filter: text,
    soundEffects: yes,
    crewHeight: number(80, 700),
  });
  if (edit.words) look('words', edit.words, WORDS);
  if (edit.colors) look('colors', edit.colors, Object.keys(COLORS));

  const scenes = listOf('scenes');
  if (!scenes.length) say('scenes', 'there are none');
  // the same numbers as --plan and --part use: every shot of a montage counts
  const starts = [];
  let count = 0;
  for (const s of scenes) {
    starts.push(count);
    count += s?.type === 'montage' ? Math.max(1, mediaOf(s).length) : 1;
  }
  const ids = new Map();
  const nameOf = (i) => `scene ${starts[i]} (${scenes[i]?.id ?? scenes[i]?.type ?? 'shot'})`;
  scenes.forEach((s, i) => {
    if (s?.id === undefined) return;
    if (ids.has(s.id)) say(nameOf(i), `the id ${s.id} is used twice`);
    ids.set(s.id, starts[i]);
  });
  const sceneExists = (where, x) => {
    if (x !== undefined && !(typeof x === 'number' ? Number.isInteger(x) && x >= 0 && x < count : ids.has(x)))
      say(where, `there is no scene ${x}${typeof x === 'string' && ids.size ? guess(x, [...ids.keys()]) : ''}`);
  };
  const crewExists = (where, crew) =>
    crew.forEach((member, i) => {
      const p = typeof member === 'string' ? {file: member} : member;
      look(`${where} ${p?.name ?? i + 1}`, p, PERSON_KEYS, PERSON);
      if (typeof p?.file !== 'string') say(`${where} ${i + 1}`, 'needs a file from work/people');
      else if (
        ![path.join(film.work, 'people', p.file), path.join(film.work, 'people', `${p.file}.png`), path.join(film.trip, p.file)].some((f) => fs.existsSync(f))
      )
        say(`${where} ${p.name ?? p.file}`, `there is no work/people/${p.file}.png`);
    });

  const route = listOf('route');
  const checkStop = (where, stop, rules = STOP) => {
    look(where, stop, STOP_KEYS, rules);
    if (stop?.place ? !film.places.has(stop.place) : !stop?.gps)
      say(
        where,
        stop?.place
          ? `there is no place ${stop.place} in work/shots.json, use gps [latitude, longitude]`
          : 'needs gps [latitude, longitude] or a place like "L3"',
      );
  };
  route.forEach((stop, i) => checkStop(`route, stop ${stop?.name ?? i + 1}`, stop));
  crewExists('crew', listOf('crew'));

  const shots = new Map(); // shot → where it is used
  const checkText = (where, t, known = TEXT_KEYS) => {
    look(where, t, known, TEXT);
    if (typeof t?.text !== 'string') say(where, 'needs a text');
    soundExists(where, t?.sound);
  };
  scenes.forEach((s, i) => {
    const where = nameOf(i);
    const type = s?.type ?? 'shot';
    if (!TYPES.includes(type)) return say(where, `there is no scene type ${type}${guess(type, TYPES) || `. There are: ${TYPES.join(', ')}`}`);
    const single = ['shot', 'kaleidoscope'].includes(type);
    look(where, s, ['type', ...SCENE_KEYS[type]], single ? {...SCENE, ...SHOT, fadeOut: SCENE.fadeOut} : SCENE);
    const media = mediaOf(s);
    const [least, most] = NEEDS[type] ?? [0, 0];
    if (media.length < least || media.length > most)
      say(where, `${type} needs ${least === most ? least || 'no' : `${least} to ${most}`} shot${most === 1 ? '' : 's'} in media, it has ${media.length}`);
    for (const m of media) {
      if (typeof m.shot !== 'string') say(where, 'every shot in media needs its number, for example "P012" or {"shot": "V003", "from": 2}');
      else if (attempt(where, () => sourceOf(film, m.shot))) shots.set(m.shot, [...(shots.get(m.shot) ?? []), {where, type, item: single ? {...s, ...m} : m}]);
      look(
        `${where}, ${m.shot}`,
        m,
        ['shot', ...(type === 'montage' ? SCENE_KEYS.shot.filter((k) => !['type', 'media', 'id'].includes(k)) : SHOT_KEYS)],
        type === 'montage' ? {...SCENE, ...SHOT} : SHOT,
      );
    }
    const join = typeof s.transition === 'string' ? {type: s.transition} : s.transition;
    if (join !== undefined) {
      look(`${where}, transition`, join, TRANSITION_KEYS, JOIN);
      if (!join?.type) say(`${where}, transition`, 'needs a type');
      soundExists(`${where}, transition`, join?.sound);
    }
    if (s.texts !== undefined && !Array.isArray(s.texts)) say(where, 'texts has to be a list […]');
    else for (const t of s.texts ?? []) checkText(`${where}, text ${JSON.stringify(t?.text ?? '')}`, t);

    if (s.layout === 'big' && media.length < 2) say(where, 'the layout big needs at least two shots');
    if (type === 'montage' && 'beats' in s) say(where, 'the length of a montage is step (beats per shot), not beats');
    if (['sticker', 'title', 'stripes'].includes(type) && s.text !== undefined && typeof s.text !== 'string') say(where, 'text has to be a text');
    if (['title', 'stripes'].includes(type) && !s.text) say(where, `${type} needs a text`);
    if (type === 'chat') {
      if (!Array.isArray(s.messages) || !s.messages.length)
        say(where, 'chat needs messages, for example [{"text": "Hi!", "at": 0}, {"text": "Hello", "at": 1.5, "who": "me"}]');
      else
        s.messages.forEach(
          (m, j) => (
            look(`${where}, message ${j + 1}`, m, ['text', 'at', 'who'], {text, at: TEXT.at}),
            typeof m?.text === 'string' || say(`${where}, message ${j + 1}`, 'needs a text')
          ),
        );
    }
    if (type === 'travel') {
      if (route.length < 2) say(where, 'travel needs route at the top of the edit list with at least two stops');
      else if (!(Number.isInteger(s.leg ?? 0) && (s.leg ?? 0) < route.length - 1))
        say(where, `there is no leg ${s.leg}, the route has legs 0 to ${route.length - 2}`);
    }
    if (type === 'route' && route.length < 2) say(where, 'needs route at the top of the edit list with at least two stops');
    if (type === 'map') {
      if (!Array.isArray(s.stops) || !s.stops.length) say(where, 'map needs stops, for example ["Lisbon", "L3"]');
      else
        for (const x of s.stops)
          typeof x === 'string'
            ? route.some((r) => r?.name === x) ||
              film.places.has(x) ||
              say(where, `the map does not know the stop ${x}, use a name from route, a place like "L3" or an object with gps`)
            : checkStop(`${where}, stop ${x?.name ?? ''}`, x, {...STOP, by: vehicleOnMap});
    }
    if (s.crew !== undefined) Array.isArray(s.crew) ? crewExists(`${where}, crew`, s.crew) : say(where, 'crew has to be a list […]');
    if (type === 'cast' && !(s.crew ?? edit.crew)?.length) say(where, 'cast needs crew: people cut out into work/people');
    if (type === 'cast')
      for (const name of Object.keys(s.lines ?? {}))
        if (!(s.crew ?? edit.crew ?? []).some((p) => p?.name === name)) say(where, `lines: nobody in crew is called ${name}`);
    if (type === 'rewind' && !starts[i]) say(where, 'rewind needs some film before it');
    for (const m of (type === 'rewind' && s.moments) || []) {
      const x = typeof m === 'object' ? m : {scene: m};
      look(`${where}, moments`, x, ['shot', 'scene', 'from', 'to', 'weight'], {from: TIME, to: TIME, weight: number(0.01, 100)});
      if (x.shot === undefined) sceneExists(`${where}, moments`, x.scene);
    }
    return undefined;
  });

  listOf('layers').forEach((t) => {
    const where = `layer ${JSON.stringify(t?.text ?? '')}`;
    checkText(where, t, LAYER_KEYS);
    sceneExists(where, t?.fromScene);
    sceneExists(where, t?.toScene);
  });
  listOf('music').forEach((m, i) => {
    const where = `music ${m?.file ?? i + 1}`;
    look(where, m, MUSIC_KEYS, MUSIC);
    if (typeof m?.file !== 'string') say(where, 'needs a file');
    else attempt('music', () => findSong(film, m.file));
    for (const key of ['fromScene', 'toScene', 'phoneUntil']) sceneExists(where, m?.[key]);
  });
  listOf('sounds').forEach((x, i) => {
    const where = `sounds ${x?.sound ?? i + 1}`;
    look(where, x, SOUND_KEYS, SOUND);
    if (!x?.sound) say(where, 'needs a sound');
    soundExists(where, x?.sound);
    sceneExists(where, x?.at);
  });

  // what the shots themselves allow
  await pool(6, [...shots], async ([shot, uses]) => {
    const info = await infoOf(sourceOf(film, shot));
    for (const {where, type, item} of uses) {
      if (info.type === 'photo') {
        if (type === 'kaleidoscope') say(where, `kaleidoscope works only with a video, ${shot} is a photo`);
        const wrong = ['from', 'to', 'speed', 'ramp', 'trick', 'still'].filter((k) => k in item);
        if (wrong.length) say(where, `${shot} is a photo, ${wrong.join(', ')} only works with a video`);
      } else if (Number(item.from ?? item.still ?? 0) >= info.length) say(where, `${shot} is only ${info.length.toFixed(1)} s long`);
      else if (item.to !== undefined && item.from !== undefined && item.to <= item.from) say(where, `${shot}: to has to be later than from`);
    }
  });

  if (problems.length)
    fail(
      `${problems.length === 1 ? 'One thing in the edit list has' : `${problems.length} things in the edit list have`} to be corrected:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
    );
};

/** Things that would work but probably look or sound wrong. Needs the scenes on their beats. */
export const collectHints = async (film) => {
  const videos = [];
  const short = [];
  let last = null;
  for (const s of film.scenes) {
    for (const t of s.spec.texts ?? []) placeText(film, s, t, textLimit(s));
    for (const item of s.media) if (!('still' in item)) videos.push([s, item]);
    if (s.join.n) {
      if (s.join.type === last && s.i) film.warnings.add(`Scene ${s.i}: the same transition (${last}) twice in a row`);
      last = s.join.type;
    }
    if (s.spec.type === 'travel' && !(s.spec.crew ?? film.edit.crew)?.length) film.warnings.add(`Scene ${s.i}: nobody jumps on board, the film has no crew`);
  }
  await pool(6, videos, async ([s, item]) => {
    if (
      ['shot', 'split', 'title', 'card', 'call', 'stripes', 'chat', 'polaroids', 'wall', 'kaleidoscope'].includes(s.spec.type) &&
      (await infoOf(sourceOf(film, item.shot))).type === 'video'
    )
      await sourceTimes(film, item, s);
  });
  for (const s of film.scenes.filter((x) => x.spec.type === 'shot' && !x.quick)) {
    const [item] = s.media;
    const moving = !('still' in item) && (await infoOf(sourceOf(film, item.shot))).type === 'video';
    const seconds = s.length / FPS;
    if (seconds < (moving ? 2.5 : 2) + (s.spec.texts?.length ? 0.5 : 0) - 0.2) short.push(`${s.i} (${item.shot}, ${seconds.toFixed(1)} s)`);
  }
  if (short.length)
    film.warnings.add(
      `Too short to see anything: ${short.slice(0, 8).join(', ')}${short.length > 8 ? ` and ${short.length - 8} more` : ''}. A photo needs 2 s, a video 2.5 s, with a text half a second more. Quick shots on purpose belong into a montage`,
    );
};
