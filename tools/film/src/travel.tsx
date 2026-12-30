// On the way to the next stop: people cut out of photos jump into a ship, plane, train, bus, van or car, it hoots and goes over the map.
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {AbsoluteFill, Easing, Img, interpolate, random, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import type {GeoProjection} from 'd3-geo';
import {
  EMOJI,
  HAND,
  HEADLINE,
  PLAYFUL,
  Person,
  Scene,
  Stop,
  TEXT,
  between,
  clamped,
  fitText,
  formatNumber,
  measure,
  tap,
  useLow,
  useTimeline,
  useUnit,
  word,
} from './base';
import {Path, distance, drawMap, drawPath, pathBetween, pathLength, projectionAt} from './geo';
import {Place} from './places';
import {emojiOf, hornOf, vehicleOf} from './vehicles';

const JUMP = 13; // frames in the air
const SUITCASES = ['#ff4f5e', '#ffd23f', '#8e5cf0', '#19b36b', '#ff8a3d', '#12b5cb'];
const STICKERS = ['🌴', '⭐', '☀️', '🍍', '❤️', '⚓'];

/** A suitcase for those who sit in their photo. */
export const Suitcase = ({w, h, i}: {w: number; h: number; i: number}) => (
  <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{display: 'block', overflow: 'visible'}}>
    <rect x={w} y={h * 0.32} width={w * 0.1} height={h * 0.36} rx={w * 0.04} fill="none" stroke="#333f55" strokeWidth={w * 0.045} />
    <circle cx={w * 0.16} cy={h} r={w * 0.055} fill="#333f55" />
    <circle cx={w * 0.84} cy={h} r={w * 0.055} fill="#333f55" />
    <rect
      x={0}
      y={0}
      width={w}
      height={h}
      rx={Math.min(w, h) * 0.13}
      fill={SUITCASES[i % SUITCASES.length]}
      stroke="rgba(0,20,40,.35)"
      strokeWidth={w * 0.03}
    />
    {[0.2, 0.4, 0.6, 0.8].map((x) => (
      <path key={x} d={`M${w * x} ${h * 0.06} V${h * 0.94}`} stroke="rgba(255,255,255,.4)" strokeWidth={w * 0.035} strokeLinecap="round" />
    ))}
    <circle cx={w * 0.3} cy={h * 0.62} r={w * 0.15} fill="#fff" />
    <text x={w * 0.3} y={h * 0.62 + w * 0.062} textAnchor="middle" fontSize={w * 0.18} fontFamily={EMOJI}>
      {STICKERS[i % STICKERS.length]}
    </text>
  </svg>
);

/** Height of the suitcase under a person who sits, and how much it lifts them: whoever sits almost on the ground still gets a real suitcase. */
export const seatOf = (p: Person, h: number): [number, number] => {
  const natural = p.seat ? (1 - p.seat[1]) * h : 0;
  const height = p.seat ? Math.max(natural, 0.17 * h) : 0;
  return [height, height - natural];
};

/** Spreads n things evenly between a and b, but never further apart than `gap`. */
const spread = (n: number, j: number, a: number, b: number, gap = Infinity) => (a + b) / 2 + (n < 2 ? 0 : (j - (n - 1) / 2) * Math.min(gap, (b - a) / (n - 1)));
const heightOf = (p: Person, i: number) => p.tall ?? 0.94 + 0.12 * random(`v${i}`);
/** Who sits and who stands. Those who sit are ordered so that they do not cover each other. */
const rows = (crew: Person[]) => {
  const all = crew.map((_, i) => i);
  return {seated: all.filter((i) => crew[i].seat).sort((a, b) => crew[b].seat![0] - crew[a].seat![0]), standing: all.filter((i) => !crew[i].seat)};
};

type Spot = {x: number; y: number; w: number; h: number; seated: boolean}; // middle and bottom of a person
/** Places in the vehicle, in its field of 1000 x 640. Those who sit are on the edge with their legs outside, the others stand behind them. */
const onBoard = (crew: Person[], right: boolean, height: number, {from, to, feet, seat}: {from: number; to: number; feet: number; seat: number}): Spot[] => {
  const {seated, standing} = rows(crew);
  const shift = right ? 0 : 1000 - from - to;
  const at = (part: number) => from + (to - from) * part + shift;
  const few = seated.length < 3;
  return crew.map((p, i) => {
    const h = height * heightOf(p, i);
    const w = (h * p.width) / p.height;
    if (p.seat)
      return {
        x: spread(seated.length, seated.indexOf(i), at(few ? 0.35 : 0.18), at(few ? 0.71 : 0.92)) + (0.5 - p.seat[0]) * w,
        y: seat + (1 - p.seat[1]) * h,
        w,
        h,
        seated: true,
      };
    const j = standing.indexOf(i);
    if (seated.length) return {x: spread(standing.length, j, at(0.28), at(0.86), 150), y: feet + 8, w, h, seated: false};
    const x = spread(standing.length, j, at(0.07), at(0.95), 150);
    return {x: right ? x : 2 * at(0.5) - x, y: feet + (j % 2 ? 26 : 6), w, h, seated: false};
  });
};

/** The way on the map, drawn like a road, rails, a flight or a sea route. */
const Way = ({projection, path, to, by, color, u}: {projection: GeoProjection; path: Path; to: number; by?: string; color: string; u: number}) => {
  const d = drawPath(projection, path, 0, Math.max(0.0001, to));
  const line = (stroke: string, width: number, dash?: string, more: React.SVGProps<SVGPathElement> = {}) => (
    <path
      d={d}
      fill="none"
      stroke={stroke}
      strokeWidth={width * u}
      strokeLinecap="round"
      strokeDasharray={dash
        ?.split(' ')
        .map((x) => Number(x) * u)
        .join(' ')}
      {...more}
    />
  );
  const shadow = line('rgba(0,40,70,.28)', 17, undefined, {transform: `translate(0 ${6 * u})`});
  switch (vehicleOf(by).way) {
    case 'air':
      return (
        <>
          {line('rgba(0,40,70,.35)', 9, '2 24', {transform: `translate(0 ${5 * u})`})}
          {line('#fff', 11, '2 24')}
        </>
      );
    case 'road':
      return (
        <>
          {shadow}
          {line('#46546a', 20)}
          {line('#fff', 4, '16 18')}
        </>
      );
    case 'rail':
      return (
        <>
          {line('#8a6a4a', 24, '5 13', {strokeLinecap: 'butt'})}
          {line('#5d6b80', 11)}
          {line('#dfe6ee', 4)}
        </>
      );
    default:
      return (
        <>
          {shadow}
          {line('#fff', 15)}
          {line(color, 8, '24 20')}
        </>
      );
  }
};

const Fireworks = ({f, W, H, u}: {f: number; W: number; H: number; u: number}) => (
  <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
    {Array.from({length: 22}, (_, i) => {
      const q = (f - (i < 3 ? i * 2 : i * 7 - 8)) / 30;
      if (q < 0 || q > 1) return null;
      const [x, y] = [W * (0.14 + 0.72 * random(`x${i}`)), H * (0.1 + 0.26 * random(`y${i}`))];
      const size = 330 * u * Easing.out(Easing.cubic)(q) * (0.7 + 0.6 * random(`r${i}`));
      const color = ['#ffd23f', '#ff4f5e', '#7df9ff', '#fff', '#ff9df5'][i % 5];
      const rays = (n: number, r: number, width: number) =>
        Array.from({length: n}, (_ray, j) => {
          const a = (j / n + i * 0.07) * Math.PI * 2;
          return (
            <line
              key={`${n}-${j}`}
              x1={x + Math.cos(a) * r * 0.62}
              y1={y + Math.sin(a) * r * 0.62 + q * q * 60 * u}
              x2={x + Math.cos(a) * r}
              y2={y + Math.sin(a) * r + q * q * 80 * u}
              stroke={color}
              strokeWidth={width * u * (1 - q * 0.6)}
              strokeLinecap="round"
            />
          );
        });
      return (
        <g key={i} opacity={1 - q ** 2}>
          <circle cx={x} cy={y} r={size * 1.25} fill={color} opacity={0.2 * (1 - q)} />
          {rays(24, size, 14)}
          {rays(16, size * 0.55, 9)}
        </g>
      );
    })}
  </svg>
);
const SantaHat = ({w, x = 0.5}: {w: number; x?: number}) => (
  <svg
    viewBox="0 0 120 90"
    style={{position: 'absolute', left: `${x * 100}%`, top: 0, width: w, transform: 'translate(-50%,-64%) rotate(-8deg)', overflow: 'visible'}}
  >
    <path d="M14 70 C24 26 62 2 96 24 C112 34 116 52 112 66 C100 48 92 50 104 70 Z" fill="#e4002b" stroke="#fff" strokeWidth={5} />
    <rect x={6} y={64} width={106} height={22} rx={11} fill="#fff" />
    <circle cx={112} cy={68} r={13} fill="#fff" />
  </svg>
);
/** Clouds fly past a plane; one half of them is behind it, the other in front. */
const Clouds = ({f, right, W, H, unit, front, opacity}: {f: number; right: boolean; W: number; H: number; unit: number; front: boolean; opacity: number}) => (
  <>
    {[0, 1, 2, 3, 4].map((i) => {
      const name = `${front}${i}`;
      const size = (front ? 330 : 230) * unit * (0.75 + 0.6 * random(`s${name}`));
      const way = W + size * 2;
      const x = ((random(`x${name}`) * way + f * (front ? 15 : 7) * unit * (0.8 + 0.4 * random(`v${name}`))) % way) - size;
      return (
        <svg
          key={i}
          viewBox="0 0 200 110"
          width={size}
          style={{
            position: 'absolute',
            left: right ? W - x - size : x,
            top: H * ((front ? 0.62 : 0.3) + (i / 5) * (front ? 0.3 : 0.4)),
            opacity: opacity * (front ? 0.8 : 0.6),
            overflow: 'visible',
          }}
        >
          <path d="M30 100 C2 100 0 62 30 60 C28 28 72 18 88 44 C104 14 154 22 152 58 C184 54 196 100 164 100 Z" fill="#fff" />
        </svg>
      );
    })}
  </>
);

export const Travel = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const timeline = useTimeline();
  const {colors} = timeline;
  const u = useUnit();
  const v = Math.min(W, H * 0.62) / 1080; // unit of the drawn world, smaller than u in a wide film
  const low = useLow();
  const canvas = useRef<HTMLCanvasElement>(null);
  const stops = s.stops as Stop[];
  const crew = s.crew as Person[];
  const extras = (s.extras ?? []) as string[];
  const {leg, departure, arrival, jumps, reach} = s as unknown as {leg: number; departure: number; arrival: number; jumps: number[]; reach: number[]};
  const [A, B] = [stops[leg], stops[leg + 1]];
  const by = (s.by ?? B.by) as string | undefined;
  const vehicle = vehicleOf(by);
  const {Back, Front} = vehicle;
  const night = extras.includes('night') || extras.includes('fireworks');
  const paths = useMemo(() => stops.slice(1).map((b, i) => pathBetween(stops[i], b)), [stops]);

  // the camera is close at both stops and in the middle so far away that both can be seen
  const t = interpolate(f, [departure, arrival], [0, 1], {...clamped, easing: Easing.inOut(Easing.poly(2.4))});
  const here = paths[leg](t);
  const far = (Math.min(W * 0.62, H * 0.4) * 6371) / Math.max(4, distance(A.gps, B.gps));
  const near = Math.max(52000, far * 2.2) * v;
  const away = Math.sin(Math.PI * t) ** 0.75;
  const close = 1 - away;
  const mix = (a: number, b: number) => a + (b - a) * close;
  const stopY = 0.72 + 0.07 * low; // of the stop where everyone waits
  const ground = H * mix(0.57 + 0.05 * low, stopY);
  const projection = projectionAt(here, Math.exp(Math.log(near) + (Math.log(far) - Math.log(near)) * away), [W / 2, ground]);
  useLayoutEffect(() => drawMap(canvas.current!.getContext('2d')!, projection, W, H, u, {sea: s.sea, sea2: s.sea2, land: s.land, night}));

  // the vehicle: it sinks a little under everyone who lands in it
  const right = projection([B.gps[1], B.gps[0]])![0] >= projection([A.gps[1], A.gps[0]])![0];
  const side = right ? 1 : -1;
  const width = mix(0.56, 0.86) * 1080 * v;
  const m = width / 1000;
  const moving = Math.min(1, Math.max(0, Math.min((f - departure) / 8, (arrival - f) / 8 + 0.4)));
  const flies = vehicle.way === 'air';
  const swims = vehicle.way === 'sea';
  const dip = jumps.reduce((sum, z) => (f >= z + JUMP ? sum + Math.exp(-(f - z - JUMP) / 5) * Math.cos((f - z - JUMP) * 0.7) * 17 * v : sum), 0);
  const bob = swims || flies ? Math.sin(f * 0.21) * 5 * v : moving * Math.sin(f * 1.9) * 2 * v;
  const altitude = flies ? Math.sin(Math.PI * t) ** 0.6 * 190 * v : 0;
  const tilt = flies ? -side * Math.sin(2 * Math.PI * t) * 9 + Math.sin(f * 0.13) * moving : swims ? Math.sin(f * 0.16) * 1.1 - side * moving * 1.6 : 0;
  const top = ground - mix(34, 262) * v + bob + dip - altitude - vehicle.base * m;
  const left = W / 2 - width / 2;
  const blink = {f, moving, low: flies ? Math.min(1, close * 1.4) : 1, mirrored: !right, colors, sign: s.sign as string | undefined};
  /** From the field of the vehicle to the screen, with its tilt (it turns around the point 500, 576). */
  const toScreen = (x: number, y: number) => {
    const a = (tilt * Math.PI) / 180;
    return [left + (500 + (x - 500) * Math.cos(a) - (y - 576) * Math.sin(a)) * m, top + (576 + (x - 500) * Math.sin(a) + (y - 576) * Math.cos(a)) * m];
  };

  const crewHeight = (s.crewHeight as number) ?? 304;
  const board = useMemo(() => onBoard(crew, right, crewHeight, vehicle.deck), [crew, right, crewHeight, vehicle]);
  /** Places at the stop: those who sit are in front on a suitcase, the others stand behind; if nobody sits, everyone stands in two rows. */
  const waiting = useMemo(() => {
    const {seated, standing} = rows(crew);
    const n = crew.length;
    const y0 = H * stopY;
    return crew.map((p, i) => {
      const h = crewHeight * (seated.length ? 0.96 : 1.026) * v * heightOf(p, i);
      const w = (h * p.width) / p.height;
      if (p.seat) {
        const j = seated.indexOf(i);
        const few = seated.length < 3;
        const seatX = W / 2 + spread(seated.length, j, few ? -90 : -188, few ? 130 : 232) * v;
        const ground = y0 + (54 + (j % 2) * 14) * v;
        const [seatHeight, lift] = seatOf(p, h);
        return {x: seatX + (0.5 - p.seat[0]) * w, y: ground - lift, w, h, seatX, seatHeight, ground};
      }
      const j = standing.indexOf(i);
      if (seated.length)
        return {x: W / 2 + spread(standing.length, j, -168, 178, 120) * v, y: y0 - (22 + (j % 2) * 10) * v, w, h, seatX: 0, seatHeight: 0, ground: 0};
      return {
        x: W / 2 + side * (spread(n, i, -320, 320, 170) + (random(`zx${i}`) - 0.5) * 30) * v,
        y: y0 + ((i % 2) * 52 + random(`zy${i}`) * 16) * v,
        w,
        h,
        seatX: 0,
        seatHeight: 0,
        ground: 0,
      };
    });
  }, [crew, crewHeight, side, W, H, v, stopY]);

  const beat = tap(f, s.hits, 1);
  const person = (i: number, wanted: 'waiting' | 'jumping' | 'board') => {
    const p = crew[i];
    const q = (f - jumps[i]) / JUMP;
    const now = q < 0 ? 'waiting' : q < 1 ? 'jumping' : 'board';
    if (now !== wanted) return null;
    const [from, to] = [waiting[i], board[i]];
    const dance = Math.sin(f * 0.36 + i * 1.7);
    let [x, y, h, rotate, sx, sy] = [to.x * m, (to.y - beat * 16) * m, to.h * m, dance * 5, 1, 1 + beat * 0.05]; // inside the vehicle
    if (now === 'waiting') {
      const crouch = between(f, jumps[i] - 5, jumps[i], 0, 1);
      [x, y, h, rotate, sx, sy] = [from.x, from.y, from.h, dance * 3, 1 + 0.14 * crouch, 1 - 0.2 * crouch + beat * 0.05];
    } else if (now === 'jumping') {
      const [x1, y1] = toScreen(to.x, to.y);
      const up = Math.sin(Math.PI * q);
      const flip = i % 3 === 1 ? 360 * q : (i % 3 === 2 ? -24 : 22) * up;
      [x, y, h, rotate, sx, sy] = [
        from.x + (x1 - from.x) * q,
        from.y + (y1 - from.y) * q - up * 330 * v * (reach?.[i] ?? 1),
        from.h + (to.h * m - from.h) * q,
        flip,
        1 - 0.1 * up,
        1 + 0.16 * up,
      ];
    } else if (f < jumps[i] + JUMP + 6) {
      const landed = 1 - (f - jumps[i] - JUMP) / 6;
      [sx, sy] = [1 + 0.18 * landed, 1 - 0.24 * landed];
    }
    const w = (h * p.width) / p.height;
    const origin = now === 'jumping' ? '50% 50%' : p.seat ? `${p.seat[0] * 100}% ${p.seat[1] * 100}%` : '50% 100%';
    return (
      <div
        key={i}
        style={{
          position: 'absolute',
          left: x - w / 2,
          top: y - h,
          width: w,
          height: h,
          transform: `rotate(${rotate}deg) scale(${sx}, ${sy})`,
          transformOrigin: origin,
          filter: `drop-shadow(0 ${7 * v}px ${8 * v}px rgba(0,20,40,.35))`,
        }}
      >
        <Img src={staticFile(p.src)} style={{width: '100%', height: '100%'}} />
        {extras.includes('caps') ? p.head ? <SantaHat w={w * p.head[1] * 1.42} x={p.head[0]} /> : <SantaHat w={Math.min(w * 0.5, h * 0.27)} /> : null}
      </div>
    );
  };
  /** The suitcase under a person who sits: it flies after them and disappears in the vehicle. */
  const suitcase = (i: number) => {
    const from = waiting[i];
    const q = Math.max(0, Math.min(1, (f - jumps[i] - 2) / (JUMP + 3)));
    if (!crew[i].seat || q >= 1) return null;
    const w = 108 * v;
    const h = from.seatHeight;
    const [x1, y1] = toScreen(board[i].x, vehicle.deck.feet + 40);
    const x = from.seatX + (x1 - from.seatX) * q;
    const y0 = from.ground - h / 2;
    const y = y0 + (y1 - y0) * q - Math.sin(Math.PI * q) * 210 * v;
    return (
      <div
        key={`case${i}`}
        style={{
          position: 'absolute',
          left: x - w / 2,
          top: y - h / 2,
          width: w,
          height: h,
          transform: `rotate(${q * 300 * (i % 2 ? 1 : -1)}deg) scale(${1 - 0.65 * q})`,
          opacity: q > 0.85 ? (1 - q) / 0.15 : 1,
          filter: `drop-shadow(0 ${6 * v}px ${7 * v}px rgba(0,20,40,.3))`,
        }}
      >
        {s.luggage ? (
          <div style={{fontFamily: EMOJI, fontSize: h * 0.98, lineHeight: `${h}px`, width: w, textAlign: 'center'}}>{s.luggage}</div>
        ) : (
          <Suitcase w={w} h={h} i={i} />
        )}
      </div>
    );
  };
  const order = crew.map((_, i) => i).sort((a, b) => (a % 2) - (b % 2) || a - b);
  const [behind, before] = [order.filter((i) => !crew[i].seat), order.filter((i) => crew[i].seat)];

  // the text on top: a heading, then the names of those who jump, then the next stop
  const jumper = jumps.reduce((last, z, i) => (f >= z - 2 ? i : last), -1);
  const lastJump = jumps.at(-1) ?? 0;
  const pause = Math.max(14, (jumps[1] ?? 0) - (jumps[0] ?? 0));
  const phase = f >= departure - 2 ? 'next' : s.names && jumper >= 0 && f < Math.min(departure - 2, lastJump + pause) && crew[jumper].name ? 'name' : 'heading';
  const [small, big, since] = {
    next: [s.next ?? word(timeline, 'nextStop'), `${B.name ?? ''} ${B.flag ?? ''}`.trim(), departure - 2],
    name: [s.namesAbove ?? s.above, crew[jumper]?.name, (jumps[jumper] ?? 0) - 2],
    heading: [s.above, s.heading, s.names && f > lastJump ? lastJump + pause : Math.max(0, s.lead - 2)],
  }[phase] as [string | undefined, string | undefined, number];
  const pop = spring({frame: f - since, fps, config: {stiffness: 230, damping: 14, mass: 0.6}});
  const headingY = s.headingY ?? 9.4 - 5.4 * low;
  const [hornX, hornY, hornTurn] = vehicle.hornAt;
  const horn = f >= departure - 9 && f < departure + 14 ? spring({frame: f - departure + 9, fps, config: {stiffness: 260, damping: 10, mass: 0.6}}) : 0;
  const hornText = (s.horn as string) ?? hornOf(timeline, by);
  // the whole word stays in the picture, with room for the bounce
  const hornHalf = measure(hornText, PLAYFUL, 400) * 104 * v * 0.58 + 24 * u;
  const hornMiddle = Math.max(hornHalf, Math.min(W - hornHalf, left + (right ? hornX : 1000 - hornX) * m));

  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#0a5a94'}}>
      <canvas ref={canvas} width={W} height={H} style={{position: 'absolute', inset: 0}} />
      {night
        ? Array.from({length: 46}, (_, i) => (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: `${random(`hx${i}`) * 100}%`,
                top: `${random(`hy${i}`) * 34}%`,
                width: 6 * u,
                height: 6 * u,
                borderRadius: 9,
                background: '#fff',
                opacity: 0.35 + 0.5 * Math.abs(Math.sin(f * 0.1 + i)),
              }}
            />
          ))
        : null}
      <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
        {paths.slice(0, leg + 1).map((path, j) => (
          <Way key={j} projection={projection} path={path} to={j < leg ? 1 : t} by={j === leg ? by : stops[j + 1].by} color={colors.main} u={u} />
        ))}
        {t < 1 ? (
          <path
            d={drawPath(projection, paths[leg], t, 1)}
            fill="none"
            stroke="#fff"
            opacity={0.6 * between(f, departure - 4, departure + 6, 0, 1)}
            strokeWidth={8 * u}
            strokeLinecap="round"
            strokeDasharray={`${2 * u} ${24 * u}`}
          />
        ) : null}
      </svg>
      {stops.slice(0, leg + 2).map((stop, j) => {
        const main = j >= leg;
        const [x, y] = projection([stop.gps[1], stop.gps[0]])!;
        const size = Math.min(mix(Math.min(330 * v, 0.42 * Math.min(W * 0.62, H * 0.4)), 940 * v), main ? Infinity : 200 * v);
        const h = (size * 470) / 900;
        if (x < -size || x > W + size || y < -size || y > H + size || (!main && close > 0.75)) return null;
        const opacity =
          j === leg + 1 ? between(f, departure - 1, departure + 9, 0, 1) : main ? 1 - between(t, 0.8, 0.97, 0, 1) : 1 - Math.max(0, (close - 0.45) / 0.3);
        return (
          <div key={j} style={{position: 'absolute', left: x - size / 2, top: y - h * 0.62, width: size, height: h, opacity}}>
            <Place f={f} name={stop.name ?? ''} kind={stop.scenery ?? sceneryOf(stops, j)} seed={j * 3 + 1} sign={main ? 1 : 1.25} night={night} />
          </div>
        );
      })}
      {big ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: `${headingY}%`,
            textAlign: 'center',
            transform: `scale(${0.6 + 0.4 * pop}) translateY(${(1 - pop) * -80 * u}px)`,
            opacity: Math.min(1, pop * 1.6),
          }}
        >
          {small ? (
            <div
              style={{
                display: 'inline-block',
                background: colors.main,
                color: '#fff',
                fontFamily: `"${TEXT}", ${EMOJI}`,
                fontWeight: 800,
                fontSize: 48 * u,
                letterSpacing: '-0.01em',
                padding: `${7 * u}px ${28 * u}px ${11 * u}px`,
                borderRadius: 99,
                marginBottom: 14 * u,
                boxShadow: `0 ${8 * u}px ${24 * u}px rgba(0,0,0,.25)`,
              }}
            >
              {small}
            </div>
          ) : null}
          <div
            style={{
              fontFamily: `"${HEADLINE}", ${EMOJI}`,
              fontWeight: 900,
              fontSize: fitText([big.toUpperCase()], HEADLINE, W * 0.84, (phase === 'name' ? 168 - 30 * low : 122) * u, 900, -0.04),
              letterSpacing: '-0.04em',
              color: '#fff',
              lineHeight: 1.05,
              textTransform: 'uppercase',
              textShadow: `0 ${6 * u}px 0 rgba(0,40,80,.35), 0 ${12 * u}px ${40 * u}px rgba(0,30,60,.5)`,
            }}
          >
            {big}
          </div>
        </div>
      ) : null}
      {flies ? (
        <>
          <Clouds f={f} right={right} W={W} H={H} unit={v} front={false} opacity={away} />
          <div
            style={{
              position: 'absolute',
              left: W / 2 - width * 0.3,
              top: ground - width * 0.03,
              width: width * 0.6,
              height: width * 0.09,
              borderRadius: '50%',
              background: 'rgba(0,30,60,.3)',
              filter: `blur(${10 * v}px)`,
              opacity: away,
            }}
          />
        </>
      ) : null}
      <div style={{position: 'absolute', left, top, width, height: width * 0.64, transform: `rotate(${tilt}deg)`, transformOrigin: '50% 90%'}}>
        <div style={{position: 'absolute', inset: 0, transform: right ? undefined : 'scaleX(-1)'}}>
          <Back {...blink} />
        </div>
        {behind.map((i) => person(i, 'board'))}
        <div style={{position: 'absolute', inset: 0, transform: right ? undefined : 'scaleX(-1)'}}>
          <Front {...blink} />
        </div>
        {horn ? (
          <div
            style={{
              position: 'absolute',
              left: hornMiddle - left,
              top: `${hornY / 6.4}%`,
              fontFamily: `"${PLAYFUL}"`,
              fontSize: 104 * v,
              color: '#fff',
              WebkitTextStroke: `${16 * v}px ${colors.dark}`,
              paintOrder: 'stroke fill',
              transform: `translate(-50%,-50%) rotate(${hornTurn * side}deg) scale(${horn})`,
              whiteSpace: 'nowrap',
            }}
          >
            {hornText}
          </div>
        ) : null}
        {before.map((i) => person(i, 'board'))}
      </div>
      {flies ? <Clouds f={f} right={right} W={W} H={H} unit={v} front opacity={away} /> : null}
      {s.jumpers
        ? [0, 1, 2, 3].map((i) => {
            // dolphins or anything else that jumps along
            const size = between(f, departure + 2, departure + 10, 0, 1) * between(f, arrival - 6, arrival + 2, 1, 0);
            if (f < departure || size <= 0) return null;
            const q = ((f - departure) / 26 + i * 0.27) % 1;
            const x = W / 2 + side * (0.62 - q * 1.05 + (i % 2) * 0.12) * width;
            const y = ground - mix(34, 262) * v + (0.1 + (i % 2) * 0.13 - Math.sin(Math.PI * q) * 0.3) * width;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: x,
                  top: y,
                  fontFamily: EMOJI,
                  fontSize: 0.2 * width,
                  transform: `translate(-50%,-50%) scale(${-side * size}, ${size}) rotate(${(0.5 - q) * 90}deg)`,
                  opacity: Math.min(1, Math.sin(Math.PI * q) * 4),
                }}
              >
                {s.jumpers}
              </div>
            );
          })
        : null}
      {behind.map((i) => person(i, 'waiting'))}
      {before.map((i) => (
        <React.Fragment key={i}>
          {suitcase(i)}
          {person(i, 'waiting')}
        </React.Fragment>
      ))}
      {crew.map((_, i) => person(i, 'jumping'))}
      {extras.includes('fireworks') ? <Fireworks f={f - Math.max(0, departure - 8)} W={W} H={H} u={u} /> : null}
      {s.day ? (
        <div
          style={{
            position: 'absolute',
            left: low > 0.5 ? '10%' : '50%',
            top: `${low > 0.5 ? 8 : headingY - 3.4}%`,
            transform: 'translate(-50%,-50%) rotate(-2deg)',
            fontFamily: `"${HAND}"`,
            fontSize: 76 * u,
            color: colors.second,
            WebkitTextStroke: `${10 * u}px ${colors.dark}`,
            paintOrder: 'stroke fill',
          }}
        >
          {s.day}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/** Without "scenery" a stop of a ship is an island and every other one a city. */
const sceneryOf = (stops: Stop[], j: number) => (vehicleOf(stops[j].by ?? stops[j + 1]?.by).way === 'sea' ? 'island' : 'city');

/** The whole trip at once: the vehicle goes through all stops, they pop up one after the other and the kilometres count. */
export const Route = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const timeline = useTimeline();
  const {colors} = timeline;
  const u = useUnit();
  const v = Math.min(W, H * 0.62) / 1080;
  const canvas = useRef<HTMLCanvasElement>(null);
  const stops = s.stops as Stop[];
  const arrivals = s.arrivals as number[];
  const crew = s.crew as Person[];
  const last = stops.length - 1;
  const paths = useMemo(() => stops.slice(1).map((b, i) => pathBetween(stops[i], b)), [stops]);
  const lengths = useMemo(() => paths.map(pathLength), [paths]);

  // all points as one flat drawing around the first stop: the camera follows the vehicle and at the end shows everything
  const flat = useMemo(() => projectionAt([stops[0].gps[1], 0], 1, [0, 0]), [stops]);
  const whole = useMemo(() => {
    const points = paths.flatMap((path) => Array.from({length: 9}, (_, i) => flat(path(i / 8))!));
    const [x, y] = [0, 1].map((a) => [Math.min(...points.map((p) => p[a])), Math.max(...points.map((p) => p[a]))]);
    return {middle: [(x[0] + x[1]) / 2, (y[0] + y[1]) / 2], scale: Math.min((W * 0.6) / Math.max(1e-4, x[1] - x[0]), (H * 0.4) / Math.max(1e-4, y[1] - y[0]))};
  }, [paths, flat, W, H]);
  const legAt = (frame: number) => {
    let i = 0;
    while (i < last - 1 && frame >= arrivals[i + 1]) i++;
    return {i, t: interpolate(frame, [arrivals[i], arrivals[i + 1]], [0, 1], {...clamped, easing: Easing.inOut(Easing.sin)})};
  };
  const positions = Array.from({length: 13}, (_, i) => legAt(f + (i - 6) * 3)).map(({i, t}) => flat(paths[i](t))!);
  const out = interpolate(f, [arrivals[last] - 2, arrivals[last] + 20], [0, 1], {...clamped, easing: Easing.inOut(Easing.cubic)});
  const middle = [0, 1].map((a) => (positions.reduce((sum, p) => sum + p[a], 0) / positions.length) * (1 - out) + whole.middle[a] * out) as [number, number];
  const scale = whole.scale * Math.exp(Math.log(s.closeUp ?? 2.1) * (1 - out)) * interpolate(f, [0, s.n], [0.97, 1.03]);
  const projection = projectionAt(flat.invert!(middle)!, scale, [W / 2, H * (0.56 + 0.015 * out)]);
  useLayoutEffect(() => drawMap(canvas.current!.getContext('2d')!, projection, W, H, u, {sea: s.sea, sea2: s.sea2, land: s.land}));

  const {i: leg, t} = legAt(f);
  const by = stops[leg + 1].by;
  const vehicle = vehicleOf(by);
  const {Back, Front} = vehicle;
  const [x, y] = projection(paths[leg](t))!;
  const right = projection(paths[leg](Math.min(1, t + 0.02)))![0] >= projection(paths[leg](Math.max(0, t - 0.02)))![0];
  const total = lengths.reduce((a, b) => a + b, 0);
  const done = (lengths.slice(0, leg).reduce((a, b) => a + b, 0) + lengths[leg] * t) / total;
  const kilometres = Number(s.km ?? total);
  const step = kilometres > 2000 ? 100 : kilometres > 200 ? 10 : 1;
  const size = (s.vehicleSize ?? 470) * v * (1 - 0.3 * out);
  const spots = onBoard(crew, right, ((s.crewHeight as number) ?? 304) * 1.12, vehicle.deck);
  const people = (seated: boolean) =>
    spots.map((p, i) =>
      p.seated === seated ? (
        <Img
          key={i}
          src={staticFile(crew[i].src)}
          style={{
            position: 'absolute',
            width: (p.w / 1000) * size,
            height: (p.h / 1000) * size,
            left: ((p.x - p.w / 2) / 1000) * size,
            top: ((p.y - p.h) / 1000) * size,
            transformOrigin: crew[i].seat ? `${crew[i].seat![0] * 100}% ${crew[i].seat![1] * 100}%` : '50% 100%',
            transform: `rotate(${Math.sin(f * 0.36 + i * 1.7) * 5}deg)`,
          }}
        />
      ) : null,
    );
  const look = {f, moving: f < arrivals[last] ? 1 : 0, low: vehicle.way === 'air' ? 0 : 1, mirrored: !right, colors, sign: s.sign as string | undefined};
  const heading = String(s.heading ?? word(timeline, 'route')).split('\n');
  const seen = new Set<string>();
  const placeSize = (s.placeSize ?? 300) * v;

  // at the end the whole way is visible and every stop gets its name back: next to its dot, or where there is room, then with a line to it
  const labels = useMemo(() => {
    const final = projectionAt(flat.invert!(whole.middle as [number, number])!, whole.scale * 1.02, [W / 2, H * 0.575]);
    const point = (stop: Stop) => final([stop.gps[1], stop.gps[0]])!;
    const [ex, ey] = point(stops[last]);
    const end = 0.7 * (s.vehicleSize ?? 470) * v;
    type Box = [number, number, number, number];
    const taken: Box[] = [
      [ex - end * 0.45, ey - end * 0.85, ex + end * 0.45, ey + placeSize * 0.3],
      [0, 0, W, H * 0.17],
      ...(s.numbers?.length ? [[W * 0.2, H * (0.92 - 0.052 * s.numbers.length), W * 0.8, H] as Box] : []),
    ];
    const names = [...new Map(stops.filter((x) => x.name && x.name !== stops[last].name).map((x) => [x.name!, x])).values()];
    for (const [x, y] of names.map(point)) taken.push([x - 16 * u, y - 16 * u, x + 16 * u, y + 16 * u]);
    const size = (names.length > 14 ? 28 : names.length > 8 ? 34 : 40) * u;
    const inside = (x: number, y: number) => taken.some(([a, b, c, d]) => x > a && x < c && y > b && y < d);
    return names.map((stop) => {
      const [px, py] = point(stop);
      const [w, h] = [measure(stop.name!, TEXT, 800) * size + 34 * u, size + 18 * u];
      let best = {cost: Infinity, dx: 0, dy: 0, far: false};
      for (let step = 0; step < 16; step++)
        for (let i = 0; i < 16; i++) {
          // below, above, to the sides and only then the directions in between
          const turn = [0, 8, 4, 12, 2, 14, 6, 10, 1, 15, 7, 9, 3, 13, 5, 11][i] * (Math.PI / 8);
          const [a, b] = [Math.sin(turn), Math.cos(turn)];
          const away = Math.min((w / 2 + 26 * u) / Math.max(1e-6, Math.abs(a)), (h / 2 + 24 * u) / Math.max(1e-6, Math.abs(b))) + step * 26 * u;
          const [dx, dy] = [a * away, b * away];
          const box: Box = [px + dx - w / 2, py + dy - h / 2, px + dx + w / 2, py + dy + h / 2];
          if (box[0] < 12 * u || box[2] > W - 12 * u || box[1] < 12 * u || box[3] > H - 12 * u) continue;
          const covered = taken.reduce(
            (sum, t) => sum + Math.max(0, Math.min(box[2], t[2]) - Math.max(box[0], t[0])) * Math.max(0, Math.min(box[3], t[3]) - Math.max(box[1], t[1])),
            0,
          );
          // the line starts outside the own dot and must not run under other names
          const crossed = step ? [0.3, 0.45, 0.6, 0.75, 0.9].filter((k) => inside(px + dx * k, py + dy * k)).length : 0;
          const cost = covered * 100 + crossed * 400 * u + step * 26 * u + i * 2 * u;
          if (cost < best.cost) best = {cost, dx, dy, far: step > 1};
        }
      const {dx, dy} = best;
      // a line also helps where the dot of another stop is about as close as the own one
      const gap = ([x, y]: number[]) => Math.hypot(Math.max(0, Math.abs(px + dx - x) - w / 2), Math.max(0, Math.abs(py + dy - y) - h / 2));
      const far = best.far || stops.some((x) => x.name !== stop.name && gap(point(x)) < 1.4 * gap([px, py]));
      taken.push([px + dx - w / 2 - 4 * u, py + dy - h / 2 - 4 * u, px + dx + w / 2 + 4 * u, py + dy + h / 2 + 4 * u]);
      return {stop, dx, dy, far, size};
    });
  }, [flat, whole, stops, last, s, placeSize, W, H, u, v]);
  const appear = (i: number) => spring({frame: f - arrivals[last] - 12 - i * 2, fps, config: {stiffness: 230, damping: 14, mass: 0.6}});
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#0a5a94'}}>
      <canvas ref={canvas} width={W} height={H} style={{position: 'absolute', inset: 0}} />
      <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
        {paths.slice(0, leg + 1).map((path, j) => (
          <Way key={j} projection={projection} path={path} to={j < leg ? 1 : t} by={stops[j + 1].by} color={colors.main} u={u} />
        ))}
        {labels.map(({stop, dx, dy, far}, i) => {
          const [px, py] = projection([stop.gps[1], stop.gps[0]])!;
          const k = far ? Math.min(1, appear(i)) : 0;
          return k > 0.01 ? <path key={`line${i}`} d={`M${px} ${py}l${dx * k} ${dy * k}`} stroke="#fff" strokeWidth={5 * u} strokeLinecap="round" /> : null;
        })}
      </svg>
      {stops.map((stop, j) => {
        const name = stop.name ?? String(stop.gps);
        if (seen.has(name)) return null;
        seen.add(name);
        const pop = spring({frame: f - (j ? arrivals[j] - 3 : Math.max(0, s.lead - 3)), fps, config: {stiffness: 230, damping: 12, mass: 0.6}});
        if (pop <= 0.01) return null;
        const [px, py] = projection([stop.gps[1], stop.gps[0]])!;
        const [dx, dy] = (s.shifts?.[name] ?? [0, 0]) as [number, number];
        // after the next stop only a dot stays, so that the map does not get crowded
        const small = j >= last ? 0 : interpolate(f, [arrivals[j + 1] + 2, arrivals[j + 1] + 12], [0, 1], clamped);
        if (small >= 1)
          return (
            <div
              key={j}
              style={{
                position: 'absolute',
                left: px - 17 * u,
                top: py - 17 * u,
                width: 34 * u,
                height: 34 * u,
                borderRadius: 99,
                background: '#fff',
                border: `${9 * u}px solid ${colors.main}`,
                boxSizing: 'border-box',
                boxShadow: `0 ${4 * u}px ${10 * u}px rgba(0,20,50,.4)`,
              }}
            />
          );
        return (
          <div
            key={j}
            style={{
              position: 'absolute',
              left: px - placeSize / 2 + dx * u,
              top: py - placeSize * 0.3 + dy * u,
              width: placeSize,
              height: (placeSize * 470) / 900,
              transform: `scale(${pop * (1 - small)})`,
            }}
          >
            <Place f={f} name={stop.name ?? ''} kind={stop.scenery ?? sceneryOf(stops, j)} seed={j * 3 + 1} sign={1.9} />
          </div>
        );
      })}
      {labels.map(({stop, dx, dy, size}, i) => {
        const [px, py] = projection([stop.gps[1], stop.gps[0]])!;
        const k = appear(i);
        return k > 0.01 ? (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: px + dx,
              top: py + dy,
              transform: `translate(-50%,-50%) scale(${k})`,
              background: '#fff',
              color: colors.dark,
              fontFamily: `"${TEXT}"`,
              fontWeight: 800,
              fontSize: size,
              lineHeight: 1,
              padding: `${7 * u}px ${17 * u}px ${11 * u}px`,
              borderRadius: 16 * u,
              whiteSpace: 'nowrap',
              boxShadow: `0 ${5 * u}px ${14 * u}px rgba(0,20,50,.35)`,
            }}
          >
            {stop.name}
          </div>
        ) : null;
      })}
      <div
        style={{
          position: 'absolute',
          left: x - size / 2,
          top: y - (size * (vehicle.base + 35)) / 1000,
          width: size,
          height: size * 0.64,
          transform: `rotate(${Math.sin(f * 0.2) * 2}deg)`,
          filter: `drop-shadow(0 ${8 * u}px ${10 * u}px rgba(0,20,50,.4))`,
        }}
      >
        <div style={{position: 'absolute', inset: 0, transform: right ? undefined : 'scaleX(-1)'}}>
          <Back {...look} />
        </div>
        {people(false)}
        <div style={{position: 'absolute', inset: 0, transform: right ? undefined : 'scaleX(-1)'}}>
          <Front {...look} />
        </div>
        {people(true)}
      </div>
      <div style={{position: 'absolute', left: 0, right: 0, top: '6.5%', textAlign: 'center'}}>
        {heading.map((line, i) => {
          const k = spring({frame: f - Math.max(0, s.lead - 2) - i * 4, fps, config: {stiffness: 220, damping: 14, mass: 0.7}});
          return (
            <div
              key={i}
              style={{
                fontFamily: `"${HEADLINE}", ${EMOJI}`,
                fontWeight: 900,
                fontSize: fitText(
                  heading.map((l) => l.toUpperCase()),
                  HEADLINE,
                  W * 0.88,
                  150 * v,
                  900,
                  -0.04,
                ),
                letterSpacing: '-0.04em',
                lineHeight: 1.02,
                color: '#fff',
                textTransform: 'uppercase',
                textShadow: `0 ${6 * u}px 0 rgba(0,40,80,.35), 0 ${12 * u}px ${40 * u}px rgba(0,30,60,.5)`,
                transform: `translateY(${(1 - k) * -90 * u}px) rotate(${(1 - k) * (i % 2 ? 6 : -6)}deg)`,
                opacity: Math.min(1, k * 1.5),
              }}
            >
              {line}
            </div>
          );
        })}
        <div
          style={{
            display: 'inline-block',
            marginTop: 20 * u,
            background: colors.second,
            color: colors.dark,
            fontFamily: `"${TEXT}", ${EMOJI}`,
            fontWeight: 800,
            fontVariantNumeric: 'tabular-nums',
            fontSize: 64 * v,
            padding: `${8 * v}px ${34 * v}px ${13 * v}px`,
            borderRadius: 99,
            transform: 'rotate(-1.5deg)',
            boxShadow: `0 ${10 * u}px ${26 * u}px rgba(0,20,50,.35)`,
          }}
        >
          {emojiOf(by)} {formatNumber(timeline, Math.round((done * kilometres) / step) * step)} km
        </div>
      </div>
      {s.numbers?.length ? (
        <div style={{position: 'absolute', left: 0, right: 0, bottom: '7%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 * u}}>
          {(s.numbers as string[]).map((text, i) => {
            const k = spring({frame: f - arrivals[last] - i * 5, fps, config: {stiffness: 230, damping: 13, mass: 0.6}});
            return (
              <div
                key={i}
                style={{
                  background: '#fff',
                  color: colors.dark,
                  fontFamily: `"${TEXT}", ${EMOJI}`,
                  fontWeight: 800,
                  fontSize: 62 * v,
                  padding: `${6 * v}px ${32 * v}px ${11 * v}px`,
                  borderRadius: 26 * u,
                  transform: `scale(${k}) rotate(${i % 2 ? 1.6 : -1.6}deg)`,
                  boxShadow: `0 ${10 * u}px ${26 * u}px rgba(0,20,50,.35)`,
                }}
              >
                {text}
              </div>
            );
          })}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
