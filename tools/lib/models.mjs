// The extra for Windows, Linux and Macs without Apple's tools: two small open models that run on this computer.
// BiRefNet lite cuts people out of photos, Silero VAD finds speech. "node tools/setup.mjs --people" installs them.
import crypto from 'node:crypto';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {TOOLS, WINDOWS, fail, run} from './core.mjs';
import {samples} from './ffmpeg.mjs';
import {sharp} from './pictures.mjs';

const DIR = path.join(TOOLS, 'models');
const RUNTIME = 'onnxruntime-node@1.31.1';
const FROM = 'https://huggingface.co/onnx-community';
const MODELS = {
  people: {
    file: 'birefnet-lite.onnx',
    url: `${FROM}/BiRefNet_lite-ONNX/resolve/de15b22ba131738a16dff04aab8bdf8dc32e3ac1/onnx/model.onnx`,
    size: 224005088,
    sha256: '5600024376f572a557870a5eb0afb1e5961636bef4e1e22132025467d0f03333',
  },
  speech: {
    file: 'silero-vad.onnx',
    url: `${FROM}/silero-vad/resolve/e71cae966052b992a7eca6b17738916ce0eca4ec/onnx/model.onnx`,
    size: 2243022,
    sha256: 'a4a068cd6cf1ea8355b84327595838ca748ec29a25bc91fc82e6c299ccdc5808',
  },
};
const runtime = path.join(DIR, 'node_modules', 'onnxruntime-node', 'package.json');
export const hasModels = () => fs.existsSync(runtime) && Object.values(MODELS).every((m) => fs.existsSync(path.join(DIR, m.file)));

export const installModels = async () => {
  fs.mkdirSync(DIR, {recursive: true});
  if (!fs.existsSync(runtime)) {
    console.log('Installing the engine for the models (about 100 MB) …');
    fs.writeFileSync(path.join(DIR, 'package.json'), '{"private": true}\n');
    // npm is a .cmd file on Windows, which only starts through a shell
    if (WINDOWS) await run('cmd.exe', ['/d', '/s', '/c', `npm install --no-fund --no-audit ${RUNTIME}`], {cwd: DIR});
    else await run('npm', ['install', '--no-fund', '--no-audit', RUNTIME], {cwd: DIR});
  }
  for (const m of Object.values(MODELS)) {
    const target = path.join(DIR, m.file);
    if (fs.existsSync(target)) continue;
    console.log(`Downloading ${m.file} (${Math.round(m.size / 1e6)} MB) from huggingface.co …`);
    const answer = await fetch(m.url);
    if (!answer.ok) fail(`The download failed: ${answer.status} ${answer.statusText}`);
    const hash = crypto.createHash('sha256');
    const out = fs.createWriteStream(`${target}.part`);
    for await (const chunk of answer.body) {
      hash.update(chunk);
      if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    }
    await new Promise((r) => out.end(r));
    if (hash.digest('hex') !== m.sha256) fail(`${m.file} arrived damaged. Run the setup again.`);
    fs.renameSync(`${target}.part`, target);
  }
};

const sessions = {};
const session = (name) => {
  const ort = createRequire(runtime)('onnxruntime-node');
  sessions[name] ??= ort.InferenceSession.create(path.join(DIR, MODELS[name].file), {executionProviders: ['cpu']});
  return sessions[name].then((s) => ({ort, s}));
};

/** Cuts the main person or thing out of a picture. Returns the mask as one byte per pixel. */
export const foregroundMask = async (picture, width, height) => {
  const {ort, s} = await session('people');
  const SIDE = 1024;
  const rgb = await sharp(await picture.clone().removeAlpha().png().toBuffer())
    .resize(SIDE, SIDE, {fit: 'fill'})
    .raw()
    .toBuffer();
  const input = new Float32Array(3 * SIDE * SIDE);
  const [mean, spread] = [
    [0.485, 0.456, 0.406],
    [0.229, 0.224, 0.225],
  ];
  for (let i = 0; i < SIDE * SIDE; i++) for (let c = 0; c < 3; c++) input[c * SIDE * SIDE + i] = (rgb[3 * i + c] / 255 - mean[c]) / spread[c];
  const result = await s.run({[s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIDE, SIDE])});
  const mask = Buffer.from(Uint8Array.from(result[s.outputNames[0]].data, (x) => Math.round(255 / (1 + Math.exp(-x)))));
  return sharp(mask, {raw: {width: SIDE, height: SIDE, channels: 1}})
    .resize(width, height, {fit: 'fill'})
    .extractChannel(0)
    .raw()
    .toBuffer();
};

/** Seconds of a recording in which somebody speaks: [[from, to], …] */
export const speechParts = async (file) => {
  const {ort, s} = await session('speech');
  const RATE = 16000;
  const WINDOW = 512;
  const BEFORE = 64; // the model wants to hear the end of the last piece again
  const x = await samples(file, {rate: RATE});
  let state = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128]);
  const sr = new ort.Tensor('int64', BigInt64Array.from([BigInt(RATE)]), []);
  const parts = [];
  for (let i = 0; i + WINDOW <= x.length; i += WINDOW) {
    const piece = new Float32Array(BEFORE + WINDOW);
    piece.set(x.subarray(Math.max(0, i - BEFORE), i + WINDOW), i ? 0 : BEFORE);
    const r = await s.run({input: new ort.Tensor('float32', piece, [1, piece.length]), state, sr});
    state = r.stateN;
    const t = i / RATE;
    if (r.output.data[0] < 0.5) continue;
    if (parts.length && t - parts.at(-1)[1] < 0.6) parts.at(-1)[1] = t + WINDOW / RATE;
    else parts.push([t, t + WINDOW / RATE]);
  }
  return parts.filter(([a, b]) => b - a > 0.35);
};
