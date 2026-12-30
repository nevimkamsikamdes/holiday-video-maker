// Moves everything from drop-here into a trip folder. Deletes nothing, overwrites nothing.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {CORES, ROOT, WINDOWS, fail, isPhoto, isSong, isVideo, list, options, pool, run, show, start} from './lib/core.mjs';
import {photoInfo, sharp} from './lib/pictures.mjs';
import {readVideo, tripDays} from './preview.mjs';

const HELP = `Moves everything from drop-here into a trip. Run it again whenever more photos arrive.

  node tools/import.mjs greece            a new trip, year and month come from the photos: trips/2026-08-greece
  node tools/import.mjs 2026-08-greece    more photos for a trip that is already there

Zip files are unpacked first. Then everything finds its place in trips/NAME:
  originals      photos and videos
  music          songs
  work/people    people without a background, cut out on a phone (transparent PNG)
  voice          recordings from the folder drop-here/voice
  extras         the same file a second time, the phone's notes about edits, unpacked zip files`;

const digest = async (file) => {
  const h = crypto.createHash('sha1');
  for await (const chunk of fs.createReadStream(file)) h.update(chunk);
  return h.digest('hex');
};
const move = (from, to) => {
  try {
    fs.renameSync(from, to);
  } catch (e) {
    if (e.code !== 'EXDEV') throw e;
    fs.copyFileSync(from, to); // another disk: copy, check the size, only then remove
    if (fs.statSync(from).size !== fs.statSync(to).size) throw e;
    fs.unlinkSync(from);
  }
};
const walk = (dir) => fs.readdirSync(dir, {withFileTypes: true}).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const isJunk = (file) => /^(\..*|desktop\.ini|thumbs\.db)$/i.test(path.basename(file));
/** A name that is not taken yet: IMG_1.jpg, IMG_1_2.jpg, … */
const freeName = (dir, name) => {
  const {name: base, ext} = path.parse(name);
  for (let i = 1; ; i++) {
    const target = path.join(dir, i === 1 ? name : `${base}_${i}${ext}`);
    if (!fs.existsSync(target)) return target;
  }
};

/** Unpacks a zip file into a new folder next to it. Returns false when that does not work. */
const unpack = async (zip) => {
  const dir = freeName(path.dirname(zip), path.parse(zip).name);
  // the program that comes with Windows cannot read every letter in a path, so it works inside the folder and gets a plain name
  const inside = path.join(dir, 'zip-being-unpacked.zip');
  fs.mkdirSync(dir);
  fs.renameSync(zip, inside);
  const [program, option] =
    process.platform === 'linux' ? ['unzip', '-q'] : [WINDOWS ? path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar', '-xf'];
  const fine = await run(program, [option, path.basename(inside)], {cwd: dir}).then(
    () => true,
    () => false,
  );
  fs.renameSync(inside, zip);
  if (!fine) fs.rmSync(dir, {recursive: true, force: true});
  return fine;
};

/** A picture with a transparent background is a person who was cut out on a phone. */
const isCutOut = async (file) => {
  if (!/\.(png|webp)$/i.test(file)) return false;
  try {
    return (await sharp(file).metadata()).hasAlpha && !(await sharp(file).stats()).isOpaque;
  } catch {
    return false;
  }
};

/** When a photo or video was taken, or at least saved. */
const timeOf = async (file) => {
  const {time, utc} = await (isPhoto(file) ? photoInfo : readVideo)(file).catch(() => ({}));
  return time ?? utc ?? fs.statSync(file).mtime.toISOString();
};
/** Of the same photo twice, the one that still has its name from the camera stays: rather IMG_1234.jpg than b.jpg or IMG_1234 copy.jpg. */
const byName = (a, b) => {
  const [x, y] = [a, b].map((f) => path.parse(f).name);
  return /\d{4}/.test(y) - /\d{4}/.test(x) || x.length - y.length || (a < b ? -1 : 1);
};

/** `newName`: a new trip gets the year and month of its photos in front of the name. */
export const importTrip = async (wanted, {from = path.join(ROOT, 'drop-here'), newName = false} = {}) => {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(wanted)) fail('Write the name in small letters without spaces and accents, for example greece');
  fs.mkdirSync(from, {recursive: true});
  const trips = list(path.join(ROOT, 'trips'));
  const complete = !newName || /^\d{4}-/.test(wanted) || trips.includes(wanted);
  const known = !complete && trips.find((t) => t.replace(/^\d{4}-\d\d-/, '') === wanted);
  if (known) fail(`There is already trips/${known}. More photos for it: node tools/import.mjs ${known}. Another trip needs another name.`);

  const left = [];
  const zips = [];
  for (const zip of walk(from).filter((f) => /\.zip$/i.test(f) && !isJunk(f))) {
    console.log(`Unpacking ${path.basename(zip)} …`);
    if (await unpack(zip)) zips.push(zip);
    else left.push(`${path.basename(zip)} (cannot be unpacked)`);
  }
  const files = walk(from).filter((f) => !isJunk(f) && !/\.zip$/i.test(f));
  const shots = files.filter((f) => isPhoto(f) || isVideo(f));
  const times = new Map(await pool(CORES, shots, async (f) => [f, await timeOf(f)]));
  if (!complete && !shots.length) fail(`There are no photos or videos in ${show(from)} yet`);
  const month = () => tripDays([...times.values()].map((time) => ({time})))[0].slice(0, 7);
  const trip = path.join(ROOT, 'trips', complete ? wanted : `${month()}-${wanted}`);
  const originals = path.join(trip, 'originals');
  fs.mkdirSync(originals, {recursive: true});
  const bySize = new Map();
  const remember = (file) => bySize.set(fs.statSync(file).size, [...(bySize.get(fs.statSync(file).size) ?? []), file]);
  list(originals).forEach((f) => remember(path.join(originals, f)));

  const count = {originals: 0, music: 0, voice: 0, 'work/people': 0, extras: 0};
  const put = (file, where) => {
    const dir = path.join(trip, where);
    fs.mkdirSync(dir, {recursive: true});
    const target = freeName(dir, path.basename(file));
    move(file, target);
    count[where]++;
    return target;
  };

  const empty = fs
    .readdirSync(from, {withFileTypes: true})
    .filter((e) => e.isDirectory() && !files.some((f) => f.startsWith(path.join(from, e.name) + path.sep)))
    .map((e) => e.name);
  for (const zip of zips) put(zip, 'extras');
  const [added, copies] = [[], []];
  for (const file of files.sort(byName)) {
    const folder = path.relative(from, file).split(path.sep)[0].toLowerCase();
    let where = null;
    if (isSong(file)) where = folder === 'voice' ? 'voice' : 'music';
    else if (/\.(aae|xmp|json)$/i.test(file)) where = 'extras';
    else if (isPhoto(file) && (folder === 'people' || (await isCutOut(file)))) where = 'work/people';
    else if (isPhoto(file) || isVideo(file)) where = 'originals';
    if (!where) {
      left.push(path.basename(file));
      continue;
    }
    if (where === 'originals') {
      const same = bySize.get(fs.statSync(file).size) ?? [];
      const mine = same.length ? await digest(file) : '';
      for (const other of same)
        if (where === 'originals' && (await digest(other)) === mine) {
          where = 'extras';
          copies.push(`${path.basename(file)} (like ${path.basename(other)})`);
        }
    }
    const target = put(file, where);
    if (where === 'originals') {
      remember(target);
      added.push(file);
    }
  }
  for (const e of fs.readdirSync(from, {withFileTypes: true})) {
    const dir = path.join(from, e.name);
    if (e.isDirectory() && !empty.includes(e.name) && walk(dir).every(isJunk)) fs.rmSync(dir, {recursive: true});
  }

  const some = (texts) => `${texts.slice(0, 10).join(', ')}${texts.length > 10 ? ` and ${texts.length - 10} more` : ''}`;
  const videos = added.filter(isVideo).length;
  const days = [...new Set(added.map((f) => times.get(f).slice(0, 10)))].sort();
  const when = days.length > 1 ? ` from ${days.length} days between ${days[0]} and ${days.at(-1)}` : days.length ? ` from ${days[0]}` : '';
  console.log(`${show(trip)}: ${added.length - videos} new photos and ${videos} new videos${when}; put aside into extras: ${count.extras}`);
  if (copies.length) console.log(`the same file twice, one is enough: ${some(copies)}`);
  if (count.music) console.log(`songs: ${count.music} (${show(path.join(trip, 'music'))})`);
  if (count.voice) console.log(`voice recordings: ${count.voice} (${show(path.join(trip, 'voice'))})`);
  if (count['work/people']) console.log(`people without a background: ${count['work/people']} (${show(path.join(trip, 'work', 'people'))})`);
  if (empty.length) console.log(`NOTE: empty folders in ${show(from)}, the export has probably not finished yet: ${empty.join(', ')}`);
  if (left.length) console.log(`Left in ${show(from)}, there is no use for it: ${some(left)}`);
  return trip;
};

await start(import.meta.url, async () => importTrip(options(HELP)._[0], {newName: true}));
