// Everything the parts of the film builder share: names, defaults and the trip that is being edited.
import fs from 'node:fs';
import path from 'node:path';
import {ROOT, fail, isVideo, list, readJson} from './core.mjs';
import {videoInfo} from './ffmpeg.mjs';
import {COLORS, FORMATS} from './names.mjs';
import {photoInfo} from './pictures.mjs';

export const FPS = 30;

/** Shots of a scene as objects: "V003" becomes {shot: "V003"}. */
export const mediaOf = (scene) =>
  (scene.media === undefined ? [] : Array.isArray(scene.media) ? scene.media : [scene.media]).map((m) => (typeof m === 'string' ? {shot: m} : {...m}));

const readList = (file) => {
  if (!fs.existsSync(file)) fail(`There is no edit list ${file}`);
  try {
    return readJson(file);
  } catch (e) {
    return fail(`${path.basename(file)} is not valid JSON: ${e.message}`);
  }
};

/** Opens an edit list and the trip it belongs to. */
export const openFilm = (file) => {
  const edit = readList(file);
  const work = path.dirname(path.resolve(file));
  // a long film can keep its chapters in files of their own: "scenes": ["edit/start.json", "edit/ports.json"]
  if (Array.isArray(edit.scenes)) edit.scenes = edit.scenes.flatMap((s) => (typeof s === 'string' ? readList(path.join(work, s)) : [s]));
  const trip = path.dirname(work);
  const cache = path.join(work, 'film');
  if (!fs.existsSync(path.join(trip, 'originals'))) fail('An edit list belongs into the work folder of a trip: trips/NAME/work/edit-short.json');
  fs.mkdirSync(cache, {recursive: true});
  const [width, height] = FORMATS[edit.format] ?? FORMATS.portrait;
  const shotsFile = path.join(work, 'shots.json');
  const {shots, places} = fs.existsSync(shotsFile) ? readJson(shotsFile) : {shots: [], places: []};
  const notes = new Map();
  for (const f of list(path.join(work, 'notes'))
    .filter((n) => n.endsWith('.jsonl'))
    .sort())
    for (const line of fs.readFileSync(path.join(work, 'notes', f), 'utf8').split(/\r?\n/)) {
      try {
        const n = JSON.parse(line);
        notes.set(n.id, n);
      } catch {
        // an empty or broken line, preview --merge reports those
      }
    }
  return {
    edit,
    work,
    trip,
    cache,
    width,
    height,
    notes,
    // edit-short.json has its own timeline-short.json and picture-short.mp4, so that two films of one trip do not mix
    suffix: path
      .parse(file)
      .name.replace(/^edit(?=-|$)/, '')
      .replace(/^(?!-|$)/, '-'),
    colors: {...COLORS, ...edit.colors},
    byId: new Map(shots.map((s) => [s.id, s])),
    byFile: new Map(shots.map((s) => [s.file, s])),
    places: new Map(places.map((p) => [p.id, p.gps])),
    pulse: Number(edit.pulse ?? 1),
    warnings: new Set(),
  };
};

/** Finds a file by the number of a shot, by its name in originals or by a path inside the project. */
export const sourceOf = (film, shot) => {
  const name = film.byId.get(shot)?.file ?? shot;
  const found = [path.join(film.trip, 'originals', name), path.join(film.work, name), path.join(film.trip, name), path.join(ROOT, name)].find(
    (f) => fs.existsSync(f) && fs.statSync(f).isFile(),
  );
  return found ?? fail(`There is no shot ${shot}`);
};
export const noteOf = (film, shot) => film.notes.get(shot) ?? film.notes.get(film.byFile.get(shot)?.id) ?? {};
export const timeOf = (film, shot) => (film.byId.get(shot) ?? film.byFile.get(shot))?.time ?? null;

const known = new Map();
/** Size, length and kind of a photo or video. */
export const infoOf = (file) => {
  if (!known.has(file)) known.set(file, isVideo(file) ? videoInfo(file) : photoInfo(file));
  return known.get(file);
};
