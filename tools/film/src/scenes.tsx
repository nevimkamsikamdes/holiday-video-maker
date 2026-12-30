// Scenes made of photos and videos: a shot, split screen, polaroids, a sticker, a wall of photos, a title filled with video, stripes of text, a card and the cast.
import React from 'react';
import {AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {
  Dots,
  EMOJI,
  HAND,
  HEADLINE,
  Media,
  PLAYFUL,
  Person,
  Picture,
  Rays,
  Scene,
  between,
  clamped,
  fitText,
  measure,
  tap,
  useLow,
  useTimeline,
  useUnit,
  wobble,
} from './base';
import {Kaleidoscope} from './kaleidoscope';
import {TravelMap} from './map';
import {Call, Chat} from './phone';
import {Route, Suitcase, Travel, seatOf} from './travel';
import {Rewind} from './vhs';

/** Starts at once and slows down towards the end. */
const glide = (p: number) => 0.62 * Easing.out(Easing.cubic)(p) + 0.38 * p;
/** Beats inside a scene, without the one it starts with. */
const later = (s: Scene) => s.hits.filter((b) => b > s.lead + 2);

type Move = {zoom: [number, number]; x?: [number, number]; y?: [number, number]};
const MOVES: Record<string, Move> = {
  in: {zoom: [1.02, 1.17]},
  out: {zoom: [1.2, 1.03]},
  still: {zoom: [1, 1]},
  breathe: {zoom: [1, 1.05]},
  punch: {zoom: [1.34, 1.03]},
  left: {zoom: [1.13, 1.13], x: [-5, 5]},
  right: {zoom: [1.13, 1.13], x: [5, -5]},
  up: {zoom: [1.13, 1.13], y: [-5, 5]},
  down: {zoom: [1.13, 1.13], y: [5, -5]},
};

export const Shot = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  const u = useUnit();
  const m = s.media[0];
  const name = (s.move ?? (m.type === 'photo' ? 'in' : 'still')) as string;
  const move = MOVES[name] ?? MOVES.still;
  const p = interpolate(f, [0, Math.max(1, s.n - 1)], [0, 1], clamped);
  const e = name === 'punch' ? between(f, 0, 9, 0, 0.8) + 0.2 * p : glide(p);
  // pulse 0 = calm: nothing jumps with the beat
  const strength = s.pulse ?? 1;
  const cut = !s.transition?.n;
  const pulse = strength * (tap(f, later(s), 0.04) + (cut ? 0.075 * Math.exp(-f / 2.6) : 0));

  // a wide photo in a tall film: the camera goes over it from side to side
  if (m.type === 'photo' && m.width / m.height > (1.12 * W) / H && (name === 'left' || name === 'right')) {
    const width = H * (m.width / m.height);
    const x = -(width - W) * interpolate(Easing.inOut(Easing.quad)(p), [0, 1], name === 'right' ? [0.03, 0.97] : [0.97, 0.03]);
    return (
      <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
        <Img src={staticFile(m.src)} style={{position: 'absolute', height: H, width, left: x, top: 0, transform: `scale(${1 + pulse})`}} />
      </AbsoluteFill>
    );
  }
  if (s.frame) return <Framed s={s} m={m} p={p} pulse={pulse} />;
  if (m.mask) return <Layered s={s} m={m} e={e} pulse={pulse} />;
  const shift = `translate(${move.x ? interpolate(e, [0, 1], move.x) : 0}%, ${move.y ? interpolate(e, [0, 1], move.y) : 0}%)`;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <AbsoluteFill style={{transform: `${shift} scale(${interpolate(e, [0, 1], move.zoom) + pulse})`, transformOrigin: `${m.center[0]}% ${m.center[1]}%`}}>
        <Picture m={m} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** The whole photo in a white frame on its own blurred copy. Nothing is cropped. */
const Framed = ({s, m, p, pulse}: {s: Scene; m: Media; p: number; pulse: number}) => {
  const f = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  const {fps} = useVideoConfig();
  const u = useUnit();
  const k = spring({frame: f, fps, config: {stiffness: 150, damping: 14, mass: 0.8}});
  const ratio = m.width / m.height;
  const width = Math.min(W * 0.9, H * 0.66 * ratio);
  const angle = (s.i % 2 ? 2.4 : -2.4) + wobble(f, 0.05, 0.5, s.i);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      <Picture m={m} style={{transform: `scale(${1.25 + 0.1 * p})`, filter: `blur(${34 * u}px) brightness(.72) saturate(1.25)`}} />
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width,
          height: width / ratio,
          transform: `translate(-50%,-50%) translateY(${(1 - k) * H * 0.5}px) rotate(${angle + (1 - k) * 14}deg) scale(${0.96 + 0.05 * p + pulse})`,
          border: `${16 * u}px solid #fff`,
          borderRadius: 30 * u,
          overflow: 'hidden',
          boxShadow: `0 ${30 * u}px ${90 * u}px rgba(0,0,0,.55)`,
        }}
      >
        <Picture m={m} />
      </div>
    </AbsoluteFill>
  );
};

/** The person is a layer of their own: a large text can stand behind them, or they jump in before the picture around them. */
const Layered = ({s, m, e, pulse}: {s: Scene; m: Media; e: number; pulse: number}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const u = useUnit();
  const early = s.transition?.type === 'figure' ? s.transition.before : 0;
  const k = early ? spring({frame: f, fps, config: {stiffness: 170, damping: 13, mass: 0.75}}) : 1;
  const box = m.box ?? [0, 0, 100, 100];
  const text = s.textBehind as string | undefined;
  const lines = (text ?? '').split('\n');
  const size = text
    ? fitText(
        lines.map((x) => x.toUpperCase()),
        HEADLINE,
        W * 0.95,
        460 * u,
        900,
        -0.045,
      )
    : 0;
  const height = (size * (0.72 + 0.98 * (lines.length - 1)) * 100) / H;
  // the person covers only the lower part of the letters
  const y = s.textY ?? Math.max(11 + height / 2, Math.min(46, box[1] - height * 0.12));
  const kt = text ? spring({frame: f - early - 1, fps, config: {stiffness: 130, damping: 14, mass: 0.8}}) : 0;
  const landed = early && f >= early ? 0.16 * Math.exp(-(f - early) / 3) : 0;
  // both layers grow from the feet of the person, and the person grows more: nobody is visible twice
  const feet = `${(box[0] + box[2]) / 2}% ${box[3]}%`;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: early ? 'transparent' : '#000'}}>
      <AbsoluteFill style={{opacity: f >= early ? 1 : 0}}>
        <Picture
          m={m}
          style={{
            transform: `scale(${1.05 + 0.05 * e + pulse * 0.5 + landed})`,
            transformOrigin: feet,
            filter: `blur(${2.2 * u}px) ${text ? 'brightness(.74) saturate(1.25)' : ''}`,
          }}
        />
      </AbsoluteFill>
      {text ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: `${y}%`,
            textAlign: 'center',
            fontFamily: `"${HEADLINE}"`,
            fontWeight: 900,
            fontSize: size,
            lineHeight: 0.98,
            letterSpacing: '-0.045em',
            color: s.textColor ?? '#fff',
            textTransform: 'uppercase',
            whiteSpace: 'pre',
            transform: `translateY(calc(-50% + ${(1 - kt) * 60}%)) scale(${0.9 + 0.1 * kt + pulse})`,
            opacity: f >= early ? Math.min(1, kt * 2) : 0,
            textShadow: `0 ${10 * u}px ${50 * u}px rgba(0,0,0,.28)`,
          }}
        >
          {text}
        </div>
      ) : null}
      <AbsoluteFill
        style={{
          transform: `translateY(${(1 - k) * 70}%) rotate(${(1 - k) * -7}deg) scale(${1.05 + 0.115 * e + pulse})`,
          transformOrigin: feet,
          filter: `drop-shadow(0 ${14 * u}px ${30 * u}px rgba(0,0,0,.35))`,
        }}
      >
        <Img src={staticFile(m.mask!)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Several shots at once. Every picture comes from its own side. */
export const Split = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const u = useUnit();
  const gap = 7 * u;
  const sides = [
    [-1, 0],
    [1, 0],
    [0, 1],
    [0, -1],
  ];
  return (
    <AbsoluteFill style={{background: s.color ?? '#fff', overflow: 'hidden'}}>
      {s.media.map((m, i) => {
        const [x, y, w, h] = s.panels[i] as number[];
        const from = s.starts[i] as number;
        const k = f < from ? 0 : spring({frame: f - from, fps, config: {stiffness: 165, damping: 17, mass: 0.75}});
        const [dx, dy] = s.panels.length <= 3 && w > 90 ? sides[i % 2] : sides[(i * 3 + 1) % 4];
        const pulse = tap(
          f,
          s.hits.filter((_, j) => j > 0 && j % s.media.length === i),
          0.06 * (s.pulse ?? 1),
        );
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: (x / 100) * W + gap,
              top: (y / 100) * H + gap,
              width: (w / 100) * W - 2 * gap,
              height: (h / 100) * H - 2 * gap,
              overflow: 'hidden',
              borderRadius: 14 * u,
              transform: `translate(${dx * (1 - k) * W * 1.05}px, ${dy * (1 - k) * H * 1.05}px)`,
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                transform: `scale(${(m.type === 'photo' ? 1.03 + (0.11 * f) / s.n : 1.02) + pulse})`,
                transformOrigin: `${m.center[0]}% ${m.center[1]}%`,
              }}
            >
              <Picture m={m} />
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

// middle x and y in %, angle and width in %; the lower ones are laid first, so that no caption is covered by the next photo
const LAID: Record<number, [number, number, number, number][]> = {
  1: [[50, 48, -4, 80]],
  2: [
    [57, 69, 6, 64],
    [43, 30, -7, 64],
  ],
  3: [
    [37, 76, -6, 51],
    [63, 49.5, 7, 51],
    [37, 24, -8, 51],
  ],
  4: [
    [31, 69, 5, 49],
    [69, 74, -7, 49],
    [32, 25, -8, 49],
    [69, 31, 7, 49],
  ],
  5: [
    [30, 78, 6, 46],
    [70, 76, -6, 46],
    [50, 51, 4, 46],
    [31, 23, -9, 46],
    [69, 25, 8, 46],
  ],
};
// in a wide film they lie side by side
const LAID_WIDE: Record<number, [number, number, number, number][]> = {
  1: [[50, 50, -4, 74]],
  2: [
    [30, 50, -6, 68],
    [70, 50, 5, 68],
  ],
  3: [
    [20, 48, -7, 56],
    [50, 53, 4, 56],
    [80, 47, 7, 56],
  ],
  4: [
    [17, 32, -7, 44],
    [44, 63, 5, 44],
    [66, 33, -5, 44],
    [83, 65, 7, 44],
  ],
  5: [
    [16, 32, -8, 40],
    [34, 66, 6, 40],
    [51, 33, -4, 40],
    [68, 66, 5, 40],
    [84, 33, 8, 40],
  ],
};
export const Polaroids = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const wide = W > H * 1.2;
  const places = (wide ? LAID_WIDE : LAID)[Math.min(5, s.media.length)];
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: s.color ?? colors.third}}>
      <Dots color="rgba(255,255,255,.16)" />
      <AbsoluteFill style={{transform: `scale(${1 + (0.05 * f) / s.n})`}}>
        {s.media.map((m, i) => {
          const from = s.starts[i] as number;
          if (f < from) return null;
          const k = spring({frame: f - from, fps, config: {stiffness: 190, damping: 15, mass: 0.7}});
          const [x, y, angle, size] = places[i % places.length];
          const w = (size / 100) * (wide ? Math.min(W * 0.59, H * 0.96) : Math.min(W, H * 0.62));
          const caption = String(s.captions?.[i] ?? '');
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: `${x}%`,
                top: `${y}%`,
                width: w,
                background: '#fdfdfb',
                padding: `${w * 0.05}px ${w * 0.05}px 0`,
                borderRadius: 6 * u,
                transform: `translate(-50%,-50%) rotate(${angle + (1 - k) * (i % 2 ? 26 : -26)}deg) scale(${interpolate(k, [0, 1], [1.9, 1])})`,
                opacity: Math.min(1, (f - from + 1) / 3),
                boxShadow: `0 ${22 * u}px ${60 * u}px rgba(0,0,0,.38)`,
              }}
            >
              <div style={{width: '100%', aspectRatio: '1 / 1.06', overflow: 'hidden', background: '#222'}}>
                <Picture m={m} />
              </div>
              <div
                style={{
                  height: w * 0.185,
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: `"${HAND}", ${EMOJI}`,
                  fontSize: Math.min(w * 0.115, (w * 0.86) / Math.max(1, measure(caption || ' ', HAND, 400))),
                  color: '#2b2b2b',
                  lineHeight: 1,
                  whiteSpace: 'nowrap',
                }}
              >
                {caption}
              </div>
            </div>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** A person cut out of a photo as a sticker on turning rays. */
export const Sticker = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const m = s.media[0];
  const low = useLow();
  const text = String(s.text ?? '');
  const ratio = m.width / m.height;
  const grounded = (m.box?.[3] ?? 0) >= 96; // cut off at the bottom of the photo, so it has to stand on the edge
  const h = Math.min(H * (grounded ? 0.7 : 0.62), (W * (grounded ? 1.02 : 0.94)) / ratio);
  const k = spring({frame: f - 1, fps, config: {stiffness: 160, damping: 11, mass: 0.8}});
  const kt = spring({frame: f - 5, fps, config: {stiffness: 200, damping: 12, mass: 0.7}});
  const pulse = tap(f, later(s), 0.06 * (s.pulse ?? 1));
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: colors.second}}>
      <Rays a={s.color ?? colors.second} b={s.color2 ?? colors.main} />
      <Dots color="rgba(255,255,255,.2)" />
      {text ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: `${15 - 10 * low}%`,
            textAlign: 'center',
            fontFamily: `"${PLAYFUL}", ${EMOJI}`,
            fontSize: fitText(
              text.split('\n').map((x) => x.toUpperCase()),
              PLAYFUL,
              W * 0.88,
              170 * u,
              400,
            ),
            lineHeight: 1,
            color: '#fff',
            textTransform: 'uppercase',
            whiteSpace: 'pre',
            WebkitTextStroke: `${18 * u}px ${colors.dark}`,
            paintOrder: 'stroke fill',
            transform: `rotate(-4deg) scale(${kt + pulse})`,
          }}
        >
          {text}
        </div>
      ) : null}
      {m.sticker ? (
        <Img
          src={staticFile(m.sticker)}
          style={{
            position: 'absolute',
            left: '50%',
            bottom: grounded ? '-3%' : '9%',
            height: h,
            width: h * ratio,
            transform: `translateX(-50%) translateY(${(1 - k) * 110}%) rotate(${wobble(f, 0.13, 2.6) + (1 - k) * 25}deg) scale(${1 + pulse})`,
            transformOrigin: '50% 90%',
            filter: `drop-shadow(0 ${20 * u}px ${26 * u}px rgba(0,0,0,.4))`,
          }}
        />
      ) : null}
      {m.sticker ? null : <Framed s={s} m={m} p={f / s.n} pulse={pulse} />}
    </AbsoluteFill>
  );
};

/** A leaning wall of photos, neighbouring columns move in opposite directions. */
export const Wall = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const columns = W > H ? 7 : 5;
  const w = (Math.max(W, H * 0.62) * 1.5) / columns;
  const h = w * 1.3;
  const gap = 16 * u;
  const darkness = s.darken ?? (s.texts.length ? 0.34 : 0.02);
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: s.color ?? colors.dark}}>
      <div
        style={{
          position: 'absolute',
          left: '50%',
          top: '50%',
          width: columns * (w + gap),
          height: H * 2,
          transform: `translate(-50%,-50%) perspective(${2200 * u}px) rotateX(16deg) rotateZ(-11deg) scale(${interpolate(glide(f / s.n), [0, 1], s.move === 'out' ? [1.7, 0.98] : [1.04, 1.26])})`,
          display: 'flex',
          gap,
        }}
      >
        {Array.from({length: columns}, (_, i) => {
          const photos = s.media.filter((_m, j) => j % columns === i);
          const column = photos.length ? photos : s.media;
          const length = column.length * (h + gap);
          const copies = Math.ceil((H * 2.4) / length) + 1;
          const y = -0.6 * length + (i % 2 ? 1 : -1) * f * 5.2 * u * (s.speed ?? 1);
          return (
            <div key={i} style={{width: w, flex: 'none', transform: `translateY(${y}px)`}}>
              {Array.from({length: copies}).flatMap((_c, r) =>
                column.map((m, j) => (
                  <div key={`${r}-${j}`} style={{width: w, height: h, marginBottom: gap, borderRadius: 22 * u, overflow: 'hidden', background: '#222'}}>
                    <Picture m={m} />
                  </div>
                )),
              )}
            </div>
          );
        })}
      </div>
      <AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 50%, rgba(0,0,0,${darkness}) 0%, rgba(0,0,0,${0.3 + darkness * 0.6}) 100%)`}} />
    </AbsoluteFill>
  );
};

/** A dark board with letters cut out of it: the video is visible only through them. At the end the camera flies through a letter. */
export const Title = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const spacing = -0.05;
  const gap = 46 * u;
  const lines = String(s.text ?? '')
    .toUpperCase()
    .split('\n')
    .map((text) => {
      const size = fitText([text], HEADLINE, W * 0.9, Math.min(430 * u, H * 0.4), 900, spacing);
      return {text, size, accent: /\p{M}/u.test(text.normalize('NFD')) ? size * 0.2 : 0, height: size * 0.71};
    });
  const total = lines.reduce((sum, l) => sum + l.accent + l.height, 0) + gap * (lines.length - 1);
  let y = (H - total) / 2 - (s.sub ? 40 * u : 0);
  const base = lines.map((l) => {
    y += l.accent + l.height;
    const line = y;
    y += gap;
    return line;
  });
  const middle = Math.floor(lines.length / 2);
  const end = s.n - s.tail;
  const flight = s.flyThrough === false ? 0 : between(f, end - 12, end, 0, 1, Easing.in(Easing.poly(3.2)));
  const pulse = tap(f, later(s), 0.04 * (s.pulse ?? 1));
  // the flight aims at the first upright stroke of the middle line, so that the camera goes through a hole and not into the board
  const aim = lines[middle];
  const cx = W / 2 - (measure(aim.text, HEADLINE, 900, spacing) * aim.size) / 2 + 0.17 * aim.size;
  const cy = base[middle] - aim.height / 2;
  const passed = s.hits.filter((b) => f >= b).length - 1;
  const shown = s.media[Math.max(0, Math.min(s.media.length - 1, passed))]; // another picture on every beat
  const lastStart = s.starts[lines.length - 1] as number;
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {s.media.map((m) => (
        <AbsoluteFill
          key={m.src}
          style={{
            opacity: m === shown ? 1 : 0,
            transform: `scale(${1.14 - (0.12 * f) / s.n})`,
            filter: `brightness(${interpolate(flight, [0.3, 1], [1.18, 1], clamped)}) saturate(${interpolate(flight, [0.3, 1], [1.3, 1], clamped)})`,
          }}
        >
          <Picture m={m} />
        </AbsoluteFill>
      ))}
      <svg width={W} height={H} style={{position: 'absolute', inset: 0, opacity: flight > 0.985 ? 0 : 1}}>
        <defs>
          <mask id={`letters${s.i}`} maskUnits="userSpaceOnUse" x={-W} y={-H} width={3 * W} height={3 * H}>
            <rect x={-W} y={-H} width={3 * W} height={3 * H} fill="#fff" />
            <g transform={`translate(${cx} ${cy}) scale(${1 + pulse + flight * 40}) translate(${-cx} ${-cy})`}>
              {lines.map((l, i) => {
                const from = s.starts[i] as number;
                if (f < from) return null;
                const k = spring({frame: f - from, fps, config: {stiffness: 200, damping: 16, mass: 0.7}});
                const mid = base[i] - l.height / 2;
                return (
                  <text
                    key={i}
                    x={W / 2}
                    y={base[i]}
                    textAnchor="middle"
                    fill="#000"
                    fontFamily={HEADLINE}
                    fontWeight={900}
                    fontSize={l.size}
                    letterSpacing={`${spacing}em`}
                    transform={`translate(${W / 2} ${mid}) scale(${interpolate(k, [0, 1], [2.1, 1])}) translate(${-W / 2} ${-mid})`}
                  >
                    {l.text}
                  </text>
                );
              })}
            </g>
          </mask>
        </defs>
        <rect width={W} height={H} fill={s.color ?? '#07070a'} mask={`url(#letters${s.i})`} />
      </svg>
      {s.sub ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: base[base.length - 1] + 34 * u,
            textAlign: 'center',
            fontFamily: `"${HAND}", ${EMOJI}`,
            fontSize: 108 * u,
            color: s.subColor ?? colors.second,
            opacity: between(f, lastStart + 7, lastStart + 11, 0, 1) * (1 - Math.min(1, flight * 8)),
            transform: `rotate(-3deg) scale(${1 + pulse + flight * 4})`,
          }}
        >
          {s.sub}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

/** A coloured card with stripes of one repeated text, neighbouring stripes move in opposite directions. */
/** Only the outline of letters. They are filled with the colour behind them, otherwise the lines inside every letter would show. */
const outlined = (back: string, line: string, width: number): React.CSSProperties => ({
  color: back,
  WebkitTextStroke: `${2 * width}px ${line}`,
  paintOrder: 'stroke fill',
});
const ICON = 1.15; // room for the sign between two words

export const Stripes = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const text = String(s.text ?? '').toUpperCase();
  const back = s.color ?? colors.main;
  const count = W > H ? 5 : 9;
  const height = (H * 1.35) / count;
  const size = height * 0.92;
  const w = (measure(text, HEADLINE, 900, -0.03) + ICON) * size;
  const middle = Math.floor(count / 2);
  const pulse = tap(f, later(s), 0.05 * (s.pulse ?? 1));
  const main = spring({frame: f - 1, fps, config: {stiffness: 190, damping: 13, mass: 0.7}});
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: back}}>
      {s.media[0] ? <Picture m={s.media[0]} style={{filter: 'brightness(.6) saturate(1.2)'}} /> : null}
      <div style={{position: 'absolute', left: '-30%', top: '-18%', width: '160%', transform: `rotate(-8deg) scale(${1 + pulse})`}}>
        {Array.from({length: count}, (_, i) => {
          if (i === middle)
            return (
              <div
                key={i}
                style={{
                  height: height * 1.25,
                  display: 'grid',
                  placeItems: 'center',
                  fontFamily: `"${HEADLINE}", ${EMOJI}`,
                  fontWeight: 900,
                  fontSize: fitText([text], HEADLINE, W * 0.9, height * 1.25, 900, -0.045),
                  letterSpacing: '-0.045em',
                  whiteSpace: 'nowrap',
                  color: s.textColor ?? '#fff',
                  transform: `rotate(2deg) scale(${(1.7 - 0.7 * main) * (1 + pulse * 1.5)})`,
                }}
              >
                {text}
              </div>
            );
          const way = i % 2 ? 1 : -1;
          const k = spring({frame: f - Math.abs(i - middle), fps, config: {stiffness: 180, damping: 18, mass: 0.7}});
          return (
            <div
              key={i}
              style={{
                height,
                whiteSpace: 'nowrap',
                fontFamily: `"${HEADLINE}", ${EMOJI}`,
                fontWeight: 900,
                fontSize: size,
                lineHeight: `${height}px`,
                letterSpacing: '-0.03em',
                transform: `translateX(${((way * f * 9 * u - 1000 * w) % w) - w + (1 - k) * way * -W}px)`,
                // over a picture there is nothing the letters could be filled with, so they shine through instead
                ...(s.media[0] ? {color: s.textColor ?? '#fff', opacity: 0.32} : outlined(back, s.textColor ?? 'rgba(255,255,255,.85)', 3.5 * u)),
              }}
            >
              {Array.from({length: Math.ceil((W * 2) / w) + 2}, (_, j) => (
                <span key={j} style={{display: 'inline-block', width: w}}>
                  {text}
                  <span
                    style={{
                      display: 'inline-block',
                      width: `${ICON}em`,
                      textAlign: 'center',
                      letterSpacing: 0,
                      ...(s.icon ? {color: '#fff', WebkitTextStroke: 0} : {}),
                    }}
                  >
                    {s.icon ?? '•'}
                  </span>
                </span>
              ))}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Only a colour, rays or a picture under texts. */
export const Card = ({s}: {s: Scene}) => {
  const {colors} = useTimeline();
  const color = s.color ?? colors.main;
  return (
    <AbsoluteFill style={{background: color, overflow: 'hidden'}}>
      {s.media[0] ? <Shot s={s} /> : null}
      {!s.media[0] && s.rays ? <Rays a={color} b={s.color2 ?? colors.second} /> : null}
      {s.media[0] ? null : <Dots color="rgba(255,255,255,.16)" />}
    </AbsoluteFill>
  );
};

/** Introduces people like in the opening of a series: on every beat another one with a huge name, and a few words if there are any. */
export const Cast = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const crew = s.crew as Person[];
  const starts = s.starts as number[];
  const backs = [colors.main, colors.third, colors.second, '#7b61ff', '#19b36b', '#ff8a3d'];
  const i = Math.max(
    0,
    starts.findLastIndex((x) => f >= x),
  );
  const p = crew[i];
  const since = f - starts[i];
  const k = spring({frame: since + (i ? 1 : 3), fps, config: {stiffness: 210, damping: 15, mass: 0.7}});
  const kt = spring({frame: since - 3, fps, config: {stiffness: 240, damping: 12, mass: 0.6}});
  const side = i % 2 ? 1 : -1;
  const ratio = p.width / p.height;
  const low = useLow();
  const h = Math.min(H * (0.66 - 0.04 * low), (W * (p.seat ? 0.98 : 1.06)) / ratio);
  const [seat, lift] = seatOf(p, h);
  const name = (p.name ?? '').toUpperCase();
  const size = fitText([name], HEADLINE, W * 0.94, Math.min(330 * u, H * (0.3 - 0.1 * low)), 900, -0.05);
  const nameY = H * (0.17 - 0.03 * low);
  const flash = i ? Math.max(0, 1 - since / 5) : 0;
  const pulse = tap(
    f,
    s.hits.filter((x) => x > starts[i] + 3),
    0.03 * (s.pulse ?? 1),
  );
  const back = backs[i % backs.length];
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: back}}>
      <Dots color="rgba(255,255,255,.16)" />
      {Array.from({length: 9}, (_, r) => (
        <div
          key={r}
          style={{
            position: 'absolute',
            whiteSpace: 'nowrap',
            left: 0,
            top: H * (0.02 + r * 0.115),
            fontFamily: `"${HEADLINE}"`,
            fontWeight: 900,
            fontSize: H * 0.1,
            lineHeight: 1,
            letterSpacing: '-0.04em',
            ...outlined(back, 'rgba(255,255,255,.3)', 3 * u),
            transform: `translateX(${-W * 0.5 + (r % 2 ? 1 : -1) * (f * 5 * u + 60)}px)`,
          }}
        >
          {Array(W > H ? 14 : 8)
            .fill(name)
            .join('  ')}
        </div>
      ))}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: nameY - size * 0.5,
          textAlign: 'center',
          fontFamily: `"${HEADLINE}"`,
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: '-0.05em',
          color: '#fff',
          textShadow: `0 ${10 * u}px 0 rgba(11,36,71,.35), 0 ${20 * u}px ${50 * u}px rgba(11,36,71,.45)`,
          transform: `translateX(${(1 - k) * -side * 120}%) scale(${1 + pulse})`,
        }}
      >
        {name}
      </div>
      {p.seat ? (
        <div
          style={{
            position: 'absolute',
            left: W / 2 + (p.seat[0] - 0.5) * h * ratio - h * 0.15,
            bottom: '-0.6%',
            transform: `translateX(${(1 - k) * side * W * 1.1}px)`,
            filter: `drop-shadow(0 ${14 * u}px ${20 * u}px rgba(0,0,0,.35))`,
          }}
        >
          <Suitcase w={h * 0.3} h={seat} i={i + 1} />
        </div>
      ) : null}
      <Img
        src={staticFile(p.src)}
        style={{
          position: 'absolute',
          left: '50%',
          bottom: lift - H * 0.006,
          height: h,
          width: h * ratio,
          transform: `translateX(calc(-50% + ${(1 - k) * side * W * 1.1}px)) rotate(${wobble(f, 0.13, 1.6, i) + (1 - k) * side * 16}deg) scale(${1 + pulse * 1.4})`,
          transformOrigin: '50% 100%',
          filter: `drop-shadow(0 ${18 * u}px ${26 * u}px rgba(0,0,0,.42))`,
        }}
      />
      {p.line ? (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: nameY + size * 0.62,
            transform: `translateX(-50%) rotate(${side * -3.5}deg) scale(${kt})`,
            background: '#fff',
            color: colors.dark,
            borderRadius: 30 * u,
            padding: `${12 * u}px ${38 * u}px ${20 * u}px`,
            fontFamily: `"${HAND}", ${EMOJI}`,
            fontSize: fitText([p.line], HAND, W * 0.74, (100 - 20 * low) * u, 400),
            whiteSpace: 'nowrap',
            boxShadow: `0 ${12 * u}px ${34 * u}px rgba(0,0,0,.35)`,
            border: `${7 * u}px solid ${back === colors.second ? colors.main : colors.second}`,
          }}
        >
          {p.line}
        </div>
      ) : null}
      <div style={{position: 'absolute', inset: 0, background: '#fff', opacity: flash * 0.45 * (s.pulse ?? 1)}} />
    </AbsoluteFill>
  );
};

export const SCENES: Record<string, React.FC<{s: Scene}>> = {
  shot: Shot,
  split: Split,
  polaroids: Polaroids,
  sticker: Sticker,
  wall: Wall,
  title: Title,
  stripes: Stripes,
  card: Card,
  cast: Cast,
  call: Call,
  chat: Chat,
  map: TravelMap,
  travel: Travel,
  route: Route,
  kaleidoscope: Kaleidoscope,
  rewind: Rewind,
};
