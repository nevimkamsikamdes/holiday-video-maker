// Prepares contact sheets so that a small, cheap model can look at every photo and video. Judges nothing itself.
import fs from 'node:fs';
import path from 'node:path';
import {CORES, MAC, clamp, isPhoto, isVideo, list, options, pool, range, readJson, round, show, start, tripDir, writeJson} from './lib/core.mjs';
import {ffmpeg, make, samples, videoFrame, videoInfo} from './lib/ffmpeg.mjs';
import {hasSwift, swift} from './lib/mac.mjs';
import {hasModels, speechParts} from './lib/models.mjs';
import {isScreenSize, photoInfo, readTime, sharp, sheet, stack, thumb} from './lib/pictures.mjs';

const HELP = `Prepares contact sheets of a trip and later joins the notes of the helpers.

  node tools/preview.mjs trips/2026-08-greece            makes the sheets and the list of jobs for the helpers
  node tools/preview.mjs trips/2026-08-greece --merge    joins their notes and tells what is missing

When more photos arrive, run the first step again: old shots keep their numbers and notes, only new sheets appear.

The first step writes into trips/NAME/work:
  shots.json      every shot: id (P001 photo, V001 video), file, time, place, length, size, what can be heard
  sheets/         photos 12 on a sheet, videos as rows of frames over time
  jobs.json       which helper looks at which sheets
The second step reads notes/*.jsonl and writes:
  selection.md    overview for the director: by day and place, best first, natural transitions, what does not belong`;

const PER_SHEET = 12;
const PHOTO_SHEETS = 7; // sheets for one helper
const VIDEO_SHEETS = 8;
const WIDTH = 2376;

const kilometres = ([a, b], [c, d]) => {
  const r = Math.PI / 180;
  return 12742 * Math.asin(Math.sqrt(Math.sin(((c - a) * r) / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2));
};
const epoch = (time, zone) => Date.parse(`${time}${zone ?? '+00:00'}`);
const inZone = (ms, zone) => {
  const [, sign, h, m] = zone.match(/([+-])(\d\d):?(\d\d)/);
  return new Date(ms + (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) * 60000).toISOString().slice(0, 19);
};
const localZone = (ms) => {
  const m = -new Date(ms).getTimezoneOffset();
  return `${m < 0 ? '-' : '+'}${String(Math.floor(Math.abs(m) / 60)).padStart(2, '0')}:${String(Math.abs(m) % 60).padStart(2, '0')}`;
};

export const readVideo = async (file) => {
  const v = await videoInfo(file);
  const t = v.tags;
  const place = (t['com.apple.quicktime.location.ISO6709'] ?? t.location ?? '').match(/([+-][\d.]+)([+-][\d.]+)/);
  const local = t['com.apple.quicktime.creationdate'];
  const zone = local?.match(/([+-]\d\d):?(\d\d)$/);
  const camera = t['com.apple.quicktime.model'] || t['com.android.version'] || t.make || t.model || t.firmware || readTime(t.creation_time); // chat apps and downloads remove all of this
  const recording = /^(RPReplay|screen[-_ ]?rec)/i.test(path.basename(file)) || (!camera && isScreenSize(v.width, v.height));
  return {
    type: 'video',
    width: v.width,
    height: v.height,
    time: readTime(local),
    utc: readTime(local) ? null : readTime(t.creation_time),
    zone: zone ? `${zone[1]}:${zone[2]}` : null,
    gps: place ? [round(Number(place[1]), 5), round(Number(place[2]), 5)] : null,
    length: round(v.length, 1),
    fps: Math.round(v.fps),
    hdr: v.hdr,
    sound: v.sound,
    warnings: recording ? ['screen recording'] : camera ? [] : ['no camera'],
  };
};

/** Photos without a stored time get the date of the file, moved to the time zone of the nearest known shot. */
const fillTimes = (fresh, all, originals) => {
  const known = all.filter((x) => x.time && x.zone).map((x) => [epoch(x.time, x.zone), x.zone]);
  for (const x of fresh) {
    const utc = x.utc;
    delete x.utc;
    if (x.time) continue;
    const st = fs.statSync(path.join(originals, x.file));
    const ms = utc ? epoch(utc) : Math.min(st.birthtimeMs || st.mtimeMs, st.mtimeMs);
    const zone = known.length ? known.reduce((a, b) => (Math.abs(b[0] - ms) < Math.abs(a[0] - ms) ? b : a))[1] : localZone(ms);
    x.time = inZone(ms, zone);
    x.guessedTime = true;
  }
};
/** The holiday is the longest run of days with photos, with gaps of four days at most. */
export const tripDays = (shots) => {
  const count = {};
  for (const x of shots) count[x.time.slice(0, 10)] = (count[x.time.slice(0, 10)] ?? 0) + 1;
  const runs = [];
  for (const day of Object.keys(count).sort()) {
    const last = runs.at(-1);
    if (last && (Date.parse(day) - Date.parse(last.at(-1))) / 864e5 <= 4) last.push(day);
    else runs.push([day]);
  }
  const total = (r) => r.reduce((sum, d) => sum + count[d], 0);
  return runs.reduce((a, b) => (total(b) > total(a) ? b : a), runs[0] ?? []);
};

/** Where something can be heard. Models that look at pictures cannot hear, so it is written next to the video. */
const listen = async (videos, originals, work) => {
  const heard = new Map(videos.map((v) => [v.id, []]));
  const loud = videos.filter((v) => v.sound);
  if (await hasSwift()) {
    const dir = path.join(work, 'previews', 'sound');
    fs.mkdirSync(dir, {recursive: true});
    await pool(CORES, loud, (v) =>
      make(['-i', path.join(originals, v.file), '-map', '0:a:0', '-ac', 1, '-ar', 48000, path.join(dir, `${v.id}.wav`)], {check: false}),
    );
    const files = list(dir).map((f) => path.join(dir, f));
    for (let i = 0; i < files.length; i += 40)
      for (const line of (await swift('sounds.swift', files.slice(i, i + 40))).split('\n')) {
        const [file, name, from, to] = line.split('\t');
        if (to) heard.get(file.slice(0, -4))?.push([name, Number(from), Number(to)]);
      }
    fs.rmSync(dir, {recursive: true});
  } else if (hasModels()) {
    for (const v of loud)
      heard.set(
        v.id,
        (await speechParts(path.join(originals, v.file)).catch(() => [])).map(([a, b]) => ['speech', a, b]),
      );
  } else if (loud.length) console.log('Speech and laughter are not marked on this computer (the free extra can do it: node tools/setup.mjs --people).');
  for (const v of videos) if (heard.get(v.id).length) v.heard = heard.get(v.id).slice(0, 8);
  // below this level even the loudest setting of the film brings up nothing but noise
  await pool(
    CORES,
    videos.filter((v) => v.heard),
    async (v) => {
      const rate = 8000;
      const x = await samples(path.join(originals, v.file), {rate, filter: 'highpass=f=110'});
      for (const h of v.heard) {
        const part = x.subarray(Math.floor(h[1] * rate), Math.ceil(h[2] * rate));
        const level = 10 * Math.log10(part.reduce((sum, a) => sum + a * a, 0) / Math.max(1, part.length) + 1e-9);
        if (level < -41) h[0] = `very quiet ${h[0]}`;
      }
    },
  );
};

/** Where the camera swings, where something covers it and where it is dark. The best transitions come from there. */
const watch = async (v, originals) => {
  const filter = 'scale=192:-2:flags=area,format=yuv420p,signalstats,blurdetect=low=0.03:high=0.08:block_width=32:block_height=32,metadata=print:file=-';
  const {stdout} = await ffmpeg(
    ['-v', 'error', ...(MAC ? ['-hwaccel', 'videotoolbox'] : []), '-i', path.join(originals, v.file), '-an', '-vf', filter, '-f', 'null', '-'],
    {check: false},
  );
  const frames = [];
  for (const line of stdout.split('\n')) {
    const t = line.match(/pts_time:([\d.]+)/);
    const value = line.split('=')[1]?.trim();
    if (t) frames.push({t: Number(t[1]), light: 128, change: 0, blur: 5});
    else if (!frames.length) continue;
    else if (line.includes('signalstats.YAVG=')) frames.at(-1).light = Number(value);
    else if (line.includes('signalstats.YDIF=')) frames.at(-1).change = Number(value);
    else if (line.includes('blur=')) frames.at(-1).blur = /nan/i.test(value) ? 99 : Number(value);
  }
  const parts = (test, least) => {
    const found = [];
    frames.forEach((f, i) => {
      if (!test(f)) return;
      if (found.length && i - found.at(-1)[1] <= 3) found.at(-1)[1] = i;
      else found.push([i, i]);
    });
    return found.filter(([a, b]) => b - a + 1 >= least).map(([a, b]) => [round(frames[a].t, 1), round(frames[b].t, 1)]);
  };
  const moments = {swish: parts((f) => f.change > 19, 4), covered: parts((f) => f.blur > 12 && f.light >= 40, 2), dark: parts((f) => f.light < 40, 3)};
  v.moments = Object.fromEntries(Object.entries(moments).filter(([, p]) => p.length));
};
const momentText = (v) =>
  Object.entries(v.moments ?? {})
    .map(
      ([k, p]) =>
        `${k.toUpperCase()} ${p
          .slice(0, 4)
          .map(([a, b]) => `${a}-${b}`)
          .join(', ')} s`,
    )
    .join('   ');
const heardText = (v) =>
  (v.heard ?? [])
    .slice(0, 5)
    .map(([n, a, b]) => `${n} ${Math.floor(a)}-${Math.ceil(b)} s`)
    .join(', ');

/** Frames of one video in rows, left to right as they go in time. */
const strip = async (v, originals) => {
  const portrait = v.height > v.width;
  const [columns, w, h] = portrait ? [10, 232, 412] : [6, 388, 218];
  const rows = clamp(Math.ceil(v.length / (portrait ? 20 : 12)), 1, 4);
  const count = v.length < 3 && !portrait ? 4 : columns * rows;
  const cells = [];
  for (const i of range(count)) {
    const t = round((v.length * (i + 0.5)) / count, 1);
    const picture = await videoFrame(path.join(originals, v.file), t, [w, h], v.hdr);
    if (picture) cells.push({picture, text: `${t} s`});
  }
  const header = [v.id, `length ${Math.round(v.length)} s`, heardText(v), momentText(v), v.warnings.length ? `CHECK: ${v.warnings.join(', ')}` : '']
    .filter(Boolean)
    .join('   ');
  return sheet(cells, {columns, box: [w, h], size: 22, header, width: WIDTH, quality: 90});
};

export const prepare = async (trip) => {
  const originals = path.join(trip, 'originals');
  const work = path.join(trip, 'work');
  for (const d of ['sheets', 'notes', 'previews']) fs.mkdirSync(path.join(work, d), {recursive: true});
  const listFile = path.join(work, 'shots.json');
  const before = fs.existsSync(listFile) ? readJson(listFile) : {shots: [], places: [], unreadable: []};
  const names = list(originals).sort();
  const old = before.shots.filter((x) => names.includes(x.file));
  const known = new Set(old.flatMap((x) => [x.file, x.live]));
  const fresh = names.filter((n) => !known.has(n) && (isPhoto(n) || isVideo(n)));
  if (!fresh.length && old.length) {
    writeJson(listFile, {...before, shots: old});
    return console.log(
      `Nothing new, ${old.length} shots${before.shots.length > old.length ? `, ${before.shots.length - old.length} are no longer in the folder` : ''}`,
    );
  }
  const unreadable = [];
  const read = (
    await pool(CORES, fresh, async (file) => {
      try {
        return {file, ...(await (isPhoto(file) ? photoInfo : readVideo)(path.join(originals, file)))};
      } catch {
        unreadable.push(file);
        return null;
      }
    })
  ).filter(Boolean);
  // Live Photo: a short video of the same name belongs to its photo
  const photoOf = new Map([...old, ...read].filter((x) => x.type === 'photo').map((x) => [path.parse(x.file).name, x]));
  const added = read.filter((x) => {
    const photo = x.type === 'video' && x.length <= 3.6 && photoOf.get(path.parse(x.file).name);
    if (photo) photo.live = x.file;
    return !photo;
  });
  const all = [...old, ...added];
  fillTimes(added, all, originals);
  const days = tripDays(all);
  for (const x of added) if (x.time.slice(0, 10) < days[0] || x.time.slice(0, 10) > days.at(-1)) x.warnings.push('other date');
  const byTime = (a, b) => (a.time + a.file < b.time + b.file ? -1 : 1);
  all.sort(byTime);
  added.sort(byTime);
  const last = {P: 0, V: 0};
  for (const x of old) last[x.id[0]] = Math.max(last[x.id[0]], Number(x.id.slice(1)));
  for (const x of added) {
    const letter = x.type === 'photo' ? 'P' : 'V';
    x.id = letter + String(++last[letter]).padStart(3, '0');
  }
  const places = before.places; // less than 3 km apart is one place
  for (const x of added.filter((s) => s.gps)) {
    let place = places.find((p) => kilometres(p.gps, x.gps) < 3);
    if (!place) places.push((place = {id: `L${places.length + 1}`, gps: x.gps, shots: 0}));
    place.shots++;
    x.place = place.id;
  }
  const photos = added.filter((x) => x.type === 'photo');
  const videos = added.filter((x) => x.type === 'video');
  console.log(`Looking through ${photos.length} photos and ${videos.length} videos …`);
  await listen(videos, originals, work);
  await pool(Math.ceil(CORES / 2), videos, (v) => watch(v, originals));

  const highest = (dir, kind) => Math.max(0, ...list(path.join(work, dir)).map((f) => Number(f.match(new RegExp(`^${kind}-(\\d+)`))?.[1] ?? 0)));
  const first = {
    photos: highest('sheets', 'photos'),
    videos: highest('sheets', 'videos'),
    photoNotes: highest('notes', 'photos'),
    videoNotes: highest('notes', 'videos'),
  };
  const number = (n) => String(n).padStart(2, '0');
  const thumbs = await pool(MAC ? 8 : 4, photos, async (x) => ({
    picture: await thumb(path.join(originals, x.file), 570, 440).catch(() => null),
    text: x.id + (x.warnings.length ? `  CHECK: ${x.warnings.join(', ')}` : ''),
  }));
  const photoSheets = await pool(4, range(Math.ceil(photos.length / PER_SHEET)), async (i) => {
    const out = path.join(work, 'sheets', `photos-${number(first.photos + i + 1)}.jpg`);
    return {
      file: await sheet(thumbs.slice(i * PER_SHEET, (i + 1) * PER_SHEET), {columns: 4, box: [570, 440], size: 27, out}),
      ids: photos.slice(i * PER_SHEET, (i + 1) * PER_SHEET).map((x) => x.id),
    };
  });
  const strips = await pool(Math.ceil(CORES / 2), videos, (v) => strip(v, originals));
  const groups = []; // strips under each other until the sheet is about 1500 high
  for (const i of range(strips.length)) {
    const {height} = await sharp(strips[i]).metadata();
    if (!groups.length || groups.at(-1).height + height > 1500) groups.push({height: 0, items: []});
    groups.at(-1).height += height;
    groups.at(-1).items.push(i);
  }
  const videoSheets = await pool(4, groups, async (g, i) => ({
    file: await stack(
      g.items.map((k) => strips[k]),
      path.join(work, 'sheets', `videos-${number(first.videos + i + 1)}.jpg`),
    ),
    ids: g.items.map((k) => videos[k].id),
  }));

  const jobs = [];
  const hand = (helper, sheets, size, kind, from) => {
    for (let i = 0; i < sheets.length; i += size) {
      const part = sheets.slice(i, i + size);
      jobs.push({
        helper,
        sheets: part.map((s) => show(s.file)),
        ids: part.flatMap((s) => s.ids),
        writeTo: show(path.join(work, 'notes', `${kind}-${number(from + i / size + 1)}.jsonl`)),
      });
    }
  };
  hand('photo-scout', photoSheets, PHOTO_SHEETS, 'photos', first.photoNotes);
  hand('video-scout', videoSheets, VIDEO_SHEETS, 'videos', first.videoNotes);
  writeJson(listFile, {shots: all, places, unreadable});
  writeJson(path.join(work, 'jobs.json'), jobs);

  const allDays = [...new Set(all.map((x) => x.time.slice(0, 10)))].sort();
  console.log(
    `${old.length ? `${old.length} known shots, new: ` : ''}${photos.length} photos, ${videos.length} videos, ${photos.filter((x) => x.live).length} Live Photos; shots from ${allDays.length === 1 ? allDays[0] : `${allDays.length} days between ${allDays[0]} and ${allDays.at(-1)}`}`,
  );
  for (const p of places) console.log(`place ${p.id}: ${p.gps.join(', ')} (${p.shots} shots)`);
  const odd = {};
  for (const x of added.filter((s) => s.warnings.length)) odd[x.warnings.join(', ')] = (odd[x.warnings.join(', ')] ?? 0) + 1;
  if (Object.keys(odd).length)
    console.log(
      `may not belong to the holiday: ${Object.entries(odd)
        .map(([k, n]) => `${n}x ${k}`)
        .join('; ')}`,
    );
  if (unreadable.length) console.log(`cannot be read: ${unreadable.join(', ')}`);
  console.log(`jobs for the helpers: ${jobs.length}`);
  for (const j of jobs) console.log(`  ${j.helper}: ${j.sheets.length} sheets, ${j.ids[0]} to ${j.ids.at(-1)} -> ${j.writeTo}`);
};

export const merge = (trip) => {
  const work = path.join(trip, 'work');
  const {shots} = readJson(path.join(work, 'shots.json'));
  const byId = new Map(shots.map((x) => [x.id, x]));
  const notes = new Map();
  const broken = [];
  const unknown = [];
  for (const f of list(path.join(work, 'notes'))
    .filter((n) => n.endsWith('.jsonl'))
    .sort())
    fs.readFileSync(path.join(work, 'notes', f), 'utf8')
      .split(/\r?\n/)
      .forEach((line, i) => {
        if (!line.trim()) return;
        try {
          const n = JSON.parse(line);
          if (!/^[PV]\d+$/.test(n.id) || !(n.stars >= 1 && n.stars <= 5)) throw new Error('incomplete');
          if (byId.has(n.id)) notes.set(n.id, n);
          else unknown.push(n.id);
        } catch {
          broken.push(`${f} line ${i + 1}`);
        }
      });
  const missing = shots.filter((x) => !notes.has(x.id)).map((x) => x.id);
  if (broken.length) console.log(`unreadable lines: ${broken.slice(0, 20).join(', ')}`);
  if (unknown.length) console.log(`notes for shots that do not exist: ${unknown.slice(0, 20).join(', ')}`);
  if (missing.length) console.log(`without a note: ${missing.length} (${missing.slice(0, 60).join(', ')}). Send them to a helper again.`);
  const off = [...notes.values()].filter((n) => n.off);
  const out = [...notes.values()].filter((n) => !n.off && (Number(n.stars) === 1 || n.like));
  const skip = new Set([...off, ...out].map((n) => n.id));
  const lines = [
    `# Selection for the director: ${notes.size - skip.size} usable shots, ${out.length} sorted out, ${off.length} probably not part of the holiday`,
    '',
    'The stars 1 to 5 come from a small model that saw only the contact sheets. Look at a shot in a larger size before using it.',
  ];
  const groups = Map.groupBy(shots, (x) => `${x.time.slice(0, 10)}, ${x.place ?? 'no place'}`);
  for (const [name, group] of groups) {
    const good = group
      .filter((x) => notes.has(x.id) && !skip.has(x.id))
      .sort((a, b) => notes.get(b.id).stars - notes.get(a.id).stars || (a.time < b.time ? -1 : 1));
    lines.push('', `## ${name}: ${group.length} shots, ${good.length} usable`);
    for (const x of good) {
      const n = notes.get(x.id);
      const facts = [`${x.id} [${n.stars}] ${x.time.slice(11, 16)}`, x.file, n.what];
      if (x.type === 'video')
        facts.push(
          `${Math.round(x.length)} s, best ${n.from}-${n.to} s${x.fps > 60 ? ', slow motion' : ''}`,
          heardText(x),
          momentText(x),
          n.bridge && `BRIDGE: ${n.bridge}`,
        );
      facts.push(
        x.height > x.width && 'portrait',
        n.kind,
        n.funny && `FUNNY: ${n.funny}`,
        n.center && `center ${n.center.join(',')}`,
        x.live && `Live Photo ${x.live}`,
      );
      lines.push(`- ${facts.filter(Boolean).join(' | ')}`);
    }
  }
  if (off.length)
    lines.push(
      '',
      '## Probably not part of the holiday (open each one in a larger size first)',
      ...off.map(
        (n) =>
          `- ${n.id} | ${byId.get(n.id).file} | ${byId.get(n.id).time.slice(0, 16)} | ${byId.get(n.id).warnings.join(', ') || 'from a phone'} | ${n.what ?? ''} | ${n.off}`,
      ),
    );
  lines.push('', '## Sorted out', out.map((n) => `${n.id} ${n.flaw || (n.like ? `like ${n.like}` : 'weak')}`).join('; '));
  fs.writeFileSync(path.join(work, 'selection.md'), lines.join('\n') + '\n');
  const stars = [5, 4, 3, 2, 1].map((s) => `${s}: ${[...notes.values()].filter((n) => Number(n.stars) === s).length}`).join(', ');
  console.log(
    `${notes.size} notes for ${shots.length} shots; stars ${stars}; probably not part of the holiday: ${off.length}; overview: ${show(path.join(work, 'selection.md'))}`,
  );
};

await start(import.meta.url, async () => {
  const o = options(HELP, {merge: {type: 'boolean'}});
  await (o.merge ? merge : prepare)(tripDir(o._[0]));
});
