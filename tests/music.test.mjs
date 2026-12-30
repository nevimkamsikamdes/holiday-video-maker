// The tempo of a song is found from its sound alone. The songs of the tools are a good exam, because their tempo is known.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {analyse, bars} from '../tools/beats.mjs';
import {list} from '../tools/lib/core.mjs';
import {makeSong} from '../tools/music.mjs';

for (const [mood, tempo] of [
  ['calm', 84],
  ['sunny', 104],
  ['party', 122],
])
  test(`finds the beat of the ${mood} song`, async () => {
    const trip = fs.mkdtempSync(path.join(os.tmpdir(), 'song-'));
    try {
      const {file, parts} = makeSong(trip, {mood, seconds: 60});
      const known = await analyse(file);
      const other = path.join(path.dirname(file), 'unknown.wav');
      fs.renameSync(file, other); // the notes about its beats now belong to a file that is gone
      assert.ok(list(path.dirname(file)).includes('unknown.wav'));
      const found = await analyse(other);
      assert.ok(Math.abs(found.tempo - tempo) < 0.6, `${found.tempo} instead of ${tempo}`);
      assert.ok(Math.abs(known.tempo - tempo) < 0.01);
      // the chorus has to stand out, because the best shots go there
      const start = (name) => parts.find((p) => p.part === name).second;
      const mean = (from) => {
        const some = bars(found)
          .filter((b) => b.time >= from - 0.1)
          .slice(0, 4);
        return some.reduce((sum, b) => sum + b.strength, 0) / some.length;
      };
      assert.ok(mean(start('chorus')) > 1.2 * mean(start('intro')), `chorus ${mean(start('chorus'))}, intro ${mean(start('intro'))}`);
    } finally {
      fs.rmSync(trip, {recursive: true, force: true});
    }
  });
