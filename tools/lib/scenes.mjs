// Turns every scene of the edit list into what the drawing part needs: prepared shots and frames instead of beats.
import {fail, range, round} from './core.mjs';
import {FPS, infoOf, sourceOf} from './film.mjs';
import {crewStickers, prepare, sourceTimes} from './media.mjs';
import {BRAKE, rewindFrames, rewindMoments} from './rewind.mjs';
import {DIRECTIONS} from './names.mjs';
import {beatsToFrames, daysOf, placeText, textLimit} from './timeline.mjs';

// keys of the edit list that the drawing part does not need
const HANDLED = [
  'type',
  'media',
  'beats',
  'seconds',
  'exact',
  'transition',
  'texts',
  'sound',
  'music',
  'silence',
  'id',
  'stops',
  'crew',
  'from',
  'to',
  'center',
  'filter',
  'step',
  'rotate',
  'lines',
  'keep',
  'moments',
  'hornVolume',
  'legBeats',
  'messages',
];

/** Places of the pictures in a split screen in percent: [left, top, width, height]. */
const panels = (layout, n) => {
  if (layout === 'rows') return range(n).map((i) => [0, (i * 100) / n, 100, 100 / n]);
  if (layout === 'columns') return range(n).map((i) => [(i * 100) / n, 0, 100 / n, 100]);
  if (layout === 'grid') {
    const rows = Math.ceil(n / 2);
    const alone = (i) => n % 2 === 1 && i === n - 1;
    return range(n).map((i) => [alone(i) ? 0 : (i % 2) * 50, (Math.floor(i / 2) * 100) / rows, alone(i) ? 100 : 50, 100 / rows]);
  }
  if (layout === 'big' && n > 1) return [[0, 0, 100, 60], ...range(n - 1).map((i) => [(i * 100) / (n - 1), 60, 100 / (n - 1), 40])];
  return fail('The layout big needs at least two shots');
};

/** Checks the stops of a route or map and fills in the coordinates of places from the photos. A map can name stops of the route or places: ["Lisbon", "L3"]. */
export const stopsOf = (film, stops, what) => {
  if (!stops?.length) fail(what);
  return stops.map((wish) => {
    const {place, ...stop} = typeof wish === 'string' ? (film.edit.route?.find((x) => x.name === wish) ?? {place: wish}) : wish;
    const gps = place ? film.places.get(place) : stop.gps;
    if (!Array.isArray(gps) || gps.length !== 2) fail(`${stop.name ?? place ?? 'route'}: every stop needs gps [latitude, longitude] or a place like "L3"`);
    return {...stop, gps};
  });
};

export const drawScene = async (film, s) => {
  const {spec, media: items, lead, tail, n} = s;
  const {type} = spec;
  const [W, H] = [film.width, film.height];
  const at = (beats) => lead + beatsToFrames(s, beats);
  const media = [];
  const more = {};

  const add = async (item, ratio, width, opts = {}) => {
    const {type: kind} = await infoOf(sourceOf(film, item.shot));
    if (kind === 'video' && !('still' in item)) {
      const source = await sourceTimes(film, item, s);
      Object.assign(item, {started: source.from, rate: source.speed});
      media.push(await prepare(film, item, ratio, width, {times: source.times}));
    } else media.push(await prepare(film, item, ratio, width, opts));
  };

  if (type === 'shot' || type === 'card' || type === 'stripes' || type === 'title' || type === 'call') {
    for (const [j, item] of items.entries()) {
      if (type === 'call' && j === 1) {
        await add(item, 1, 500); // the small round picture of the caller
        continue;
      }
      const info = await infoOf(sourceOf(film, item.shot));
      const ratio = (item.rotate ?? 0) % 180 ? info.height / info.width : info.width / info.height;
      const photo = info.type === 'photo' || 'still' in item;
      if (spec.frame) await add(item, ratio > 1 ? ratio : Math.max(ratio, 0.7), 1300);
      else if (photo && ['left', 'right'].includes(spec.move) && ratio > (1.12 * W) / H && !item.zoom)
        media.push(await prepare(film, item, 1, H * 1.02 * ratio, {whole: true}));
      else await add(item, W / H, photo ? W * 1.25 : W, {mask: type === 'shot' && Boolean(spec.textBehind || spec.depth || s.join.type === 'figure')});
    }
    if (type === 'shot' && !spec.move && media[0].type === 'photo') more.move = ['in', 'out', 'up', 'in', 'down'][s.i % 5];
    if (type === 'title')
      more.starts = String(spec.text ?? '')
        .split('\n')
        .map((_, j) => (j ? at(j * Number(spec.step ?? 1)) : Math.max(0, lead - 1)));
  } else if (type === 'split') {
    more.panels = panels(spec.layout ?? 'rows', items.length);
    more.starts = items.map((_, j) => (spec.step ? at(j * Number(spec.step)) : 2 * j));
    for (const [j, item] of items.entries()) {
      const [, , pw, ph] = more.panels[j];
      await add(item, (pw * W) / (ph * H), ((W * pw) / 100) * 1.15);
    }
  } else if (type === 'polaroids') {
    more.starts = items.map((_, j) => (j ? at(j * Number(spec.step ?? 1)) : Math.max(0, lead - 3)));
    for (const item of items) await add(item, 1 / 1.06, 760);
  } else if (type === 'wall') for (const item of items) await add(item, 1 / 1.3, 460);
  else if (type === 'sticker') media.push(await prepare(film, items[0], 1, 1500, {mask: true, whole: !('zoom' in items[0])}));
  else if (type === 'kaleidoscope') {
    await add(items[0], W / H, W);
    Object.assign(more, {clock: round(s.start % 60, 3), fadeIn: beatsToFrames(s, spec.fadeIn ?? 0), fadeOut: beatsToFrames(s, spec.fadeOut ?? 0)});
  } else if (type === 'chat') {
    for (const [j, item] of items.entries()) await add(item, j ? 1 : W / H, j ? 400 : W);
    more.starts = spec.messages.map((m, j) => at(m.at ?? 1 + 2 * j));
    more.messages = spec.messages.map(({at: _at, ...m}) => m);
  } else if (type === 'map') {
    more.stops = stopsOf(film, spec.stops, `Scene ${s.i}: map needs stops`);
    const legs = more.stops.length - 1;
    const each = spec.legBeats ?? range(legs).map(() => (Number(spec.beats ?? 2) - Number(spec.hold ?? 1)) / Math.max(1, legs));
    more.arrivals = [0, ...range(legs).map((j) => at(each.slice(0, j + 1).reduce((a, b) => a + b, 0)))];
  } else if (type === 'travel') {
    const stops = stopsOf(film, film.edit.route, 'A travel scene needs route (all stops in order) at the top of the edit list');
    const leg = Number(spec.leg ?? 0);
    const crew = await crewStickers(film, spec.crew ?? film.edit.crew);
    const [beats, jump] = [Number(spec.beats ?? 6), Number(spec.jump ?? 2)];
    const jumps = crew.map((_, j) => at((jump * j) / crew.length));
    let departure = Math.max(at(jump + 0.5), (jumps.at(-1) ?? 0) + 20);
    const reach = crew.map(() => 1);
    if ((spec.extras ?? []).includes('late') && crew.length > 1) {
      // the last one is late and jumps after the ship, bus or plane that is already leaving
      departure = Math.max(at(jump), jumps.at(-2) + 20);
      jumps[jumps.length - 1] = departure + 5;
      reach[reach.length - 1] = 1.5;
    }
    Object.assign(more, {
      stops,
      leg,
      crew,
      crewHeight: Number(film.edit.crewHeight ?? 304),
      jumps,
      reach,
      departure,
      arrival: Math.max(departure + 20, at(beats - Number(spec.hold ?? 0.75))),
    });
    s.marks = {jumps: jumps.map((x) => x - lead), departure: departure - lead, by: spec.by ?? stops[leg + 1].by ?? 'ship'};
  } else if (type === 'route') {
    const stops = stopsOf(film, film.edit.route, 'The scene route needs route (all stops in order) at the top of the edit list');
    more.arrivals = stops.map((_, j) => at(((Number(spec.beats ?? 6) - Number(spec.hold ?? 2)) * j) / Math.max(1, stops.length - 1)));
    Object.assign(more, {stops, crew: await crewStickers(film, spec.crew ?? film.edit.crew), crewHeight: Number(film.edit.crewHeight ?? 304)});
    s.marks = {arrivals: more.arrivals.map((x) => x - lead)};
  } else if (type === 'cast') {
    const crew = await crewStickers(film, spec.crew ?? film.edit.crew, 1560, Number(spec.keep ?? 62));
    const each = Number(spec.step ?? Number(spec.beats ?? 7) / crew.length);
    more.crew = crew.map((c) => (spec.lines?.[c.name] ? {...c, line: spec.lines[c.name]} : c));
    more.starts = crew.map((_, j) => (j ? at(j * each) : 0));
    s.marks = {starts: more.starts.map((x) => Math.max(0, x - lead))};
  } else if (type === 'rewind') {
    const moments = rewindMoments(film, s);
    const days = daysOf(film, s.i);
    const still = lead + Math.round(BRAKE * FPS);
    const {times, group, edges} = rewindFrames(moments, n - tail, still);
    times.push(...range(tail).map(() => times.at(-1)));
    group.push(...range(tail).map(() => group.at(-1)));
    s.rewind = {moments, times, group, ends: edges.slice(1).map((e) => (e - lead) / FPS)};
    more.times = times.map((t) => round(t, 2));
    more.brake = still;
    more.dates = moments.map((m, j) => [j ? edges[j] : 0, days[m.scene] ? days[m.scene].split('-').reverse().join('.') : '']);
    media.push({width: W, height: H, center: [50, 50], type: 'video', src: `rewind${film.suffix}.mp4`});
  }

  if (type === 'chat') s.marks = {starts: more.starts.map((x) => x - lead)};
  const j = s.join;
  const transition = j.n
    ? {
        type: j.type,
        n: j.n,
        before: j.before,
        direction: j.direction ?? (['whip', 'stripes'].includes(j.type) ? DIRECTIONS[s.i % 4] : 'left'),
        center: j.center,
        color: j.color ?? [film.colors.main, film.colors.second, film.colors.third][s.i % 3],
        seed: s.i + 1,
      }
    : null;
  const kept = Object.fromEntries(Object.entries(spec).filter(([k]) => !HANDLED.includes(k)));
  return {
    ...kept,
    ...more,
    i: s.i,
    type,
    n,
    lead,
    tail,
    hits: s.hits,
    media,
    transition,
    texts: (spec.texts ?? []).map((t) => placeText(film, s, t, textLimit(s))),
  };
};
