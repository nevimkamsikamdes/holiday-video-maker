// Draws the picture of the film with Remotion: a hidden browser shows every frame and ffmpeg puts them together.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {bundle} from '@remotion/bundler';
import {ensureBrowser, openBrowser, renderFrames, renderStill, selectComposition} from '@remotion/renderer';
import sharp from 'sharp';
import {CORES, TOOLS, fail, range, run} from './core.mjs';
import {BT709, TAG709, ffmpegInfo} from './ffmpeg.mjs';
import {FPS} from './film.mjs';

const FILM = path.join(TOOLS, 'film');
const WAIT = 120000;
/** A long error message without its middle: what matters stands at the beginning or at the end. */
const shorten = (text) => (text.length > 1800 ? `${text.slice(0, 300)}\n…\n${text.slice(-1500)}` : text);
let served;

/** Builds the page that draws the film. Prepared shots are linked, not copied. */
const serve = async (cache) => {
  if (served) return served;
  const none = path.join(FILM, 'no-public-folder');
  served = await bundle({entryPoint: path.join(FILM, 'src', 'index.tsx'), rootDir: FILM, publicDir: none, enableCaching: false, onProgress: () => undefined});
  const link = path.join(served, 'public');
  fs.rmSync(link, {recursive: true, force: true});
  fs.symlinkSync(path.resolve(cache), link, 'junction'); // a junction is the kind of link Windows allows without administrator rights
  process.on('exit', () => {
    fs.unlinkSync(link); // only the link goes, the prepared shots behind it stay
    fs.rmSync(served, {recursive: true, force: true});
  });
  return served;
};

/** Settings of the picture file. The Mac has an encoder in its chip, everybody else uses x264. */
const pictureEncoder = async () => [
  ...((await ffmpegInfo()).appleEncoder ? ['-c:v', 'h264_videotoolbox'] : ['-c:v', 'libx264', '-preset', 'veryfast']),
  ...['-b:v', '20M', '-pix_fmt', 'yuv420p', ...BT709],
];

/** Makes a film out of pictures that come one after the other. */
const encode = async (pictures, target, signal) => {
  const {program} = await ffmpegInfo();
  const input = ['-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', FPS, '-i', '-'];
  const colours = ['-vf', `scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=bicubic,format=yuv420p,${TAG709}`];
  const args = ['-hide_banner', '-v', 'error', '-y', ...input, ...colours, ...(await pictureEncoder()), target];
  return run(program, args, {input: pictures, signal});
};

/**
 * Completely black? On computers without a strong graphics card the hidden browser now and then takes its picture
 * before the transition is on the page, and one black frame in the middle of a film looks like a broken one.
 */
const isBlack = async (jpeg, {width, height}) => {
  if (jpeg.length > (width * height) / 20) return false; // a black picture is always a small file
  return (await sharp(jpeg).stats()).channels.every((c) => c.max < 16);
};

/** Draws frames `from` to `to` into an MP4 without sound. */
export const drawFilm = async (film, timeline, target, [from, to]) => {
  await ensureBrowser({logLevel: 'error'});
  const serveUrl = await serve(film.cache);
  // Windows and Macs draw with the graphics card, Linux servers usually have none
  const chromiumOptions = {gl: process.env.REMOTION_GL ?? (process.platform === 'linux' ? 'swangle' : 'angle')};
  const problems = new Set();
  const browser = await openBrowser('chrome', {chromiumOptions, logLevel: 'error'});
  const usual = {
    serveUrl,
    inputProps: {timeline},
    chromiumOptions,
    puppeteerInstance: browser,
    timeoutInMilliseconds: WAIT,
    logLevel: 'error',
    onBrowserLog: (l) => l.type === 'error' && problems.add(l.text.slice(0, 400)),
  };
  const started = Date.now();
  const stop = new AbortController();
  try {
    const composition = await selectComposition({...usual, id: 'film'});
    // tabs finish their frames in any order, ffmpeg needs them one after the other
    const frames = range(to - from + 1).map(() => Promise.withResolvers());
    const inOrder = async function* () {
      for (const i of frames.keys()) {
        const picture = await frames[i].promise;
        frames[i] = null; // a long film does not fit into the memory
        yield picture;
      }
    };
    let again = 0;
    let redrawing = Promise.resolve();
    const dark = new Set(); // frames that are black because the film is black there
    /** A black frame gets three more tries, one at a time, because every try opens a tab. If it stays black, it is meant to be, and so are its neighbours. */
    const redraw = (frame, black) =>
      (redrawing = redrawing.then(async () => {
        if (!dark.has(frame - 1) && !dark.has(frame + 1))
          for (let i = 0; i < 3; i++) {
            const {buffer} = await renderStill({...usual, composition, frame, output: null, imageFormat: 'jpeg'});
            if (await isBlack(buffer, composition)) continue;
            again++;
            return buffer;
          }
        dark.add(frame);
        return black;
      }));
    let shown = -10;
    const encoding = encode(inOrder(), path.resolve(target), stop.signal);
    const drawing = renderFrames({
      ...usual,
      composition,
      outputDir: null,
      imageFormat: 'jpeg',
      muted: true,
      frameRange: [from, to],
      concurrency: Number(process.env.RENDER_TABS) || Math.max(1, Math.min(6, Math.floor(CORES / 2), Math.floor(os.totalmem() / 2.5e9))),
      onFrameUpdate: (done) => {
        const percent = Math.floor((100 * done) / frames.length);
        if (percent < shown + 10) return;
        shown = percent;
        process.stdout.write(`${percent} % `);
      },
      onFrameBuffer: async (picture, frame) => frames[frame - from].resolve((await isBlack(picture, composition)) ? await redraw(frame, picture) : picture),
    });
    await Promise.all([drawing, encoding]);
    console.log(
      `\ndrawn in ${Math.round((Date.now() - started) / 1000)} s${again ? `, ${again} of ${frames.length} frames came out black and were drawn again` : ''}`,
    );
  } catch (e) {
    fail(`Drawing failed: ${shorten(String(e.message ?? e))}${problems.size ? `\n${[...problems].join('\n')}` : ''}`);
  } finally {
    stop.abort();
    await browser.close({silent: true});
  }
  for (const p of problems) console.log(`problem in a scene: ${p}`);
};
