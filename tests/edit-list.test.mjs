// The plan of a film: everything the guide describes is accepted, and mistakes are reported all at once.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, {before} from 'node:test';
import {ROOT, readJson} from '../tools/lib/core.mjs';
import {TYPES} from '../tools/lib/names.mjs';

const work = path.join(ROOT, 'trips', 'demo', 'work');
const node = (...args) => {
  const {status, stdout, stderr} = spawnSync(process.execPath, args, {cwd: ROOT, encoding: 'utf8'});
  return {ok: status === 0, text: stdout + stderr};
};
/** Saves an edit list in the drawn holiday and asks for its plan. */
const plan = (name, edit) => {
  const file = path.join(work, `edit-${name}.json`);
  fs.writeFileSync(file, typeof edit === 'string' ? edit : JSON.stringify(edit));
  const answer = node('tools/build.mjs', path.relative(ROOT, file), '--plan');
  fs.rmSync(file);
  return answer;
};

before(() => {
  const {ok, text} = node('tools/demo.mjs', '--plan');
  assert.ok(ok, text);
  const song = node('tools/music.mjs', 'trips/demo', '--mood', 'sunny', '--seconds', '60');
  assert.ok(song.ok, song.text);
});

const every = readJson(path.join(ROOT, 'tests', 'every-scene.json'));
const example = readJson(path.join(ROOT, 'docs', 'example.json'));

test('every kind of scene can be planned', () => {
  assert.deepEqual([...new Set([...every.scenes, ...example.scenes].map((s) => s.type ?? 'shot'))].sort(), [...TYPES].sort());
  const {ok, text} = plan('every', every);
  assert.ok(ok, text);
  for (const s of every.scenes) assert.match(text, new RegExp(`\\b${s.id}\\b`));
});

test('all mistakes are found at once and in plain words', () => {
  const {ok, text} = plan('bad', {
    formt: 'portrait',
    format: 'tall',
    colors: {mian: '#fff'},
    music: [{file: 'no-such-song'}, {file: 'own-sunny-1', fromScene: 'nowhere'}],
    route: [
      {name: 'Lisbon', place: 'L1'},
      {name: 'Atlantis', by: 'submarine'},
      {name: 'Paris', place: 'L9', scenery: 'town'},
    ],
    crew: [{file: 'mia', name: 'Mia', seat: [0.5, 162]}, {file: 'nobody'}],
    sounds: [{sound: 'ringg', at: 'a'}],
    scenes: [
      {id: 'a', media: 'P099', beats: 3, transition: 'whipp'},
      {id: 'a', media: 'P001', texts: [{text: 'Hi', size: 170, style: 'plyful'}]},
      {type: 'kaleidoscope', media: 'P001', pattern: 'mandala'},
      {type: 'travl'},
      {type: 'travel', leg: 7, extras: ['nite']},
      {type: 'split', media: ['P001'], layout: 'row'},
      {media: 'V001', from: 900},
      {media: 'V001', from: 5, to: 2},
      {type: 'cast', lines: {Bob: 'hello'}},
    ],
  });
  assert.equal(ok, false);
  for (const word of [
    ...['formt', 'tall', 'mian', 'no-such-song', 'nowhere', 'submarine', 'L9', 'town', 'seat', 'nobody', 'ringg'],
    ...['P099', 'whipp', 'size', 'plyful', 'mandala', 'travl', 'leg', 'nite', 'layout', 'V001 is only 6.0 s long', 'later than from', 'Bob'],
  ])
    assert.ok(text.includes(word), `nothing about "${word}" in:\n${text}`);
  assert.doesNotMatch(text, /\bat .+\.mjs:\d+/); // no program errors
});

test('a broken file says so', () => {
  const {ok, text} = plan('broken', '{"scenes": [');
  assert.equal(ok, false);
  assert.match(text, /PROBLEM/);
});

test('a scene lasts as many beats as it says', () => {
  const {ok, text} = plan('beats', {
    music: [{file: 'own-sunny-1'}],
    scenes: [
      {media: 'P001', beats: 4},
      {media: 'P002', beats: 2},
      {media: 'P003', seconds: 3, exact: true},
    ],
  });
  assert.ok(ok, text);
  const [a, b, c] = [...text.matchAll(/^ +\d+ +[\d.]+ s +([\d.]+) s +shot/gm)].map((m) => Number(m[1]));
  const beat = 60 / 104; // seconds of one beat in the sunny song
  assert.ok(Math.abs(a - 4 * beat) < 0.1, `${a} s`);
  assert.ok(Math.abs(b - 2 * beat) < 0.1, `${b} s`);
  assert.ok(Math.abs(c - 3) < 0.1, `${c} s`);
});
