// The names an edit list may use stand in three places: the check, the drawing part and the guide. They have to agree.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {ROOT} from '../tools/lib/core.mjs';
import * as names from '../tools/lib/names.mjs';
import {EFFECTS} from '../tools/lib/sounds.mjs';

const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const source = (file) => read(`tools/film/src/${file}.tsx`);
/** The keys of an object in the source: const NAME = { key: …, } */
const keysOf = (file, name) => {
  const from = source(file).split(new RegExp(`const ${name}\\b[^=]*= \\{`))[1];
  assert.ok(from, `${name} is missing in ${file}.tsx`);
  const body = from.slice(0, from.search(/\n\};|\};\n/));
  return body.includes('\n') ? [...body.matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]) : [...body.matchAll(/(\w+): /g)].map((m) => m[1]);
};
const same = (a, b) => assert.deepEqual([...new Set(a)].sort(), [...new Set(b)].sort());

test('every allowed name can be drawn', () => {
  same(keysOf('scenes', 'MOVES'), names.MOVES);
  same([...keysOf('scenes', 'SCENES'), 'montage'], names.TYPES); // a montage is split into single shots before drawing
  same([...keysOf('transitions', 'SHADERS'), 'film', 'page', 'cut'], Object.keys(names.TRANSITIONS));
  same([...keysOf('vehicles', 'VEHICLES'), ...keysOf('vehicles', 'ALSO')], Object.keys(names.VEHICLES));
  same(keysOf('places', 'PLACES'), names.SCENERY);
  same(
    [...source('texts').matchAll(/case '(\w+)'/g)].map((m) => m[1]),
    names.TEXT_STYLES,
  );
});

test('the guide explains every name', () => {
  const guide = read('docs/EDITING.md');
  const marked = [...guide.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).join(' ');
  const wanted = [
    ...['FORMATS', 'COLORS', 'TRANSITIONS', 'VEHICLES'].flatMap((x) => Object.keys(names[x])),
    ...Object.entries(names).flatMap(([key, value]) => (Array.isArray(value) && !['TYPES'].includes(key) ? value : [])),
    ...names.TYPES,
    ...Object.values(names.SCENE_KEYS).flat(),
    ...Object.keys(EFFECTS),
  ];
  const missing = [...new Set(wanted)].filter((x) => !new RegExp(`\\b${x}\\b`).test(marked));
  assert.deepEqual(missing, []);
});

test('both readmes and the rules point only to files that exist', () => {
  for (const file of ['README.md', 'README.cs.md', 'CLAUDE.md', 'THIRD-PARTY.md', 'docs/EDITING.md'])
    for (const [, link] of read(file).matchAll(/(?:\]\(|src=")(?!https?:)([^)"#]+)/g))
      assert.ok(fs.existsSync(path.resolve(ROOT, path.dirname(file), link)), `${file} points to ${link}`);
});
