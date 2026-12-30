// The film runs back like an old video cassette: noise on the picture, REW in the corner, the date and the counter go back too.
import React from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import {CAMERA, Scene, between, useUnit} from './base';
import {createFilter} from './effect';

const vhs = createFilter(
  'vhs',
  `#version 300 es
precision highp float;
uniform sampler2D u; uniform float t, k, still; in vec2 v; out vec4 result;
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 p = v; float row = floor(p.y * 320.0), tick = floor(t * 30.0), noise = 0.0;
  p.x += (h(row + tick * 1.7) - 0.5) * 0.005 * k + sin(p.y * 9.0 + t * 21.0) * 0.0035 * k; // lines tremble a little
  for (int i = 0; i < 3; i++) { // bands of noise run over the picture, on a paused tape they stand
    float f = float(i), y = still > 0.5 ? 0.18 + 0.33 * f + 0.02 * sin(tick) : fract(t * (0.55 + 0.23 * f) + f * 0.37), s = 0.028 + 0.02 * h(f + 3.0), d = smoothstep(s, 0.0, abs(p.y - y));
    noise += d; p.x += d * (0.05 * sin(p.y * 90.0 + t * 40.0) + (h(row * 3.1 + tick) - 0.5) * 0.16) * k;
  }
  float bottom = smoothstep(0.045, 0.0, p.y); p.x += bottom * (0.10 + 0.05 * sin(tick)) * k; noise += bottom * 0.7;
  float b = 0.0045 * k; vec3 c = vec3(texture(u, clamp(p + vec2(b, 0.0), 0.0, 1.0)).r, texture(u, clamp(p, 0.0, 1.0)).g, texture(u, clamp(p - vec2(b * 1.4, 0.0), 0.0, 1.0)).b);
  vec3 beside = texture(u, clamp(p - vec2(0.012 * k, 0.0), 0.0, 1.0)).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114)), lb = dot(beside, vec3(0.299, 0.587, 0.114));
  c = mix(c, vec3(l) + (beside - lb) * 1.05, 0.45 * k); c = mix(vec3(l), c, 1.0 - 0.12 * k); // colours bleed to the side
  float dash = step(0.90, h2(vec2(floor(p.x * 26.0 + h(row) * 26.0), row + tick * 7.0))); c = mix(c, vec3(0.95), clamp(noise, 0.0, 1.0) * dash * 0.85 * k);
  c += (h2(vec2(floor(v.x * 540.0), floor(v.y * 960.0) + tick)) - 0.5) * 0.10 * k; c *= 1.0 - 0.10 * k * (0.5 + 0.5 * sin(v.y * 960.0 * 3.14159)); c *= 1.0 + 0.05 * k * sin(t * 47.0);
  result = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
);

const SIGNS: Record<string, string[]> = {back: ['M22 2 L2 14 L22 26 Z', 'M44 2 L24 14 L44 26 Z'], play: ['M4 2 L26 14 L4 26 Z'], stop: ['M4 4 H26 V24 H4 Z']};
const two = (x: number) => String(Math.floor(x)).padStart(2, '0');

/** What a video camera writes into its picture: a sign (back, play or stop) with a word, a counter on the right and the date below. */
export const CameraDisplay = ({sign, text, time, date, opacity = 1}: {sign: string; text: string; time?: number; date?: string; opacity?: number}) => {
  const u = useUnit();
  const size = 88 * u;
  const width = sign === 'back' ? 46 : 30;
  const t = Math.max(0, time ?? 0);
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        fontFamily: `"${CAMERA}"`,
        color: '#fff',
        fontSize: size,
        lineHeight: 1,
        letterSpacing: '0.02em',
        opacity,
        textShadow: `0 0 ${14 * u}px rgba(255,255,255,.55), ${3 * u}px ${3 * u}px 0 rgba(0,0,0,.7)`,
      }}
    >
      <div style={{position: 'absolute', left: '6.5%', top: '3.4%', display: 'flex', gap: 22 * u, alignItems: 'center'}}>
        <svg
          width={width * 1.75 * u}
          height={28 * 1.75 * u}
          viewBox={`0 0 ${width} 28`}
          style={{filter: `drop-shadow(${3 * u}px ${3 * u}px 0 rgba(0,0,0,.7))`}}
        >
          {(SIGNS[sign] ?? []).map((d) => (
            <path key={d} d={d} fill="#fff" />
          ))}
        </svg>
        {text}
      </div>
      {time === undefined ? null : (
        <div style={{position: 'absolute', right: '6.5%', top: '3.4%'}}>{`${Math.floor(t / 60)}:${two(t % 60)}:${two((t % 1) * 30)}`}</div>
      )}
      {date ? <div style={{position: 'absolute', left: '6.5%', bottom: '4.2%', fontSize: size * 1.12}}>{date}</div> : null}
    </div>
  );
};

/** times: which second of the film every frame shows, brake: for how many frames the picture stands, dates: [from frame, date]. */
export const Rewind = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const still = f < s.brake;
  const date = (s.dates as [number, string][]).findLast(([from]) => from <= f)?.[1];
  const blink = !still && f < s.brake + 40 && Math.floor(f / 6) % 4 === 3;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <Video
        src={staticFile(s.media[0].src)}
        muted
        objectFit="cover"
        style={{width: '100%', height: '100%', display: 'block'}}
        effects={[vhs({t: f / fps, k: still ? between(f, 0, 6, 0.35, 1) : 0.85, still: still ? 1 : 0})]}
      />
      <CameraDisplay
        sign={still ? 'stop' : 'back'}
        text={still ? 'STOP' : 'REW'}
        time={s.times[Math.min(f, s.times.length - 1)]}
        date={date}
        opacity={blink ? 0.35 : 1}
      />
    </AbsoluteFill>
  );
};
