// Makes a smaller copy of a finished film for messages and e-mails.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fail, options, show, start} from './lib/core.mjs';
import {make, videoInfo} from './lib/ffmpeg.mjs';

const HELP = `Makes a smaller copy of a finished film. The original stays as it is.

  node tools/share.mjs finished/NAME-1.mp4              up to 100 MB, for WhatsApp and similar apps
  node tools/share.mjs finished/NAME-1.mp4 --mb 25      small enough for most e-mails

The copy is saved next to the film as NAME-1-100mb.mp4. It plays on old phones too.`;

await start(import.meta.url, async () => {
  const o = options(HELP, {mb: {type: 'string', default: '100'}});
  const film = path.resolve(o._[0]);
  if (!fs.existsSync(film)) fail(`${o._[0]} does not exist`);
  const mb = Number(o.mb);
  if (!(mb >= 1)) fail('--mb has to be a number from 1 up');
  const target = path.join(path.dirname(film), `${path.parse(film).name}-${mb}mb.mp4`);
  if (fs.existsSync(target)) fail(`${show(target)} already exists`);
  const {width, height, length, sound} = await videoInfo(film);
  const audio = 128000;
  const bits = Math.floor(Math.min(8e6, (mb * 0.965e6 * 8) / length - audio));
  if (bits < 150000) fail(`${Math.round(length / 60)} minutes do not fit into ${mb} MB. Choose more megabytes or a shorter film.`);
  if (bits < 600000) console.log('NOTE: That is little space for such a long film, the picture will be clearly worse.');
  const size =
    Math.min(width, height) > 720 ? (width <= height ? 'scale=720:-2:flags=lanczos' : 'scale=-2:720:flags=lanczos') : 'scale=trunc(iw/2)*2:trunc(ih/2)*2';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'share-'));
  try {
    const picture = [
      '-i',
      film,
      '-map',
      '0:v:0',
      '-vf',
      size,
      '-c:v',
      'libx264',
      '-preset',
      'slow',
      '-profile:v',
      'high',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      bits,
      '-maxrate',
      bits * 3,
      '-bufsize',
      bits * 5,
      '-g',
      90,
      '-passlogfile',
      'pass',
    ];
    await make([...picture, '-pass', 1, '-an', '-f', 'null', '-'], {cwd: dir});
    await make([...picture, '-pass', 2, ...(sound ? ['-map', '0:a:0', '-c:a', 'aac', '-b:a', audio] : []), '-movflags', '+faststart', target], {cwd: dir});
  } finally {
    fs.rmSync(dir, {recursive: true, force: true});
  }
  const done = fs.statSync(target).size / 1e6;
  console.log(`${show(target)}: ${Math.round(length)} s, ${done.toFixed(1)} MB${done > mb ? '   NOTE: larger than wanted, try a smaller number' : ''}`);
});
