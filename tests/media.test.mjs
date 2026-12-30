// What phones make: HEIC photos and HDR videos. The demo has neither of them.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, {after} from 'node:test';
import {ROOT, readJson, writeJson} from '../tools/lib/core.mjs';
import {drawPhoto} from '../tools/lib/drawings.mjs';
import {ffmpeg, frameCount, make, normalColours, videoInfo} from '../tools/lib/ffmpeg.mjs';
import {openPicture, photoInfo, sharp} from '../tools/lib/pictures.mjs';
import {prepare} from '../tools/preview.mjs';

const trip = path.join(ROOT, 'trips', 'test-media');
const originals = path.join(trip, 'originals');
const video = path.join(originals, 'hdr.mov');
fs.rmSync(trip, {recursive: true, force: true});
fs.mkdirSync(originals, {recursive: true});
after(() => fs.rmSync(trip, {recursive: true, force: true}));

const small = async (picture) => (await picture.flatten({background: '#fff'}).resize(60, 80).removeAlpha().raw().toBuffer()).map(Number);

test('opens an iPhone photo with the right colours', async () => {
  const [photo, drawing] = [
    await small(await openPicture(path.join(ROOT, 'tests', 'photo.heic'))),
    await small(sharp(drawPhoto('beach', 1200, 1600, ['mia']))),
  ];
  assert.equal(photo.length, drawing.length);
  const difference = photo.reduce((sum, v, i) => sum + Math.abs(v - drawing[i]), 0) / photo.length;
  assert.ok(difference < 6, `the colours are ${difference.toFixed(1)} levels away from the drawing`);
});

test('opens photos whose name has the wrong ending', async () => {
  const [heicAsJpg, jpgAsHeic] = ['a.jpg', 'b.heic'].map((f) => path.join(trip, f));
  fs.copyFileSync(path.join(ROOT, 'tests', 'photo.heic'), heicAsJpg);
  // upright, but stored lying on its side like most cameras do
  await sharp({create: {width: 80, height: 60, channels: 3, background: '#0af'}})
    .withMetadata({orientation: 6})
    .jpeg()
    .toFile(jpgAsHeic);
  for (const [file, size] of [
    [heicAsJpg, '1200x1600'],
    [jpgAsHeic, '60x80'],
  ]) {
    const {info} = await (await openPicture(file)).toBuffer({resolveWithObject: true});
    const {width, height} = await photoInfo(file);
    assert.deepEqual([`${info.width}x${info.height}`, `${width}x${height}`], [size, size]);
  }
});

const EXPECTED = [50, 93, 151, 204]; // what a Mac shows at 25, 50, 75 and 90 percent of the signal
test('turns an HDR video into normal colours', async () => {
  // from black on the left to the brightest white on the right, the way an iPhone stores it
  const ramp = "color=black:s=1280x720:r=30:d=2,format=yuv420p10le,geq=lum='64+876*X/W':cb=512:cr=512";
  const hlg = ['-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc'];
  const x265 = ['-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1', '-x265-params', 'log-level=error:colorprim=9:transfer=18:colormatrix=9'];
  await make(['-f', 'lavfi', '-i', ramp, '-pix_fmt', 'yuv420p10le', ...hlg, ...x265, video]);
  assert.equal((await videoInfo(video)).hdr, 'hlg');
  const {before, filter, cwd} = await normalColours('hlg');
  const {stdout} = await ffmpeg(['-v', 'error', ...before, '-i', video, '-frames:v', 1, '-vf', `${filter},format=rgb24`, '-f', 'rawvideo', '-'], {
    binary: true,
    cwd,
  });
  const at = (percent) => stdout[3 * (360 * 1280 + Math.round(12.8 * percent))];
  const found = [25, 50, 75, 90].map(at);
  assert.ok(
    found.every((v, i) => Math.abs(v - EXPECTED[i]) <= 8),
    `${found.join(', ')} instead of ${EXPECTED.join(', ')}`,
  );
});
test('makes a film out of both', async () => {
  fs.copyFileSync(path.join(ROOT, 'tests', 'photo.heic'), path.join(originals, 'photo.heic'));
  await prepare(trip);
  const {shots, unreadable} = readJson(path.join(trip, 'work', 'shots.json'));
  assert.deepEqual(unreadable, []);
  assert.deepEqual(shots.map((s) => `${s.id} ${s.width}x${s.height}`).sort(), ['P001 1200x1600', 'V001 1280x720']);
  const list = path.join(trip, 'work', 'edit-both.json');
  const film = path.join(trip, 'both.mp4');
  writeJson(list, {
    title: 'Both',
    scenes: [
      {media: 'P001', seconds: 0.5},
      {media: 'V001', from: 0.5, seconds: 1, transition: 'whip'},
      {media: 'P001', seconds: 1, transition: 'whip'}, // without music and with the same sound twice the mixing once never ended
    ],
  });
  const {status, stdout, stderr} = spawnSync(process.execPath, ['tools/build.mjs', list, film], {cwd: ROOT, encoding: 'utf8', timeout: 600000});
  assert.equal(status, 0, stdout + stderr);
  assert.equal(await frameCount(film), 75);
});
