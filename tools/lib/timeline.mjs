// Puts scenes on the beats of the music. Every length in an edit list is counted in beats of the song that is playing.
import fs from 'node:fs';
import path from 'node:path';
import {analyse, beatTime} from '../beats.mjs';
import {clamp, fail, isSong, list, range, round} from './core.mjs';
import {FPS, mediaOf, timeOf} from './film.mjs';
import {SHOT_KEYS, TRANSITIONS} from './names.mjs';
import {JINGLES} from './sounds.mjs';

export const findSong = (film, name) => {
  const folder = path.join(film.trip, 'music');
  const same = list(folder)
    .filter(isSong)
    .find((f) => f === name || path.parse(f).name === name);
  const found = [same && path.join(folder, same), name, path.join(JINGLES, name), path.join(JINGLES, `${name}.caf`)].find(
    (f) => f && fs.existsSync(f) && fs.statSync(f).isFile(),
  );
  return found ?? fail(`There is no song ${name}. In the music folder: ${list(folder).filter(isSong).join(', ') || 'nothing'}`);
};

/** A montage is only a short way to write several quick shots. */
const unfold = (film) =>
  film.edit.scenes.flatMap((scene) => {
    const spec = {type: 'shot', ...scene};
    if (spec.type !== 'montage') return [{spec}];
    const pulse = spec.pulse ?? film.pulse;
    return mediaOf(spec).map((m, j) => {
      const first = j ? {} : Object.fromEntries(['id', 'transition', 'texts'].filter((k) => k in spec).map((k) => [k, spec[k]]));
      return {
        spec: {type: 'shot', beats: spec.step ?? 0.5, pulse, move: pulse ? ['punch', 'in', 'out'][j % 3] : ['in', 'out'][j % 2], ...m, media: m.shot, ...first},
        quick: true,
      };
    });
  });

/** Works out when every scene starts and ends, on which frames the beats are and how transitions overlap. */
export const layOut = async (film) => {
  const scenes = unfold(film);
  film.ids = new Map();
  scenes.forEach((s, i) => {
    s.i = i;
    s.media = mediaOf(s.spec);
    // a scene with one shot can say everything about it directly: {"media": "V003", "from": 2, "to": 6}
    if (['shot', 'kaleidoscope'].includes(s.spec.type) && s.media.length)
      s.media[0] = {...Object.fromEntries(SHOT_KEYS.filter((k) => k in s.spec).map((k) => [k, s.spec[k]])), ...s.media[0]};
    if (film.pulse !== 1 || 'pulse' in s.spec) s.spec.pulse ??= film.pulse;
    if (s.spec.id) film.ids.set(s.spec.id, i);
  });
  film.where = (x, who) => (typeof x === 'number' ? x : (film.ids.get(x) ?? fail(`${who}: there is no scene with the id ${x}`)));
  film.songs = [];
  for (const m of film.edit.music ?? []) {
    const file = findSong(film, m.file ?? fail('Every song in music needs a file'));
    film.songs.push({...m, file, beat: await analyse(file), from: film.where(m.fromScene ?? 0, 'music'), first: Math.trunc(m.fromBeat ?? 0)});
  }

  let t = 0;
  let song = null;
  let beat = 0;
  for (const s of scenes) {
    for (const x of film.songs)
      if (x.from === s.i) {
        song = x;
        beat = x.first;
        x.start = t;
      }
    s.song = song;
    s.start = t;
    s.beat = song ? beat : null;
    const {seconds, exact} = s.spec;
    let {beats} = s.spec;
    if (seconds !== undefined && song && !exact) {
      // a length in seconds is rounded to the nearest half beat
      let b = beat;
      while (beatTime(song.beat, b) - beatTime(song.beat, beat) < Number(seconds) - 15 / song.beat.tempo) b += 0.5;
      beats = Math.max(0.5, b - beat);
    }
    if (seconds !== undefined && (!song || exact)) t += Number(seconds);
    else if (song) {
      const next = beat + Number(beats ?? 2);
      t += beatTime(song.beat, next) - beatTime(song.beat, beat);
      beat = next;
    } else t += Number(beats ?? 2) * 0.5;
    s.end = t;
  }
  film.scenes = scenes;
  film.length = Math.round(t * FPS);
  film.marks = [...scenes.map((s) => Math.round(s.start * FPS)), film.length];

  for (const s of scenes) {
    const wish = s.spec.transition ?? 'cut';
    const spec = typeof wish === 'string' ? {type: wish} : {...wish};
    const [n, before, sound, volume] = TRANSITIONS[spec.type];
    const own = Math.round(Number(spec.length ?? n));
    s.join = {
      ...spec,
      n: s.i ? own : 0,
      before: s.i ? Math.round((before * own) / Math.max(1, n)) : 0,
      sound: spec.sound === undefined ? (film.edit.soundEffects === false ? null : sound) : spec.sound,
      volume: spec.volume ?? volume,
    };
  }
  const nothing = {n: 0, before: 0};
  scenes.forEach((s, i) => {
    const length = film.marks[i + 1] - film.marks[i];
    const next = scenes[i + 1]?.join ?? nothing;
    const covered = () => s.join.n - s.join.before + next.before;
    if (length < 2) fail(`Scene ${i} is shorter than two frames`);
    if (covered() > length) {
      // a short scene: transitions on both sides get shorter
      const k = length / covered();
      for (const j of [s.join, next])
        if (j.n) {
          const n = Math.max(4, Math.trunc(j.n * k));
          j.before = Math.min(n - 1, Math.round((j.before * n) / j.n));
          j.n = n;
        }
      if (covered() > length) fail(`Scene ${i} is too short for transitions on both sides, use cut on one of them`);
    }
  });
  scenes.forEach((s, i) => {
    const next = scenes[i + 1]?.join ?? nothing;
    s.length = film.marks[i + 1] - film.marks[i];
    s.lead = s.join.before;
    s.tail = next.n - next.before;
    s.n = s.length + s.lead + s.tail;
    s.hits = [s.lead];
    if (s.song) {
      const from = beatTime(s.song.beat, s.beat);
      for (let b = Math.floor(s.beat) + 1; beatTime(s.song.beat, b) - from < s.end - s.start - 0.02; b++)
        s.hits.push(s.lead + Math.round((beatTime(s.song.beat, b) - from) * FPS));
    }
  });
};

/** How many frames x beats take, counted from the start of a scene. */
export const beatsToFrames = (s, x) => Math.round((s.song ? beatTime(s.song.beat, s.beat + Number(x)) - beatTime(s.song.beat, s.beat) : Number(x) * 0.5) * FPS);

/** Texts are gone a moment before the next picture has taken over. */
export const textLimit = (s) => clamp(s.n - Math.floor(s.tail / 2), 6, s.n);
/** A text with its frames inside a scene that shows `n` frames. */
export const placeText = (film, s, text, n) => {
  const at = s.lead + beatsToFrames(s, text.at ?? 0);
  const end = Math.min(n, 'beats' in text ? at + beatsToFrames(s, text.beats) : n);
  if (end - at < 14) film.warnings.add(`The text "${text.text}" is visible for only ${round((end - at) / FPS, 1)} s, nobody can read it`);
  const {at: _at, beats: _beats, sound: _sound, ...rest} = text;
  return {
    ...rest,
    at,
    n: Math.max(6, end - at),
    hits: (text.pulse ?? s.spec.pulse ?? film.pulse) ? s.hits.filter((h) => at < h && h < end).map((h) => h - at) : [],
  };
};

/** Texts that stay over several scenes. */
export const placeLayer = (film, layer) => {
  const s = film.scenes[film.where(layer.fromScene ?? 0, 'layers')];
  const at = film.marks[s.i] + beatsToFrames(s, layer.at ?? 0);
  const end = 'toScene' in layer ? film.marks[film.where(layer.toScene, 'layers') + 1] : at + beatsToFrames(s, layer.beats ?? 4);
  const song = s.song;
  const all = song
    ? range(song.beat.beats.length - song.first).map(
        (b) => Math.round((song.start + beatTime(song.beat, song.first + b) - beatTime(song.beat, song.first)) * FPS) - at,
      )
    : [];
  const {fromScene: _f, toScene: _t, beats: _b, sound: _s, ...rest} = layer;
  return {...rest, at, n: Math.max(6, end - at), hits: (layer.pulse ?? film.pulse) ? all.filter((h) => h > 0 && h < end - at) : []};
};

/** From when a song plays, how long it has to play and how much of it is left from its first beat. */
export const songSpan = (film, song) => {
  const next = film.songs[film.songs.indexOf(song) + 1];
  const end = 'toScene' in song ? film.scenes[film.where(song.toScene, 'music')].end : next ? next.start : film.length / FPS;
  return {start: song.start, end, needed: end - song.start, left: song.beat.length - beatTime(song.beat, song.first)};
};

export const printPlan = (film) => {
  for (const s of film.scenes)
    console.log(
      `${String(s.i).padStart(3)} ${s.start.toFixed(2).padStart(7)} s ${(s.length / FPS).toFixed(1).padStart(5)} s  ${s.spec.type.padEnd(12)} ${(s.join.n ? s.join.type : '-').padEnd(9)} ${(s.spec.id ?? '').padEnd(12)} ${s.media.map((m) => m.shot).join(' ')}`.slice(
        0,
        170,
      ),
    );
  for (const song of film.songs) {
    const {start, needed, left} = songSpan(film, song);
    console.log(
      `music ${path.parse(song.file).name.padEnd(24)} from ${start.toFixed(1)} s, plays ${needed.toFixed(1)} s, has ${left.toFixed(1)} s, ${song.beat.tempo.toFixed(0)} beats per minute${left >= needed - 0.3 ? '' : '   *** TOO SHORT, add another song ***'}`,
    );
  }
  console.log(`total ${round(film.length / FPS, 1)} s, ${film.scenes.length} cuts, ${round(film.length / FPS / film.scenes.length, 1)} s per shot on average`);
};

/** On which day every scene before `end` happens. Shots borrowed for a title or a memory would jump in time, so only the longest run that goes forward counts. */
export const daysOf = (film, end) => {
  const day = film.scenes.slice(0, end).map(
    (s) =>
      s.media
        .map((m) => timeOf(film, m.shot))
        .find(Boolean)
        ?.slice(0, 10) ?? null,
  );
  const dated = range(end).filter((i) => day[i]);
  const best = new Map();
  for (const i of dated) {
    const before = dated.filter((j) => j < i && day[j] <= day[i]).reduce((a, j) => (a === null || best.get(j).n >= best.get(a).n ? j : a), null);
    best.set(i, {n: 1 + (before === null ? 0 : best.get(before).n), before});
  }
  const run = [];
  for (let i = dated.reduce((a, j) => (a === null || best.get(j).n > best.get(a).n ? j : a), null); i !== null; i = best.get(i).before) run.unshift(i);
  const out = [];
  for (const i of range(end)) {
    const next = run.find((j) => j >= i);
    const last = run.findLast((j) => j <= i);
    const value = day[next] ?? day[last] ?? '';
    out.push(out.length && out.at(-1) > value ? out.at(-1) : value);
  }
  return out;
};
