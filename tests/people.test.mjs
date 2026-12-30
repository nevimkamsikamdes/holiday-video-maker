// Cutting people out and finding speech. It needs Apple's tools on a Mac or the free models (node tools/setup.mjs --people).
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, {after} from 'node:test';
import {ROOT, WINDOWS, readJson} from '../tools/lib/core.mjs';
import {cutForeground, cutter, pixels} from '../tools/lib/cut.mjs';
import {drawPhoto} from '../tools/lib/drawings.mjs';
import {make} from '../tools/lib/ffmpeg.mjs';
import {sharp} from '../tools/lib/pictures.mjs';
import {prepare} from '../tools/preview.mjs';

const trip = path.join(ROOT, 'trips', 'test-people');
const originals = path.join(trip, 'originals');
fs.rmSync(trip, {recursive: true, force: true});
fs.mkdirSync(originals, {recursive: true});
after(() => fs.rmSync(trip, {recursive: true, force: true}));
const skip = !(await cutter()) && 'people cannot be cut out on this computer yet';

test('cuts a person out of a photo', {skip}, async () => {
  const raw = (names) =>
    sharp(drawPhoto('beach', 900, 1200, names))
      .flatten({background: '#fff'})
      .removeAlpha()
      .raw()
      .toBuffer();
  const [empty, full] = [await raw([]), await raw(['mia'])];
  const [from, to] = ['photo.jpg', 'cut.png'].map((f) => path.join(trip, f));
  await sharp(full, {raw: {width: 900, height: 1200, channels: 3}})
    .jpeg({quality: 95})
    .toFile(from);
  assert.ok(await cutForeground([{from, to}]));
  const {data} = await pixels(to);
  let [both, either] = [0, 0];
  for (let i = 0; i < 900 * 1200; i++) {
    const person = [0, 1, 2].some((c) => Math.abs(full[3 * i + c] - empty[3 * i + c]) > 12);
    const cut = data[4 * i + 3] > 127;
    if (person && cut) both++;
    if (person || cut) either++;
  }
  assert.ok(both / either > 0.85, `only ${Math.round((100 * both) / either)} % of the cut-out is right`);
});

/** A sentence spoken by the computer itself, only Windows and Mac can do that without anything else. */
const speak = (file) => {
  const words = 'Hello everybody! Welcome to our holiday. The sun is shining and the sea is warm.';
  const [program, args] = WINDOWS
    ? [
        'powershell',
        [
          '-NoProfile',
          '-Command',
          `Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SetOutputToWaveFile('${file.replaceAll("'", "''")}'); $s.Speak('${words}'); $s.Dispose()`,
        ],
      ]
    : ['say', ['-o', file, words]];
  return process.platform !== 'linux' && spawnSync(program, args).status === 0 && fs.existsSync(file);
};

test('finds the place where somebody speaks', {skip}, async (t) => {
  const voice = path.join(trip, WINDOWS ? 'voice.wav' : 'voice.aiff');
  if (!speak(voice)) return t.skip('this computer has no voice');
  const picture = ['-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=30:d=12'];
  await make([...picture, '-i', voice, '-af', 'adelay=3000:all=1,apad', '-t', 12, '-pix_fmt', 'yuv420p', path.join(originals, 'speech.mp4')]);
  await prepare(trip);
  const {heard = []} = readJson(path.join(trip, 'work', 'shots.json')).shots[0];
  const speech = heard.filter(([name]) => name === 'speech');
  assert.ok(speech.length, `heard only ${JSON.stringify(heard)}`);
  assert.ok(speech[0][1] >= 2 && speech[0][1] <= 4.5, `the voice starts at 3 s, found ${JSON.stringify(speech)}`);
});
