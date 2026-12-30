// A colourful "trip": the picture waves, folds into a kaleidoscope and floats through colours.
import React from 'react';
import {AbsoluteFill, interpolate, random, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import {EMOJI, Scene, clamped, tap, useUnit} from './base';
import {createFilter} from './effect';

const kaleidoscope = createFilter(
  'kaleidoscope',
  `#version 300 es
precision highp float;
uniform sampler2D u; uniform float t, k, pattern, ratio, pulse, amount; in vec2 v; out vec4 result;
vec2 mirror(vec2 p) { return abs(mod(p + 1.0, 2.0) - 1.0); }
vec3 S(vec2 d) { return texture(u, mirror(d / vec2(ratio, 1.0) + vec2(0.5, 0.52))).rgb; }
vec3 rainbow(float x) { return 0.5 + 0.5 * cos(6.28318 * (x + vec3(0.0, 0.33, 0.67))); }
vec3 hue(vec3 c, float a) { const vec3 w = vec3(0.57735); return c * cos(a) + cross(w, c) * sin(a) + w * dot(w, c) * (1.0 - cos(a)); }
void main() {
  vec2 d = (v - vec2(0.5, 0.52)) * vec2(ratio, 1.0);
  d += k * 0.026 * vec2(sin(d.y * 11.0 + t * 2.6) + 0.5 * sin(d.y * 23.0 - t * 3.7), cos(d.x * 13.0 - t * 2.2) + 0.5 * sin(d.x * 19.0 + t * 3.1));
  float r = length(d), whirl = k * 1.15 * sin(t * 0.9) * exp(-r * 2.4); d = mat2(cos(whirl), sin(whirl), -sin(whirl), cos(whirl)) * d;
  if (pattern > 0.5) { // one slice is mirrored all around
    float slice = 3.14159265 / pattern, a = atan(d.y, d.x) + t * 0.32; a = abs(mod(a, 2.0 * slice) - slice) + 0.35;
    d = mix(d, length(d) * vec2(cos(a), sin(a)) * 1.15 + vec2(0.02, -0.05), smoothstep(0.2, 0.9, k));
  }
  d *= 1.0 - k * (0.06 + 0.07 * sin(t * 1.7)) - pulse;
  vec2 split = normalize(d + 0.0001) * k * (0.012 + 0.008 * sin(t * 2.3));
  vec3 c = vec3(S(d + split).r, S(d).g, S(d - split).b), echo = vec3(0.0);
  for (int i = 1; i < 5; i++) { float m = float(i); echo += S(d * (1.0 - 0.09 * m * (1.0 + 0.35 * sin(t * 1.3)))) * rainbow(0.17 * m - t * 0.16); }
  c = mix(c, max(c * 0.7, echo * 0.52), 0.42 * k);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); r = length(d);
  c = mix(c, rainbow(l * 1.1 - t * 0.21 + r * 0.8) * (0.35 + 1.05 * l), 0.24 * k * amount);
  c = hue(c, k * amount * (0.75 * sin(t * 0.9) + r * 0.9)); c = mix(vec3(dot(c, vec3(0.3333))), c, 1.0 + 0.6 * k) * (1.0 + 0.12 * k);
  result = vec4(clamp(c, 0.0, 1.0), 1.0);
}`,
);

/** pattern 0 = only waves and colours, 3 to 6 = kaleidoscope; strength 0 to 1; saturation 0 to 2; fadeIn and fadeOut in frames; emoji float around. */
export const Kaleidoscope = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const u = useUnit();
  const t = s.clock + f / fps;
  const comes = s.fadeIn ? interpolate(f, [0, s.fadeIn], [0, 1], clamped) : 1;
  const goes = s.fadeOut ? interpolate(f, [s.n - s.fadeOut, s.n], [1, 0], clamped) : 1;
  const strength = (s.strength ?? 1) * comes * goes;
  const pulse = tap(
    f,
    s.hits.filter((b) => b > s.lead + 2),
    0.07 * (s.pulse ?? 1),
  );
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <Video
        src={staticFile(s.media[0].src)}
        muted
        objectFit="cover"
        style={{width: '100%', height: '100%', display: 'block'}}
        effects={[kaleidoscope({t, k: strength, pattern: s.pattern ?? 0, amount: s.saturation ?? 1, pulse})]}
      />
      {((s.emoji ?? []) as string[]).map((e, i) => {
        const x = 50 + 40 * Math.sin(t * 0.55 + i * 2.4 + random(e) * 3);
        const y = 50 + 38 * Math.cos(t * 0.43 + i * 1.9);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              fontFamily: EMOJI,
              fontSize: (150 + 60 * Math.sin(t * 1.1 + i)) * u,
              lineHeight: 1.1,
              transform: `translate(-50%,-50%) rotate(${Math.sin(t * 0.8 + i) * 40}deg)`,
              filter: `hue-rotate(${t * 90 + i * 70}deg) drop-shadow(0 0 ${26 * u}px rgba(255,255,255,.75))`,
              opacity: Math.min(1, strength * 1.3),
            }}
          >
            {e}
          </div>
        );
      })}
      <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 45%, rgba(20,0,60,${0.3 * strength}) 100%)`}} />
    </AbsoluteFill>
  );
};
