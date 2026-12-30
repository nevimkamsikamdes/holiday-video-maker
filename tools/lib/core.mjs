// Small things every tool needs: folders, running programs, readable errors.
import {spawn} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pipeline} from 'node:stream/promises';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

export const TOOLS = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
export const ROOT = path.dirname(TOOLS);
/** PORTABLE=1 switches the Mac extras off, so that the Windows and Linux route can be tried on a Mac. */
export const MAC = process.platform === 'darwin' && !process.env.PORTABLE;
export const WINDOWS = process.platform === 'win32';
export const CORES = Math.max(2, os.availableParallelism?.() ?? os.cpus().length);

export const PHOTOS = ['.heic', '.heif', '.jpg', '.jpeg', '.png', '.webp', '.tif', '.tiff', '.gif', '.avif', '.dng'];
export const VIDEOS = ['.mov', '.mp4', '.m4v', '.avi', '.mts', '.m2ts', '.3gp', '.mkv', '.webm'];
export const SONGS = ['.mp3', '.m4a', '.aac', '.wav', '.aif', '.aiff', '.flac', '.ogg', '.opus', '.wma', '.caf', '.qta'];
const ending = (file, list) => list.includes(path.extname(file).toLowerCase());
export const isPhoto = (file) => ending(file, PHOTOS);
export const isVideo = (file) => ending(file, VIDEOS);
export const isSong = (file) => ending(file, SONGS);

/** Something the person (or Claude) can fix. Shown as one line, without a stack trace. */
export class Problem extends Error {}
export const fail = (message) => {
  throw new Problem(message);
};

export const round = (x, digits = 0) => Math.round((x + Number.EPSILON) * 10 ** digits) / 10 ** digits;
export const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
export const range = (n) => Array.from({length: n}, (_, i) => i);
export const hash = (...parts) => crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex').slice(0, 16);
export const list = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => !f.startsWith('.')) : []);
export const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
export const writeJson = (file, data) => fs.writeFileSync(file, JSON.stringify(data, null, 1) + '\n');
/** Path as shown to people and written into files: relative to the project, always with forward slashes. */
export const show = (file) => path.relative(ROOT, file).split(path.sep).join('/') || '.';

/**
 * Runs a program and waits for it. Resolves with its output, throws a Problem when it fails (unless check is false).
 * input: what the program reads, all at once or piece by piece from a generator.
 */
export const run = (program, args, {cwd, env, input, signal, check = true, binary = false, onStdout} = {}) =>
  new Promise((resolve, reject) => {
    const child = spawn(program, args.map(String), {
      cwd,
      env: env ? {...process.env, ...env} : process.env,
      signal,
      windowsHide: true,
      stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'],
    });
    const out = [];
    const err = [];
    child.stdout.on('data', (d) => (onStdout ? onStdout(d) : out.push(d)));
    child.stderr.on('data', (d) => err.push(d));
    child.on('error', (e) => reject(new Problem(`Could not start ${program}: ${e.message}`)));
    child.on('close', (code) => {
      const stdout = binary ? Buffer.concat(out) : Buffer.concat(out).toString('utf8');
      const stderr = Buffer.concat(err).toString('utf8');
      if (code && check) reject(new Problem(`Command failed: ${[path.basename(program), ...args].join(' ').slice(0, 700)}\n${stderr.slice(-1500)}`));
      else resolve({code, stdout, stderr});
    });
    // when the program stops reading, its own message says why
    if (input !== undefined) pipeline(typeof input === 'string' || Buffer.isBuffer(input) ? [input] : input, child.stdin).catch(() => undefined);
  });

/** Does fn for every item, at most `limit` at a time, and returns the results in order. */
export const pool = async (limit, items, fn) => {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    range(Math.min(limit, items.length)).map(async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
};

/** Finds a trip folder: "trips/2026-08-greece" and "2026-08-greece" both work. */
export const tripDir = (name) => {
  for (const dir of [path.resolve(name), path.join(ROOT, name), path.join(ROOT, 'trips', name)]) if (fs.existsSync(path.join(dir, 'originals'))) return dir;
  return fail(`There is no trip called ${name}. Trips: ${list(path.join(ROOT, 'trips')).join(', ') || 'none yet, start with node tools/import.mjs'}`);
};

/** Reads command line options. Prints the help text and stops when something is missing. */
export const options = (help, spec = {}, needed = 1) => {
  let parsed;
  try {
    parsed = parseArgs({args: process.argv.slice(2), options: {help: {type: 'boolean', short: 'h'}, ...spec}, allowPositionals: true});
  } catch (e) {
    console.error(`${e.message}\n\n${help}`);
    process.exit(1);
  }
  if (parsed.values.help || parsed.positionals.length < needed) {
    console.log(help);
    process.exit(parsed.values.help ? 0 : 1);
  }
  return {...parsed.values, _: parsed.positionals};
};

/** Runs a tool's main function when the file was started directly. Problems end as one readable line. */
export const start = async (url, main) => {
  if (!process.argv[1] || pathToFileURL(fs.realpathSync(process.argv[1])).href !== pathToFileURL(fs.realpathSync(fileURLToPath(url))).href) return;
  try {
    await main();
  } catch (e) {
    console.error(e instanceof Problem ? `PROBLEM: ${e.message}` : e);
    process.exitCode = 1;
  }
};
