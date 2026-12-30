// Makes sounds out of numbers: noise through a filter, tones, bells, and saving them as WAV files.
import fs from 'node:fs';
import {range} from './core.mjs';

export const RATE = 48000;
const TAU = 2 * Math.PI;

/** Random numbers that are the same on every computer. */
export const random = (seed) => {
  let a = seed * 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
/** Noise through a moving band: centre(t) in Hz, loudness(t), t goes from 0 to 1. A small width sounds like a whistle. */
export const noise = (seconds, centre, width, loudness, seed) => {
  const n = Math.floor(RATE * seconds);
  const r = random(seed);
  const out = new Float32Array(n);
  let low = 0;
  let band = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    const f = 2 * Math.sin(Math.PI * Math.min(0.24, centre(t) / RATE));
    const x = r() * 2 - 1;
    for (let k = 0; k < 2; k++) {
      low += f * band;
      band += f * (x - low - width * band);
    }
    out[i] = band * loudness(t);
  }
  return out;
};
/** A tone with frequency f(t) and loudness(t), t goes from 0 to 1. overtones: loudness of the 1st, 2nd, 3rd … harmonic. */
export const tone = (seconds, f, loudness, overtones = [1]) => {
  const n = Math.floor(RATE * seconds);
  const out = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    phase += (TAU * f(t)) / RATE;
    let x = 0;
    for (let k = 0; k < overtones.length; k++) if (overtones[k]) x += overtones[k] * Math.sin((k + 1) * phase);
    out[i] = x * loudness(t);
  }
  return out;
};
/** A struck piece of metal: partials [frequency, loudness, seconds until it is nearly gone]. */
export const bell = (partials) => {
  const out = new Float32Array(Math.floor(RATE * Math.max(...partials.map((p) => p[2]))));
  for (const [f, loud, seconds] of partials) {
    const n = Math.min(out.length, Math.floor(RATE * seconds));
    for (let i = 0; i < n; i++) out[i] += loud * Math.sin((TAU * f * i) / RATE) * Math.exp((-6 * i) / n);
  }
  return out;
};
/** Adds sounds together. Each one is a sound or [sound, second when it starts, loudness]. */
export const mix = (...parts) => {
  const all = parts.map((p) => (Array.isArray(p) ? [p[0], Math.round((p[1] ?? 0) * RATE), p[2] ?? 1] : [p, 0, 1]));
  const out = new Float32Array(Math.max(...all.map(([s, from]) => s.length + from)));
  for (const [s, from, loud] of all) for (let i = 0; i < s.length; i++) out[from + i] += s[i] * loud;
  return out;
};
export const save = (file, left, right = left, peak = 0.7) => {
  let top = 1e-9;
  for (const side of [left, right]) for (const x of side) top = Math.max(top, Math.abs(x));
  const data = new Int16Array(left.length * 2);
  for (const i of range(left.length)) {
    const loud = (32767 * peak * Math.min(1, (left.length - i) / 400)) / top; // the last few samples fade, a sound cut off hard would click
    data[2 * i] = Math.round(loud * left[i]);
    data[2 * i + 1] = Math.round(loud * (right[i] ?? 0));
  }
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.byteLength, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(RATE, 24);
  head.writeUInt32LE(RATE * 4, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.byteLength, 40);
  fs.writeFileSync(file, Buffer.concat([head, Buffer.from(data.buffer)]));
};
