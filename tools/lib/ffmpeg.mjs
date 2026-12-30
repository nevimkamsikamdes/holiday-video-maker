// Finds a complete ffmpeg, reads video details and knows how to turn phone HDR into normal colours.
// macOS uses Apple's own colour conversion and hardware encoder, Windows and Linux use a lookup table and x264.
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {MAC, ROOT, WINDOWS, fail, run} from './core.mjs';
import {writeHdrTables} from './hdr.mjs';

const require = createRequire(import.meta.url);
const NEEDED = [
  'tmix',
  'minterpolate',
  'lut3d',
  'loudnorm',
  'ebur128',
  'alimiter',
  'acompressor',
  'afftdn',
  'signalstats',
  'blurdetect',
  'blackdetect',
  'freezedetect',
  'astats',
  'cas',
];
const exe = (name) => (WINDOWS ? `${name}.exe` : name);

/** The ffmpeg that came with "npm install", or null when its download did not happen. */
export const bundledFfmpeg = () => {
  try {
    const file = require('ffmpeg-static');
    return file && fs.existsSync(file) ? file : null;
  } catch {
    return null;
  }
};

let found;
/** Picks the first complete ffmpeg: FFMPEG from the environment, the one on this computer, the one from npm. */
export const ffmpegInfo = () =>
  (found ??= (async () => {
    for (const program of [process.env.FFMPEG, 'ffmpeg', bundledFfmpeg()].filter(Boolean)) {
      try {
        const filters = (await run(program, ['-hide_banner', '-filters'])).stdout;
        const has = (name) => new RegExp(`\\s${name}\\s`).test(filters);
        if (!NEEDED.every(has)) continue;
        const encoders = (await run(program, ['-hide_banner', '-encoders'])).stdout;
        if (!/libx264\s/.test(encoders)) continue;
        const version = (await run(program, ['-version'])).stdout.match(/version (\S+)/)?.[1] ?? '?';
        const major = Number(version.match(/^n?(\d+)\./)?.[1] ?? 99);
        return {
          program,
          version,
          major,
          appleColours: MAC && has('scale_vt'),
          appleEncoder: MAC && /h264_videotoolbox/.test(encoders),
          hevc: /libx265\s/.test(encoders),
        };
      } catch {
        // not there, try the next one
      }
    }
    return fail('No complete ffmpeg found. Run: node tools/setup.mjs');
  })());

export const ffmpeg = async (args, opts) => run((await ffmpegInfo()).program, ['-hide_banner', '-nostdin', ...args], opts);
/** ffmpeg that writes a file: quiet, overwrites its own temporary files. */
export const make = (args, opts) => ffmpeg(['-v', 'error', '-y', ...args], opts);

let probeProgram;
const ffprobe = async (args) => {
  probeProgram ??= (async () => {
    for (const program of [process.env.FFPROBE, 'ffprobe'].filter(Boolean)) {
      try {
        await run(program, ['-version']);
        return {program};
      } catch {
        // not installed, use the one that comes with Remotion
      }
    }
    for (const name of fs.readdirSync(path.join(ROOT, 'node_modules', '@remotion')).filter((n) => n.startsWith('compositor-'))) {
      const dir = path.join(ROOT, 'node_modules', '@remotion', name);
      if (fs.existsSync(path.join(dir, exe('ffprobe'))))
        return {program: path.join(dir, exe('ffprobe')), cwd: dir, env: {DYLD_LIBRARY_PATH: dir, LD_LIBRARY_PATH: dir}};
    }
    return fail('No ffprobe found. Run: node tools/setup.mjs');
  })();
  const {program, ...opts} = await probeProgram;
  return run(program, ['-v', 'error', ...args], opts);
};

/** Raw details of a video or audio file. */
export const probe = async (file, entries) => JSON.parse((await ffprobe(['-show_entries', entries, '-of', 'json', path.resolve(file)])).stdout);

const known = new Map();
/** Size (already turned the right way up), length, frame rate, HDR kind and whether there is sound. */
export const videoInfo = async (file) => {
  if (known.has(file)) return known.get(file);
  const r = await probe(file, 'stream=codec_type,width,height,avg_frame_rate,color_transfer:stream_side_data=rotation:format=duration:format_tags');
  const s = r.streams.find((x) => x.codec_type === 'video' && x.width);
  if (!s) fail(`${path.basename(file)} has no picture`);
  const turned = (s.side_data_list ?? []).some((d) => Math.abs(Math.trunc(Number(d.rotation ?? 0))) % 180 === 90);
  const [a, b] = (s.avg_frame_rate || '30/1').split('/').map(Number);
  const info = {
    type: 'video',
    width: turned ? s.height : s.width,
    height: turned ? s.width : s.height,
    fps: a / (b || 1) || 30,
    length: Number(r.format.duration ?? 0),
    hdr: {'arib-std-b67': 'hlg', smpte2084: 'pq'}[s.color_transfer] ?? null,
    sound: r.streams.some((x) => x.codec_type === 'audio'),
    tags: r.format.tags ?? {},
  };
  known.set(file, info);
  return info;
};

/** Length of any sound or video file in seconds. */
export const lengthOf = async (file) => Number((await probe(file, 'format=duration')).format.duration);
export const frameCount = async (file) => {
  const s = (await probe(file, 'stream=codec_type,nb_frames')).streams.find((x) => x.codec_type === 'video');
  return Number(s?.nb_frames ?? 0);
};

/** What has to come before -i and into -vf so that a video ends up in normal colours. */
export const normalColours = async (hdr) => {
  if (!hdr) return {before: [], filter: 'format=yuv420p', cwd: undefined};
  if ((await ffmpegInfo()).appleColours) {
    const filter =
      'format=p010le,hwupload,scale_vt=w=iw:h=ih:color_matrix=bt709:color_primaries=bt709:color_transfer=bt709,hwdownload,format=p010le,format=yuv420p';
    return {before: ['-init_hw_device', 'videotoolbox=vt', '-filter_hw_device', 'vt'], filter, cwd: undefined};
  }
  const dir = writeHdrTables(); // the table is named relative to cwd: a Windows drive letter would confuse ffmpeg's filter syntax
  return {
    before: [],
    filter: `scale=in_color_matrix=bt2020:in_range=tv:out_range=pc:flags=bicubic,format=gbrp10le,lut3d=file=${hdr}.cube:interp=tetrahedral,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p`,
    cwd: dir,
  };
};

/** One frame of a video in normal colours as a JPEG that fits into the box, or null when there is none at that second. */
export const videoFrame = async (file, second, [width, height] = [], hdr = null) => {
  const {before, filter, cwd} = await normalColours(hdr);
  const fit = width ? `,scale=${width}:${height}:force_original_aspect_ratio=decrease` : '';
  const picture = ['-frames:v', 1, '-vf', filter + fit, '-q:v', width ? 3 : 1, '-f', 'image2pipe', '-c:v', 'mjpeg', '-'];
  const {stdout} = await ffmpeg(['-v', 'error', ...before, '-ss', Number(second).toFixed(2), '-i', path.resolve(file), ...picture], {
    binary: true,
    check: false,
    cwd,
  });
  return stdout.length ? stdout : null;
};

export const BT709 = ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'];
export const TAG709 = 'setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv';
/** H.264 settings for the short clips the film is made of: very good quality, a keyframe every half second. */
export const clipEncoder = async (width, height) => {
  const mbit = Math.max(6, Math.floor((28 * width * height) / (1080 * 1920)));
  const quality = (await ffmpegInfo()).appleEncoder
    ? ['-c:v', 'h264_videotoolbox', '-b:v', `${mbit}M`]
    : ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-maxrate', `${mbit * 2}M`, '-bufsize', `${mbit * 2}M`, '-pix_fmt', 'yuv420p'];
  return [...quality, '-g', '15', '-bf', '0', ...BT709, '-movflags', '+faststart'];
};

/** A long filter graph goes through a file: Windows allows only about 32,000 characters on the command line. */
export const graphFile = async (file) => ((await ffmpegInfo()).major >= 7 ? ['-/filter_complex', file] : ['-filter_complex_script', file]);

/** Sound of a file as numbers from -1 to 1. */
export const samples = async (file, {rate, channels = 1, filter = 'anull'}) => {
  const r = await ffmpeg(['-v', 'error', '-i', file, '-map', '0:a:0', '-vn', '-af', filter, '-ac', channels, '-ar', rate, '-f', 'f32le', '-'], {binary: true});
  return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
};
