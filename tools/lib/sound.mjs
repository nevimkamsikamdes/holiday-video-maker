// Mixes the music, the original sound of chosen shots and all effects into one track.
import fs from 'node:fs';
import path from 'node:path';
import {clamp, fail, round} from './core.mjs';
import {ffmpeg, graphFile, make} from './ffmpeg.mjs';
import {FPS, infoOf, sourceOf} from './film.mjs';
import {VEHICLES} from './names.mjs';
import {rewindSound} from './rewind.mjs';
import {EFFECTS, findSound} from './sounds.mjs';
import {beatTime} from '../beats.mjs';
import {beatsToFrames, songSpan} from './timeline.mjs';

const RATE = 48000;
const TEXT_SOUNDS = {stamp: 'stamp', place: 'pop', message: 'pop', emoji: 'pop', label: 'pop', bubble: 'pop', badge: 'pop'};
const n4 = (x) => Number(x).toFixed(4);
const measure = async (file, filter, pattern) =>
  Number(
    (await ffmpeg(['-i', file, '-vn', '-af', filter, '-f', 'null', '-'])).stderr
      .match(pattern)
      ?.at(-1)
      ?.match(/-?[\d.]+/)?.[0] ?? NaN,
  );

/** Effects that belong to transitions, scenes and texts, and those from the edit list: {sound, time, volume, length, fadeIn, fadeOut}. */
const collectEffects = async (film) => {
  const out = [];
  const add = (sound, time, volume, extra) => out.push({sound, time, volume, ...extra});
  const automatic = film.edit.soundEffects !== false;
  for (const s of film.scenes) {
    const {spec, join, marks = {}} = s;
    const inScene = (frames) => s.start + frames / FPS;
    if (join.n && join.sound) add(join.sound, s.start, join.volume);
    for (const t of spec.texts ?? []) {
      const sound = t.sound === undefined ? automatic && TEXT_SOUNDS[t.style ?? 'big'] : t.sound;
      if (sound) add(sound, inScene(beatsToFrames(s, t.at ?? 0)) + (sound === 'stamp' ? 0.17 : 0), sound === 'stamp' ? -8 : -16);
    }
    if (!automatic) continue;
    if (s.quick && !join.n && (await infoOf(sourceOf(film, s.media[0].shot))).type === 'photo') add('click', s.start, -15);
    if (spec.type === 'polaroids') s.media.forEach((_, j) => add(j % 2 ? 'paper' : 'click', inScene(beatsToFrames(s, j * Number(spec.step ?? 1))), -15));
    if (spec.type === 'travel') {
      marks.jumps.forEach((x) => add('pop', inScene(x + 13), -15));
      const sound = VEHICLES[marks.by] ?? 'horn';
      add(sound, inScene(marks.departure - 9), Number(spec.hornVolume ?? -13), {length: sound === 'horn' ? 1.5 : 2.4, fadeOut: 0.4});
    }
    if (spec.type === 'cast') marks.starts.forEach((x) => add('click', inScene(x), -13));
    if (spec.type === 'chat') marks.starts.forEach((x) => add('pop', inScene(x), -12));
    if (spec.type === 'route') marks.arrivals.forEach((x) => add('pop', inScene(x), -14));
  }
  for (const x of film.edit.sounds ?? []) {
    const s = film.scenes[film.where(x.at ?? 0, 'sounds')];
    add(x.sound ?? fail('Every item in sounds needs a sound'), s.start + beatsToFrames(s, x.shift ?? 0) / FPS, Number(x.volume ?? -8), {
      length: x.length,
      fadeIn: x.fadeIn,
      fadeOut: x.fadeOut,
    });
  }
  return out;
};

export const mixSound = async (film, target) => {
  const total = film.length / FPS;
  const inputs = new Map(); // file → labels that need it, so that no file is opened twice
  const graph = [];
  const tracks = [];
  const use = (file, filter, into = tracks) => {
    if (!inputs.has(file)) inputs.set(file, []);
    const from = `i${inputs.size}x${inputs.get(file).length}t${graph.length}`;
    inputs.get(file).push(from);
    graph.push(`[${from}]${filter}[t${graph.length}]`);
    into.push(`[t${graph.length - 1}]`);
  };
  const STEREO = `aresample=${RATE},aformat=sample_fmts=fltp:channel_layouts=stereo`;
  const delay = (seconds) => `adelay=${Math.round(Math.max(0, seconds) * RATE)}S:all=1`;

  // where the music steps back
  const quiet = [];
  for (const s of film.scenes) {
    const loud = Math.max(0, Number(s.spec.sound ?? 0) || 0, ...s.media.map((m) => Number(m.sound ?? 0) || 0));
    if (s.spec.silence) quiet.push([s.start, s.end, 0]);
    else if (loud >= 0.5) quiet.push([s.start, s.end, Number(s.spec.music ?? 0.2)]);
  }
  const music = [];
  for (const song of film.songs) {
    const {start, end, needed, left} = songSpan(film, song);
    const first = beatTime(song.beat, song.first);
    if (left < needed - 0.3)
      film.warnings.add(
        `The song ${path.basename(song.file)} has only ${Math.round(left)} s left from beat ${song.first}, but it should play ${Math.round(needed)} s: add another song or start earlier`,
      );
    const loudness = await measure(song.file, 'ebur128=framelog=quiet', /I:\s+-?[\d.]+ LUFS/g);
    const gain = -15.5 - (Number.isFinite(loudness) ? loudness : -14) + Number(song.volume ?? 0);
    const early = Math.min(0.02, Math.max(0, first)); // a tiny bit before the beat, otherwise its start is cut off
    const isLast = end >= total - 0.1;
    const fadeOut = Number(song.fadeOut ?? (isLast ? 1.6 : 0.12));
    const onPhone = 'phoneUntil' in song ? film.scenes[film.where(song.phoneUntil, 'music')].end - start : 0;
    if (onPhone > 0) {
      use(
        song.file,
        `${STEREO},highpass=f=420,highpass=f=420,lowpass=f=2700,lowpass=f=2700,atrim=start=${n4(first - early)}:duration=${n4(onPhone + early)},asetpts=PTS-STARTPTS,volume=${round(gain + 4, 1)}dB,afade=t=out:st=${n4(Math.max(0, onPhone - 0.04))}:d=0.04,${delay(start - early)}`,
        music,
      );
      use(
        song.file,
        `${STEREO},atrim=start=${n4(first + onPhone)}:duration=${n4(needed - onPhone)},asetpts=PTS-STARTPTS,volume=${round(gain, 1)}dB,afade=t=in:d=0.004,afade=t=out:st=${n4(Math.max(0, needed - onPhone - fadeOut))}:d=${fadeOut},${delay(start + onPhone)}`,
        music,
      );
    } else
      use(
        song.file,
        `${STEREO},atrim=start=${n4(first - early)}:duration=${n4(needed + early)},asetpts=PTS-STARTPTS,volume=${round(gain, 1)}dB,afade=t=in:d=${song.fadeIn ?? 0.02},afade=t=out:st=${n4(Math.max(0, needed - fadeOut))}:d=${fadeOut},${delay(start - early)}`,
        music,
      );
  }
  if (music.length) {
    const ducking = quiet.map(([a, b, rest]) => `(1-${round(1 - rest, 2)}*clip(min((t-${n4(a - 0.12)})/0.12,(${n4(b + 0.2)}-t)/0.25),0,1))`).join('*') || '1';
    graph.push(`${music.join('')}amix=inputs=${music.length}:normalize=0:duration=longest,volume='${ducking}':eval=frame[music]`);
    tracks.push('[music]');
  }

  for (const s of film.scenes)
    for (const m of s.media) {
      const wish = Number(m.sound ?? s.spec.sound ?? 0) || 0;
      if (!wish || 'still' in m) continue;
      const file = sourceOf(film, m.shot);
      const info = await infoOf(file);
      if (info.type !== 'video' || !info.sound) continue;
      if ((m.ramp ?? 'even') !== 'even' || m.trick) {
        film.warnings.add(`Scene ${s.i}: the original sound works only with an even speed and without a trick`);
        continue;
      }
      const from = Math.max(0, m.started - 0.1 * m.rate);
      const length = (s.end - s.start + 0.22) * m.rate + Number(m.longer ?? 0);
      const mean = await measure(file, `atrim=start=${n4(from)}:duration=${n4(length)},highpass=f=110,volumedetect`, /mean_volume: -?[\d.]+/g);
      const gain = (Number.isFinite(mean) ? clamp(-19 - mean, -14, 22) : 0) + 20 * Math.log10(Math.max(0.03, wish));
      const tempo = Math.abs(m.rate - 1) < 0.02 ? '' : `atempo=${round(clamp(m.rate, 0.5, 2), 3)},${m.rate > 2 ? `atempo=${round(m.rate / 2, 3)},` : ''}`;
      use(
        file,
        `${STEREO},atrim=start=${n4(from)}:duration=${n4(length)},asetpts=PTS-STARTPTS,highpass=f=110,${tempo}volume=${round(gain, 1)}dB,alimiter=limit=0.85:level=0,afade=t=in:d=0.08,afade=t=out:st=${n4(Math.max(0, length / m.rate - 0.14))}:d=0.14,${delay(s.start - 0.1)}`,
      );
    }

  for (const e of await collectEffects(film)) {
    const found = findSound(e.sound, path.join(film.work, 'sounds'));
    if (found === undefined) fail(`Unknown sound ${e.sound}. There are: ${Object.keys(EFFECTS).join(', ')} and the files in ${path.join(film.work, 'sounds')}`);
    if (found === null) {
      film.warnings.add(`The sound ${e.sound} exists only on a Mac with iMovie, it is left out`);
      continue;
    }
    const start = e.time - found.peak;
    const from = found.from + Math.max(0, -start);
    const [fadeIn, fadeOut] = [Number(e.fadeIn ?? 0), Number(e.fadeOut ?? 0.1)];
    const cut = `atrim=start=${n4(from)}${e.length ? `:duration=${n4(e.length)}` : ''},asetpts=PTS-STARTPTS,${fadeIn ? `afade=t=in:d=${fadeIn},` : ''}${e.length ? `afade=t=out:st=${n4(Math.max(0, e.length - fadeOut))}:d=${fadeOut},` : ''}`;
    use(found.file, `${STEREO},${cut}volume=${e.volume}dB,${delay(start)}`);
  }

  if (!tracks.length) {
    await make(['-f', 'lavfi', '-i', `anullsrc=r=${RATE}:cl=stereo`, '-t', total, '-c:a', 'pcm_s16le', target]);
    return;
  }
  const splits = [...inputs.values()].map(
    (labels, i) => `[${i}:a:0]${labels.length > 1 ? `asplit=${labels.length}` : 'anull'}${labels.map((l) => `[${l}]`).join('')}`,
  );
  // the padding needs an end of its own: with an endless one ffmpeg sometimes never finishes
  graph.push(
    `${tracks.join('')}amix=inputs=${tracks.length}:normalize=0:duration=longest,alimiter=limit=0.97:level=0,apad=whole_dur=${n4(total)},atrim=end_sample=${Math.round(total * RATE)}[out]`,
  );
  const script = path.join(film.cache, `sound${film.suffix}.txt`);
  const rough = path.join(film.cache, `rough${film.suffix}.wav`);
  fs.writeFileSync(script, [...splits, ...graph].join(';\n'));
  const files = [...inputs.keys()].map((f) => path.relative(film.cache, f)); // short names: Windows limits the length of a command
  await make([...files.flatMap((f) => ['-i', f]), ...(await graphFile(path.basename(script))), '-map', '[out]', '-c:a', 'pcm_f32le', path.basename(rough)], {
    cwd: film.cache,
  });
  for (const s of film.scenes) if (s.rewind) await rewindSound(film, rough, s);

  // the usual loudness of phones and social networks
  const goal = 'loudnorm=I=-14:TP=-1.5:LRA=11';
  const {stderr} = await ffmpeg(['-i', rough, '-af', `${goal}:print_format=json`, '-f', 'null', '-']);
  const m = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
  const known = Number.isFinite(Number(m.input_i))
    ? `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
    : '';
  await make(['-i', rough, '-af', `${goal}${known}`, '-ar', RATE, '-c:a', 'pcm_s16le', target]);
};
