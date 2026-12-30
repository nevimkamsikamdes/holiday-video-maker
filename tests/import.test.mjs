// Everything from drop-here has to find its place, and nothing may get lost.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, {after} from 'node:test';
import {importTrip} from '../tools/import.mjs';
import {ROOT, WINDOWS} from '../tools/lib/core.mjs';
import {sharp} from '../tools/lib/pictures.mjs';

const NAME = 'test-import';
const trip = path.join(ROOT, 'trips', NAME);
const dated = path.join(ROOT, 'trips', `2026-08-${NAME}-dated`);
const from = fs.mkdtempSync(path.join(os.tmpdir(), 'drop-here-'));
const clean = (...dirs) => dirs.forEach((dir) => fs.rmSync(dir, {recursive: true, force: true}));
clean(trip, dated);
after(() => clean(trip, dated, from));

const inside = (dir) => (fs.existsSync(path.join(trip, dir)) ? fs.readdirSync(path.join(trip, dir)).sort() : []);
const picture = (file, colour) => {
  fs.mkdirSync(path.dirname(path.join(from, file)), {recursive: true});
  const format = path.extname(file) === '.png' ? 'png' : 'jpeg';
  return sharp({create: {width: 60, height: 80, channels: 4, background: colour}})
    .toFormat(format)
    .toFile(path.join(from, file));
};
const write = (file, text = 'x') => {
  fs.mkdirSync(path.dirname(path.join(from, file)), {recursive: true});
  fs.writeFileSync(path.join(from, file), text);
};

test('sorts photos, songs, voices, people and duplicates', async () => {
  await picture('IMG_1.jpg', '#f00');
  await picture('Léto na moři.jpg', '#0f0');
  await picture('phone two/IMG_1.jpg', '#00f'); // the same name, another photo
  await picture('cut out.png', {r: 255, g: 0, b: 0, alpha: 0});
  await picture('screenshot.png', '#ff0');
  await picture('people/anna.png', '#fff');
  fs.copyFileSync(path.join(from, 'IMG_1.jpg'), path.join(from, 'IMG_1 copy.jpg'));
  write('song.mp3');
  write('voice/hello.m4a');
  write('IMG_1.aae');
  write('notes.txt');
  write('clip.MOV');
  fs.mkdirSync(path.join(from, 'day 4'));
  await importTrip(NAME, {from});

  assert.deepEqual(inside('originals'), ['IMG_1.jpg', 'IMG_1_2.jpg', 'Léto na moři.jpg', 'clip.MOV', 'screenshot.png'].sort());
  assert.deepEqual(inside('music'), ['song.mp3']);
  assert.deepEqual(inside('voice'), ['hello.m4a']);
  assert.deepEqual(inside('work/people'), ['anna.png', 'cut out.png']);
  assert.deepEqual(inside('extras'), ['IMG_1 copy.jpg', 'IMG_1.aae'].sort());
  assert.deepEqual(fs.readdirSync(from).sort(), ['day 4', 'notes.txt']); // an empty folder and a file without use stay
});

test('unpacks zip files and keeps a damaged one', {skip: process.platform === 'linux' && 'needs a program that makes zip files'}, async () => {
  await picture('zipped/IMG_9.jpg', '#0ff');
  const tar = WINDOWS ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar';
  assert.equal(spawnSync(tar, ['-a', '-c', '-f', 'export.zip', 'zipped'], {cwd: from}).status, 0);
  fs.rmSync(path.join(from, 'zipped'), {recursive: true});
  fs.renameSync(path.join(from, 'export.zip'), path.join(from, 'Léto & moře.zip'));
  write('damaged.zip');
  await importTrip(NAME, {from});
  assert.ok(inside('originals').includes('IMG_9.jpg'));
  assert.ok(inside('extras').includes('Léto & moře.zip'));
  assert.ok(fs.existsSync(path.join(from, 'damaged.zip')));
});

test('puts the month of the photos in front of a new name', async () => {
  const photo = (file, time) =>
    sharp({create: {width: 60, height: 80, channels: 3, background: '#fa0'}})
      .withExif({IFD2: {DateTimeOriginal: time}})
      .jpeg()
      .toFile(path.join(from, file));
  await photo('IMG_1001.jpg', '2026:08:05 10:00:00');
  await photo('IMG_1002.jpg', '2026:08:09 10:00:00');
  assert.equal(await importTrip(`${NAME}-dated`, {from, newName: true}), dated);
  // the short name again could be another trip, the full one continues
  await assert.rejects(importTrip(`${NAME}-dated`, {from, newName: true}), /2026-08-test-import-dated/);
  await photo('IMG_1003.jpg', '2026:08:12 10:00:00');
  assert.equal(await importTrip(path.basename(dated), {from, newName: true}), dated);
  assert.deepEqual(fs.readdirSync(path.join(dated, 'originals')).sort(), ['IMG_1001.jpg', 'IMG_1002.jpg', 'IMG_1003.jpg']);
});

test('refuses names that make trouble', async () => {
  await assert.rejects(importTrip('../outside', {from}));
  await assert.rejects(importTrip('Řecko 2026', {from}));
});
