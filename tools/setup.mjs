// Gets everything ready on Windows, macOS and Linux. Safe to run again at any time.
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {MAC, ROOT, fail, options, start} from './lib/core.mjs';

const HELP = `Gets everything ready. Safe to run again at any time.

  node tools/setup.mjs             what every film needs (about 1 GB on the disk)
  node tools/setup.mjs --people    also the free models that cut people out of photos and find speech, for Windows,
                                   Linux and Macs without Apple's developer tools (downloads about 330 MB more)`;

const modules = path.join(ROOT, 'node_modules');
/** Runs a command in the project and shows what it says. The shell is needed because npm is a script on Windows. */
const command = (line) => spawnSync(line, {cwd: ROOT, stdio: 'inherit', shell: true}).status === 0;

const packages = () => {
  const installed = path.join(modules, '.package-lock.json');
  const wanted = path.join(ROOT, 'package-lock.json');
  if (!fs.existsSync(installed) || fs.statSync(installed).mtimeMs < fs.statSync(wanted).mtimeMs) {
    console.log('Downloading the building blocks …');
    if (!command('npm ci --no-audit --no-fund')) fail('npm could not download everything. Check the internet connection and run the setup again.');
    fs.utimesSync(installed, new Date(), new Date());
  }
  // npm sometimes skips the step that fetches ffmpeg
  const ffmpeg = createRequire(import.meta.url)('ffmpeg-static');
  if (!ffmpeg) console.log('There is no ready-made ffmpeg for this kind of computer, please install ffmpeg yourself.');
  else if (!fs.existsSync(ffmpeg) && !command('node node_modules/ffmpeg-static/install.js')) console.log('ffmpeg could not be downloaded.');
};

/** Makes a tiny clip and reads it again, so that a broken installation shows up here and not in the middle of the work. */
const tryFfmpeg = async () => {
  const {ffmpegInfo, make, videoInfo} = await import('./lib/ffmpeg.mjs');
  const {version} = await ffmpegInfo();
  const clip = path.join(os.tmpdir(), `holiday-video-maker-${process.pid}.mp4`);
  try {
    await make(['-f', 'lavfi', '-i', 'testsrc2=size=320x240:rate=30:duration=1', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', clip]);
    const {width, length} = await videoInfo(clip);
    if (width !== 320 || length < 0.9) fail('ffmpeg works, but its files cannot be read again');
  } finally {
    fs.rmSync(clip, {force: true});
  }
  return version;
};

await start(import.meta.url, async () => {
  const o = options(HELP, {people: {type: 'boolean'}}, 0);
  if (Number(process.versions.node.split('.')[0]) < 22)
    fail(`Node.js ${process.versions.node} is too old. Please install the current version from https://nodejs.org and run this again.`);
  if (process.platform === 'win32' && process.arch === 'arm64')
    fail(
      'This computer has an ARM processor, and the program that draws the films exists only for x64. Windows runs that as well: please install Node.js from https://nodejs.org in the version for x64 and run this again.',
    );
  packages();
  const version = await tryFfmpeg();
  console.log('Getting the hidden browser that draws the films …');
  const {ensureBrowser} = await import('@remotion/renderer');
  await ensureBrowser({logLevel: 'error'});
  const {hasModels, installModels} = await import('./lib/models.mjs');
  if (o.people) await installModels();
  const {hasSwift} = await import('./lib/mac.mjs');
  const {JINGLES} = await import('./lib/sounds.mjs');
  const apple = await hasSwift();
  const smart = apple
    ? 'yes, with the tools of this Mac'
    : hasModels()
      ? 'yes, with the free models'
      : 'not yet. "node tools/setup.mjs --people" adds it for free';
  const {bavail, bsize} = fs.statfsSync(ROOT);
  const free = Math.round((bavail * bsize) / 1e9);

  const table = [
    ['making films', `yes (Node.js ${process.versions.node}, ffmpeg ${version})`],
    ['cutting people out of photos', smart],
    [apple ? 'finding speech and laughter in videos' : 'finding speech in videos', smart],
    ['sounds and music', `own ones${MAC && fs.existsSync(JINGLES) ? ' and those that belong to iMovie on this Mac' : ''}`],
    ['free space on the disk', `${free} GB`],
  ];
  console.log(`\nEverything is ready.\n${table.map(([what, how]) => `  ${what.padEnd(39)}${how}`).join('\n')}`);
  if (free < 15) console.log('NOTE: Films need space, about as much as the photos and videos themselves. Better make some room first.');
  if (/onedrive|dropbox|google drive|mobile documents|icloud/i.test(ROOT))
    console.log('NOTE: This folder belongs to a cloud service, which would upload all photos and films. Better move the project to an ordinary folder.');
  console.log('\nNext: put photos and videos into the folder drop-here and tell Claude "Make a video of my holiday".');
});
