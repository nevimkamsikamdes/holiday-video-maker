// Transitions between shots, drawn by the graphics chip. Every one gets the leaving picture A, the coming picture B and the progress p from 0 to 1.
import {makeHtmlInCanvasPresentation, type HtmlInCanvasShader, type TransitionPresentation} from '@remotion/transitions';
import {bookFlip} from '@remotion/transitions/book-flip';
import {filmBurn} from '@remotion/transitions/film-burn';
import {createProgram, createTexture} from './gl';

export type TransitionSpec = {type: string; n: number; before: number; direction?: string; center?: [number, number]; color?: string; seed?: number};
type Props = {direction?: [number, number]; center?: [number, number]; color?: string; seed?: number};

const VERTEX = `#version 300 es
in vec2 a_pos; out vec2 v;
void main() { v = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5); gl_Position = vec4(a_pos, 0.0, 1.0); }`;

const HEAD = `#version 300 es
precision highp float;
uniform sampler2D u_a; uniform sampler2D u_b;
uniform float p; uniform float ratio; uniform float seed; uniform vec2 dir; uniform vec2 center; uniform vec3 color;
in vec2 v; out vec4 result;
vec2 mirror(vec2 u) { return abs(mod(u + 1.0, 2.0) - 1.0); }
vec3 A(vec2 u) { return texture(u_a, mirror(u)).rgb; }
vec3 B(vec2 u) { return texture(u_b, mirror(u)).rgb; }
float rnd(vec2 c) { return fract(sin(dot(c, vec2(12.9898, 78.233)) + seed * 3.17) * 43758.5453); }
float line(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(rnd(vec2(i, 1.7)), rnd(vec2(i + 1.0, 1.7)), f); }
float ragged(float x) { return line(x) * 0.5 + line(x * 2.3 + 9.0) * 0.28 + line(x * 6.1 + 3.0) * 0.14 + line(x * 17.0) * 0.08; }
vec2 turn(vec2 u, vec2 c, float a) { vec2 d = (u - c) * vec2(ratio, 1.0); d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; return d / vec2(ratio, 1.0) + c; }
float ease(float x) { return x < 0.5 ? 2.0 * x * x : 1.0 - pow(-2.0 * x + 2.0, 2.0) / 2.0; }
float ease3(float x) { return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0; }
float far() { return length(max(center, 1.0 - center) * vec2(ratio, 1.0)); }
`;

// At p = 0 every one has to show exactly A and at p = 1 exactly B: Remotion keeps the finished transition on the coming shot until its end.
const SHADERS: Record<string, string> = {
  // the camera is thrown to the side, blurred in the direction of the movement
  whip: `void main() {
    bool first = p < 0.5; float q = first ? p * 2.0 : (1.0 - p) * 2.0; float s = pow(q, 2.6) * 0.95 * (first ? 1.0 : -1.0);
    float r = 0.42 * pow(q, 2.0); vec3 c = vec3(0.0); float t = rnd(v);
    for (int i = 0; i < 32; i++) { vec2 u = v + dir * (s + ((float(i) + t) / 32.0 - 0.5) * r); c += first ? A(u) : B(u); }
    result = vec4(c / 32.0, 1.0); }`,
  // flight forwards (or backwards with the direction "out")
  zoom: `void main() {
    bool first = p < 0.5; float q = first ? p * 2.0 : (1.0 - p) * 2.0; float e = pow(q, 2.4); bool back = dir.x < 0.0;
    float z = first ? (back ? 1.0 + 1.1 * e : 1.0 - 0.62 * e) : (back ? 1.0 - 0.62 * e : 1.0 + 1.1 * e);
    vec3 c = vec3(0.0); float t = rnd(v);
    for (int i = 0; i < 28; i++) { float k = z * (1.0 + ((float(i) + t) / 28.0 - 0.5) * 0.45 * e); vec2 u = center + (v - center) * k; c += first ? A(u) : B(u); }
    result = vec4(c / 28.0, 1.0); }`,
  // the camera turns around
  spin: `void main() {
    bool first = p < 0.5; float q = first ? p * 2.0 : (1.0 - p) * 2.0; float e = pow(q, 2.2); float s = dir.x < 0.0 ? -1.0 : 1.0;
    float a = 1.5 * e * (first ? 1.0 : -1.0) * s; float z = 1.0 - 0.38 * e; vec3 c = vec3(0.0); float t = rnd(v);
    for (int i = 0; i < 28; i++) { float k = ((float(i) + t) / 28.0 - 0.5); vec2 u = turn(vec2(0.5) + (v - 0.5) * z, vec2(0.5), a + k * 0.5 * e); c += first ? A(u) : B(u); }
    result = vec4(c / 28.0, 1.0); }`,
  // flight through a dark place in the picture (a phone, a window, a door): the next shot grows out of it
  tunnel: `void main() {
    float e = p * p; vec2 ua = center + (v - center) * (1.0 - 0.55 * e); vec3 a = vec3(0.0);
    for (int i = 0; i < 12; i++) { float k = 1.0 + (float(i) / 12.0) * 0.22 * p; a += A(center + (ua - center) * k); } a /= 12.0;
    float d = length((v - center) * vec2(ratio, 1.0)); float R = pow(clamp((p - 0.12) / 0.88, 0.0, 1.0), 2.1) * max(1.75, far() * 1.2);
    vec3 b = B(center + (v - center) * mix(1.9, 1.0, 1.0 - pow(1.0 - p, 2.0)));
    float inside = smoothstep(R, R * 0.86 - 0.002, d); float ring = smoothstep(R * 1.35 + 0.02, R, d);
    a *= 1.0 - 0.9 * ring * step(0.001, R); result = vec4(mix(a, b, inside), 1.0); }`,
  // the next shot shines through the dark parts first
  dark: `void main() {
    vec3 a = A(v), b = B(v); float l = dot(a, vec3(0.2126, 0.7152, 0.0722)); float m = mix(-0.12, 1.15, p);
    result = vec4(mix(a, b, smoothstep(m + 0.09, m - 0.09, l)), 1.0); }`,
  // broken picture
  glitch: `void main() {
    float q = 1.0 - abs(p - 0.5) * 2.0; float stage = floor(p * 9.0); vec2 u = v;
    float row = floor(u.y * (8.0 + 22.0 * rnd(vec2(stage, 4.0)))); float n = rnd(vec2(row, stage));
    u.x += (n - 0.5) * 0.5 * q * step(0.45, rnd(vec2(row * 1.7, stage + 2.0))); float d = 0.028 * q;
    bool b = rnd(vec2(row, stage + 7.0)) < p * 1.25 - 0.125; vec3 c;
    c.r = b ? B(u + vec2(d, 0.0)).r : A(u + vec2(d, 0.0)).r; c.g = b ? B(u).g : A(u).g; c.b = b ? B(u - vec2(d, 0.0)).b : A(u - vec2(d, 0.0)).b;
    c += (rnd(v + stage) - 0.5) * 0.18 * q; result = vec4(c, 1.0); }`,
  // torn paper
  paper: `void main() {
    vec2 s = normalize(dir + vec2(0.0001)); float along = dot(v - 0.5, s) + 0.5, across = dot(v - 0.5, vec2(-s.y, s.x)) / (abs(s.x) > 0.5 ? ratio : 1.0);
    float e = ease(p); float edge = 1.22 - 1.44 * e + (ragged(across * 5.0 + 3.0) - 0.5) * 0.17;
    float white = 0.022 + 0.034 * ragged(across * 11.0 + 20.0); float d = along - edge;
    vec3 a = A(v + s * 0.05 * e), b = B(v - s * 0.06 * (1.0 - e)); vec3 paper = vec3(0.965, 0.95, 0.925) * (0.93 + 0.07 * rnd(floor(v * 420.0)));
    float shade = smoothstep(-0.07, 0.0, d) * 0.5; result = vec4(d < 0.0 ? a * (1.0 - shade) : (d < white ? paper : b), 1.0); }`,
  // smoke comes out of one place, covers the picture and dissolves into the next shot
  smoke: `float cell(vec2 x) { vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(rnd(i), rnd(i + vec2(1.0, 0.0)), f.x), mix(rnd(i + vec2(0.0, 1.0)), rnd(i + vec2(1.0, 1.0)), f.x), f.y); }
  float cloud(vec2 x) { float s = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { s += a * cell(x); x = mat2(1.6, 1.2, -1.2, 1.6) * x + 3.1; a *= 0.5; } return s; }
  void main() {
    vec2 d = (v - center) * vec2(ratio, 1.0); float r = length(d), time = p * 2.4; vec2 w = vec2(cloud(d * 2.6 + vec2(0.0, time * 0.9)), cloud(d * 2.6 + vec2(5.2, -time * 0.7)));
    float h = cloud(d * 2.2 + 1.9 * w + vec2(0.0, time)); float R = 2.4 * pow(clamp(p / 0.52, 0.0, 1.0), 1.15);
    float cover = smoothstep(R, R - 0.75, r + (0.5 - h) * 1.1) * smoothstep(0.0, 0.05, p); float gone = smoothstep(0.54, 1.0, p);
    float a = cover * (1.0 - smoothstep(h - 0.22, h + 0.22, gone * 1.45 - 0.23)); vec2 q = v + (w - 0.5) * 0.05 * a;
    vec3 c = mix(vec3(0.56, 0.6, 0.62), vec3(0.98), smoothstep(0.22, 0.74, h + 0.35 * (w.y - 0.5))); c = mix(c, c * (0.75 + 0.5 * cos(6.2831 * (h * 1.3 + p + vec3(0.0, 0.33, 0.67)))), 0.45 * gone);
    result = vec4(mix(p < 0.53 ? A(q) : B(q), c, a), 1.0); }`,
  // a wave with foam
  wave: `void main() {
    float e = ease(p); float x = v.x * 6.2831;
    float level = 1.2 - 1.6 * e + 0.045 * sin(x * 1.3 + p * 9.0) + 0.02 * sin(x * 3.1 - p * 14.0) + 0.02 * (ragged(v.x * 14.0 + p * 6.0) - 0.5);
    float d = v.y - level; float foam = 0.03 + 0.05 * ragged(v.x * 9.0 - p * 5.0);
    vec3 a = A(v + vec2(0.0, 0.05 * e)); vec3 b = B(v + vec2(0.012 * sin(v.y * 40.0 + p * 20.0) * (1.0 - e), 0.0));
    vec3 water = mix(vec3(0.75, 0.96, 0.97), b, smoothstep(foam, foam + 0.16, d)); float bubbles = step(0.35, ragged(v.x * 60.0 + v.y * 40.0) + 0.5 * smoothstep(foam, 0.0, d));
    result = vec4(d < 0.0 ? a * (1.0 - 0.25 * smoothstep(-0.05, 0.0, d)) : (d < foam ? mix(water, vec3(1.0), bubbles) : water), 1.0); }`,
  // white flash with a jerk
  flash: `void main() {
    float q = 1.0 - abs(p - 0.5) * 2.0; vec2 u = center + (v - center) * (1.0 - 0.13 * q); vec3 c = p < 0.5 ? A(u) : B(u);
    result = vec4(mix(c, vec3(1.0, 0.985, 0.95), pow(q, 1.6) * 0.96), 1.0); }`,
  // through black, for a camera that ended covered
  black: `void main() { float q = 1.0 - abs(p - 0.5) * 2.0; result = vec4((p < 0.5 ? A(v) : B(v)) * (1.0 - smoothstep(0.0, 0.92, q)), 1.0); }`,
  dissolve: `void main() { float e = smoothstep(0.0, 1.0, p); result = vec4(mix(A(0.5 + (v - 0.5) * (1.0 - 0.05 * e)), B(0.5 + (v - 0.5) * (1.05 - 0.05 * e)), e), 1.0); }`,
  // circle with a coloured edge
  circle: `void main() {
    float e = ease3(p); float d = length((v - center) * vec2(ratio, 1.0)); float R = e * max(1.35, far() * 1.02), O = pow(e, 0.8) * max(1.6, far() * 1.2) + 0.0001;
    result = vec4(d < R ? B(center + (v - center) * (1.35 - 0.35 * e)) : (d < O ? color : A(v)), 1.0); }`,
  // coloured panels cross the picture
  cube: `void main() {
    vec2 s = normalize(dir + vec2(0.0001)); float along = 1.0 - (dot(v - 0.5, s) + 0.5); float slant = 0.12 * (dot(v - 0.5, vec2(-s.y, s.x)));
    float e = ease(p); float x = along + slant; float front = e * 2.6 - 0.2;
    result = vec4(x < front - 1.05 ? B(v + s * 0.12 * (1.0 - e)) : (x < front - 0.5 ? color : (x < front - 0.28 ? vec3(1.0, 0.98, 0.94) : (x < front ? color * 0.55 : A(v - s * 0.1 * e)))), 1.0); }`,
  // the person jumps in before the picture behind them: until then the coming picture is transparent, see Layered
  figure: `void main() { vec4 b = texture(u_b, v); result = vec4(mix(A(v), b.rgb, b.a), 1.0); }`,
  // the picture is cut into stripes that leave in opposite directions
  stripes: `void main() {
    float n = 5.0; bool upright = abs(dir.x) < 0.5; float i = floor((upright ? v.x : v.y) * n); float late = i * 0.06; float q = clamp((p - late) / (1.0 - 0.06 * (n - 1.0)), 0.0, 1.0);
    float e = ease3(q); float s = mod(i, 2.0) < 0.5 ? 1.0 : -1.0; float y = (upright ? v.y : v.x) + s * e;
    float r = 0.10 * (1.0 - abs(q - 0.5) * 2.0); vec3 c = vec3(0.0);
    for (int k = 0; k < 10; k++) { float yy = y + (float(k) / 10.0 - 0.5) * r; bool inA = yy >= 0.0 && yy <= 1.0; float w = inA ? yy : yy - s; vec2 u = upright ? vec2(v.x, w) : vec2(w, v.y); c += inA ? A(u) : B(u); }
    result = vec4(c / 10.0, 1.0); }`,
};

const toNumbers = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const shader =
  (code: string): HtmlInCanvasShader<Props> =>
  (canvas) => {
    const gl = canvas.getContext('webgl2', {premultipliedAlpha: true}) as WebGL2RenderingContext;
    const {program, square} = createProgram(gl, HEAD + code, VERTEX);
    const [from, to] = [createTexture(gl), createTexture(gl)];
    const at = (name: string) => gl.getUniformLocation(program, name);
    return {
      clear: () => {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      cleanup: () => {
        gl.deleteProgram(program);
        gl.deleteTexture(from);
        gl.deleteTexture(to);
      },
      // Remotion calls the coming shot prevImage and the leaving one nextImage
      draw: ({prevImage: coming, nextImage: leaving, width, height, time, passedProps: o}) => {
        if ((!coming && !leaving) || coming?.width === 0 || leaving?.width === 0) return;
        gl.viewport(0, 0, width, height);
        gl.useProgram(program);
        gl.bindVertexArray(square);
        for (const [i, texture, image, name] of [
          [0, from, leaving, 'u_a'],
          [1, to, coming, 'u_b'],
        ] as const) {
          gl.activeTexture(gl.TEXTURE0 + i);
          gl.bindTexture(gl.TEXTURE_2D, texture);
          if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
          gl.uniform1i(at(name), i);
        }
        gl.uniform1f(at('p'), !coming ? 0 : !leaving ? 1 : time);
        gl.uniform1f(at('ratio'), width / height);
        gl.uniform1f(at('seed'), o.seed ?? 1);
        gl.uniform2fv(at('dir'), o.direction ?? [1, 0]);
        gl.uniform2fv(at('center'), o.center ?? [0.5, 0.5]);
        gl.uniform3fv(at('color'), toNumbers(o.color ?? '#ff5a36'));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
    };
  };

const PRESENTATIONS = Object.fromEntries(Object.entries(SHADERS).map(([name, code]) => [name, makeHtmlInCanvasPresentation<Props>(shader(code))]));
const DIRECTIONS: Record<string, [number, number]> = {left: [1, 0], right: [-1, 0], up: [0, 1], down: [0, -1], in: [1, 0], out: [-1, 0]};

export const presentationOf = (t: TransitionSpec): TransitionPresentation<any> => {
  if (t.type === 'film') return filmBurn({seed: t.seed ?? 3});
  if (t.type === 'page') return bookFlip({direction: t.direction === 'right' ? 'from-left' : 'from-right'});
  const present = PRESENTATIONS[t.type];
  if (!present) throw new Error(`Unknown transition ${t.type}`);
  return present({
    direction: DIRECTIONS[t.direction ?? 'left'] ?? [1, 0],
    center: t.center ? [t.center[0] / 100, t.center[1] / 100] : [0.5, 0.5],
    color: t.color,
    seed: t.seed,
  });
};
