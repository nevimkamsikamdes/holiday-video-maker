// Shows chosen shots in a larger size, so that the director sees them with its own eyes.
import fs from 'node:fs';
import path from 'node:path';
import {fail, options, pool, range, readJson, show, start, tripDir} from './lib/core.mjs';
import {videoFrame} from './lib/ffmpeg.mjs';
import {sheet, thumb} from './lib/pictures.mjs';

const HELP = `Shows chosen shots in a larger size.

  node tools/look.mjs trips/2026-08-greece P012 P015 V003@3.5          photos and frames of videos (@ = second)
  node tools/look.mjs trips/2026-08-greece --strip V003:2-6 V007       videos as eight frames in a row (whole, or only seconds 2 to 6)

  --out who/beach.jpg    where in trips/NAME/work, usually look.jpg. --size 700 size of one picture, --columns 3`;

await start(import.meta.url, async () => {
  const o = options(HELP, {strip: {type: 'boolean'}, out: {type: 'string', default: 'look.jpg'}, size: {type: 'string'}, columns: {type: 'string'}}, 2);
  const trip = tripDir(o._[0]);
  const {shots} = readJson(path.join(trip, 'work', 'shots.json'));
  const find = (id) => shots.find((x) => x.id === id || x.file === id) ?? fail(`There is no shot ${id}`);
  const wanted = o._.slice(1).flatMap((text) => {
    if (!o.strip) return [{shot: find(text.split('@')[0]), at: Number(text.split('@')[1] ?? 1), text}];
    const [id, part] = text.split(':');
    const shot = find(id);
    const [from, to] = part ? part.split('-').map(Number) : [0, shot.length ?? 0];
    return range(8).map((i) => ({shot, at: from + ((to - from) * (i + 0.5)) / 8, text: `${id} ${(from + ((to - from) * (i + 0.5)) / 8).toFixed(1)} s`}));
  });
  const work = path.join(trip, 'work');
  const out = [path.resolve(o.out), path.join(work, o.out)].find((f) => f.startsWith(work + path.sep)) ?? fail('--out has to be inside trips/NAME/work');
  fs.mkdirSync(path.dirname(out), {recursive: true});
  const size = Number(o.size ?? (o.strip ? 300 : 700));
  const cells = await pool(4, wanted, async ({shot, at, text}) => {
    const file = path.join(trip, 'originals', shot.file);
    if (shot.type === 'photo') return {text, picture: await thumb(file, size, size)};
    return {text, picture: await videoFrame(file, at, [size, size], shot.hdr)};
  });
  console.log(
    show(
      await sheet(cells, {
        columns: Number(o.columns ?? (o.strip ? 8 : Math.min(3, cells.length))),
        box: [size, size],
        size: 20,
        out,
      }),
    ),
  );
});
