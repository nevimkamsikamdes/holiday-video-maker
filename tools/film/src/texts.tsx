// Texts over the picture: headlines, labels, places, stamps, handwriting, messages, captions and counters.
import React from 'react';
import {Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {BOLD, CAMERA, EMOJI, HAND, HEADLINE, PLAYFUL, TEXT, TextSpec, between, fitText, measure, tap, useTimeline, useUnit, wobble, word} from './base';
import {CameraDisplay} from './vhs';

const shadow = (u: number) => `0 ${3 * u}px ${2 * u}px rgba(0,0,0,.28), 0 ${8 * u}px ${34 * u}px rgba(0,0,0,.5)`;
const longest = (lines: string[]) => Math.max(1, ...lines.map((l) => l.length));

/** Every word jumps in on its own, so "*two words*" has to become "*two* *words*". */
const starEveryWord = (text: string) => text.replace(/\*([^*\n]+)\*/g, (_, inside: string) => inside.replace(/\S+/g, '*$&*'));

/** Words jump in one after the other. Words in *stars* get the second colour. */
const Words = ({
  t,
  font,
  weight,
  size,
  leading = 1,
  upper = true,
  spacing = -0.035,
}: {
  t: TextSpec;
  font: string;
  weight: number;
  size: number;
  leading?: number;
  upper?: boolean;
  spacing?: number;
}) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  let i = -1;
  return (
    <div
      style={{
        fontFamily: `"${font}", ${EMOJI}`,
        fontWeight: weight,
        fontSize: size,
        lineHeight: leading,
        letterSpacing: `${spacing}em`,
        textShadow: shadow(u),
        color: t.color ?? '#fff',
        textTransform: upper ? 'uppercase' : 'none',
      }}
    >
      {starEveryWord(t.text)
        .split('\n')
        .map((line, a) => (
          <div key={a} style={{whiteSpace: 'nowrap'}}>
            {line.split(' ').map((w, b) => {
              i++;
              const from = i * 2;
              const k = spring({frame: f - from, fps, config: {stiffness: 230, damping: 13, mass: 0.6}});
              const marked = /^[^\p{L}\p{N}*]*\*.*\*[^\p{L}\p{N}*]*$/u.test(w);
              return (
                <span
                  key={b}
                  style={{
                    display: 'inline-block',
                    marginRight: '0.24em',
                    opacity: f >= from ? 1 : 0,
                    color: marked ? colors.second : undefined,
                    transform: `translateY(${(1 - k) * 0.55}em) rotate(${(1 - k) * (i % 2 ? -9 : 9)}deg) scale(${0.55 + 0.45 * k})`,
                    transformOrigin: '50% 100%',
                  }}
                >
                  {w.replace(/\*/g, '')}
                </span>
              );
            })}
          </div>
        ))}
    </div>
  );
};

/** A hand-drawn arrow from the edge of a text (its size is w x h) to the place [dx, dy], counted from the middle of the text in hundredths of the picture width. */
const Arrow = ({dx, dy, w, h, from}: {dx: number; dy: number; w: number; h: number; from: number}) => {
  const f = useCurrentFrame();
  const {width} = useVideoConfig();
  const u = useUnit();
  const drawn = between(f, from, from + 9, 0, 1);
  const tip = between(f, from + 7, from + 11, 0, 1);
  const [x, y] = [(dx * width) / 100, (dy * width) / 100];
  const gap = 16 * u;
  const [x0, y0] =
    Math.abs(x) * h > Math.abs(y) * w ? [Math.sign(x) * (w / 2 + gap), 0] : [Math.max(-w / 3, Math.min(w / 3, x * 0.3)), Math.sign(y) * (h / 2 + gap)];
  const [cx, cy] = [x0 + (x - x0) * 0.15 - (y - y0) * 0.35, y0 + (y - y0) * 0.5 + (x - x0) * 0.25];
  const angle = Math.atan2(y - cy, x - cx);
  const side = 34 * u * tip;
  const head = [2.6, -2.6].map((q) => `M${x} ${y} L ${x + Math.cos(angle + q) * side} ${y + Math.sin(angle + q) * side}`).join(' ');
  return (
    <svg
      style={{position: 'absolute', left: '50%', top: '50%', overflow: 'visible', filter: `drop-shadow(0 ${3 * u}px ${5 * u}px rgba(0,0,0,.5))`}}
      width={1}
      height={1}
    >
      <path
        d={`M${x0} ${y0} Q ${cx} ${cy} ${x} ${y}`}
        fill="none"
        stroke="#fff"
        strokeWidth={9 * u}
        strokeLinecap="round"
        pathLength={1}
        strokeDasharray={1}
        strokeDashoffset={1 - drawn}
      />
      <path d={head} fill="none" stroke="#fff" strokeWidth={9 * u} strokeLinecap="round" strokeLinejoin="round" opacity={tip > 0 ? 1 : 0} />
    </svg>
  );
};

export const Text = ({t}: {t: TextSpec}) => {
  const f = useCurrentFrame();
  const {fps, width} = useVideoConfig();
  const timeline = useTimeline();
  const u = useUnit();
  const {colors} = timeline;
  const style = t.style ?? 'big';
  const v = t.size ?? 1;
  const leaving = between(f, t.n - 5, t.n - 1, 0, 1, Easing.in(Easing.cubic));
  const k = spring({frame: f, fps, config: {stiffness: 210, damping: 13, mass: 0.7}});
  const pulse =
    1 +
    tap(
      f,
      (t.hits ?? []).filter((x) => x > 4),
      0.05,
    );
  const lines = t.text.replace(/\*/g, '').split('\n');
  /** The usual size times "size" from the edit list. However large that is, the text stays inside the picture. */
  const sized = (rows: string[], font: string, wide: number, largest: number, weight = 900, spacing = 0) =>
    Math.min(fitText(rows, font, width * wide, largest, weight, spacing) * v, fitText(rows, font, width * 0.95, Infinity, weight, spacing));

  /** Puts a text on its place. x, y and rotate of the edit list win over the usual ones, sway is added to them. */
  const place = (children: React.ReactNode, {x = 50, y = 50, scale = 1, rotate = 0, sway = 0, css = {} as React.CSSProperties} = {}) => (
    <div
      style={{
        position: 'absolute',
        left: `${t.x ?? x}%`,
        top: `${t.y ?? y}%`,
        width: 'max-content',
        maxWidth: width * 0.92,
        textAlign: 'center',
        transform: `translate(-50%,-50%) rotate(${(t.rotate ?? rotate) + sway}deg) scale(${scale * pulse * (1 - 0.35 * leaving)})`,
        opacity: 1 - leaving,
        ...css,
      }}
    >
      {children}
    </div>
  );

  switch (style) {
    case 'big':
    case 'playful':
    case 'bold': {
      const [font, weight, spacing] = {big: [HEADLINE, 900, -0.035], playful: [PLAYFUL, 400, 0], bold: [BOLD, 400, 0]}[style] as [string, number, number];
      const size = sized(
        lines.map((l) => `${l.toUpperCase()} `),
        font,
        0.88,
        150 * u,
        weight,
        spacing,
      );
      return place(<Words t={t} font={font} weight={weight} size={size} leading={style === 'big' ? 1.04 : 1} spacing={spacing} />);
    }

    case 'hand': {
      const size = sized(lines, HAND, 0.84, 104 * u, 400);
      const [dx, dy] = Array.isArray(t.arrow) ? t.arrow : [5, 26];
      return place(
        <>
          {t.arrow ? <Arrow dx={dx} dy={dy} w={Math.max(...lines.map((l) => measure(l, HAND, 400))) * size} h={lines.length * size * 0.9} from={5} /> : null}
          <div style={{position: 'relative'}}>
            <Words t={t} font={HAND} weight={400} size={size} leading={0.98} upper={false} spacing={0} />
          </div>
        </>,
        {y: 24, rotate: -4},
      );
    }

    case 'label': {
      const size = sized(lines, TEXT, 0.74, 58 * u, 800);
      const back = t.color ?? '#fff';
      const bright = [colors.second, colors.light, '#fff'].includes(back);
      return place(
        lines.map((line, i) => (
          <div key={i}>
            <span
              style={{
                display: 'inline-block',
                fontFamily: `"${TEXT}", ${EMOJI}`,
                fontWeight: 800,
                fontSize: size,
                lineHeight: 1.12,
                letterSpacing: '-0.02em',
                background: back,
                color: bright ? '#111' : '#fff',
                padding: `${0.2 * size}px ${0.42 * size}px ${0.24 * size}px`,
                borderRadius: 0.34 * size,
                marginTop: i ? -0.14 * size : 0,
                boxShadow: `0 ${8 * u}px ${26 * u}px rgba(0,0,0,.28)`,
              }}
            >
              {line}
            </span>
          </div>
        )),
        {y: 24, scale: 0.4 + 0.6 * k, rotate: -2},
      );
    }

    case 'place': {
      const size = Math.min(66 * u, (width * 0.74) / (lines[0].length * 0.62)) * v;
      return place(
        <>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 0.24 * size,
              background: '#fff',
              borderRadius: 0.36 * size,
              padding: `${0.24 * size}px ${0.5 * size}px ${0.28 * size}px ${0.34 * size}px`,
              boxShadow: `0 ${10 * u}px ${34 * u}px rgba(0,0,0,.32)`,
            }}
          >
            <svg width={size * 0.86} height={size * 0.98} viewBox="0 0 24 27">
              <path d="M12 0C5.9 0 1 4.8 1 10.8 1 18.6 12 27 12 27s11-8.4 11-16.2C23 4.8 18.1 0 12 0z" fill={colors.main} />
              <circle cx="12" cy="10.6" r="4.4" fill="#fff" />
            </svg>
            <span
              style={{
                fontFamily: `"${TEXT}", ${EMOJI}`,
                fontWeight: 800,
                fontSize: size,
                letterSpacing: '-0.01em',
                textTransform: 'uppercase',
                color: colors.main,
                lineHeight: 1,
              }}
            >
              {t.text}
            </span>
          </div>
          {t.sub ? (
            <div
              style={{
                fontFamily: `"${HAND}", ${EMOJI}`,
                fontSize: size * 0.92,
                color: '#fff',
                textShadow: shadow(u),
                marginTop: 0.12 * size,
                opacity: between(f, 7, 11, 0, 1),
              }}
            >
              {t.sub}
            </div>
          ) : null}
        </>,
        {y: 19, scale: 0.3 + 0.7 * k, rotate: -3, sway: wobble(f, 0.16, 1.1)},
      );
    }

    case 'stamp': {
      const down = between(f, 0, 5, 0, 1, Easing.in(Easing.quad));
      const size = Math.min(104 * u, (width * 0.6) / (longest(lines) * 0.74)) * v;
      const color = t.color ?? colors.main;
      return place(
        <div style={{border: `${10 * u}px solid ${color}`, borderRadius: 26 * u, padding: 9 * u, background: 'rgba(255,255,255,.88)'}}>
          <div style={{border: `${4 * u}px solid ${color}`, borderRadius: 15 * u, padding: `${16 * u}px ${34 * u}px ${20 * u}px`, color}}>
            {t.sub ? (
              <div
                style={{fontFamily: `"${TEXT}"`, fontWeight: 800, fontSize: size * 0.36, letterSpacing: '0.16em', whiteSpace: 'nowrap', textAlign: 'center'}}
              >
                {t.sub.toUpperCase()}
              </div>
            ) : null}
            <div
              style={{
                fontFamily: `"${HEADLINE}"`,
                fontWeight: 900,
                fontSize: size,
                letterSpacing: '-0.03em',
                lineHeight: 1.05,
                whiteSpace: 'pre',
                textAlign: 'center',
              }}
            >
              {t.text.toUpperCase()}
            </div>
          </div>
        </div>,
        {
          y: 30,
          rotate: -13,
          scale: interpolate(down, [0, 1], [2.7, 1]),
          css: {opacity: down * (1 - leaving) * 0.96, marginLeft: f >= 5 && f < 10 ? wobble(f, 2.6, 5 * u) : 0},
        },
      );
    }

    case 'message': {
      const y = interpolate(k, [0, 1], [-260 * u, 0]) - leaving * 320 * u;
      return (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: `${t.y ?? 13}%`,
            width: Math.min(width * 0.88, 940 * u),
            transform: `translate(-50%, ${y}px) scale(${pulse})`,
            background: 'rgba(250,250,252,.93)',
            borderRadius: 52 * u,
            padding: `${28 * u}px ${34 * u}px`,
            display: 'flex',
            alignItems: 'center',
            gap: 28 * u,
            boxShadow: `0 ${18 * u}px ${60 * u}px rgba(0,0,0,.38)`,
            fontFamily: `"${TEXT}", ${EMOJI}`,
            color: '#111',
          }}
        >
          <div
            style={{
              width: 108 * u,
              height: 108 * u,
              borderRadius: 27 * u,
              background: `linear-gradient(140deg, ${colors.third}, ${colors.main})`,
              display: 'grid',
              placeItems: 'center',
              fontSize: 66 * u,
              flex: 'none',
              fontFamily: EMOJI,
            }}
          >
            {t.icon ?? '💬'}
          </div>
          <div style={{minWidth: 0}}>
            <div style={{fontWeight: 800, fontSize: 40 * u * v, letterSpacing: '-0.01em'}}>{t.sub ?? word(timeline, 'message')}</div>
            <div style={{fontWeight: 600, fontSize: 43 * u * v, lineHeight: 1.14, letterSpacing: '-0.015em', whiteSpace: 'pre-line'}}>{t.text}</div>
          </div>
        </div>
      );
    }

    case 'caption': {
      // words light up as they are spoken; every line is one screen
      const each = (t.n - 6) / lines.flatMap((l) => l.split(' ')).length;
      const starts = lines.map((_, i) => lines.slice(0, i).flatMap((l) => l.split(' ')).length);
      const row = Math.max(
        0,
        starts.findLastIndex((s) => f >= s * each),
      );
      const size = Math.min(84 * u, (width * 0.84) / (lines[row].length * 0.56)) * v;
      return place(
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: `${0.08 * size}px ${0.2 * size}px`,
            fontFamily: `"${TEXT}", ${EMOJI}`,
            fontWeight: 800,
            fontSize: size,
            letterSpacing: '-0.02em',
            lineHeight: 1.1,
            color: '#fff',
            textShadow: shadow(u),
          }}
        >
          {lines[row].split(' ').map((w, i) => {
            const now = Math.floor(f / each) === starts[row] + i;
            return (
              <span
                key={i}
                style={{
                  background: now ? colors.main : 'transparent',
                  borderRadius: 0.2 * size,
                  padding: `0 ${0.14 * size}px`,
                  transform: `scale(${now ? 1.08 : 1})`,
                }}
              >
                {w}
              </span>
            );
          })}
        </div>,
        {y: 66},
      );
    }

    case 'camera': {
      const size = 62 * u * v;
      return (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            fontFamily: `"${CAMERA}"`,
            color: '#fff',
            fontSize: size,
            textShadow: `0 0 ${10 * u}px rgba(255,255,255,.45), ${2 * u}px ${2 * u}px 0 rgba(0,0,0,.55)`,
            opacity: 1 - leaving,
          }}
        >
          <div style={{position: 'absolute', left: '7%', top: '14.5%', display: 'flex', gap: 14 * u, alignItems: 'center'}}>
            <span style={{width: 26 * u, height: 26 * u, borderRadius: 99, background: '#ff2b2b', opacity: Math.floor(f / 12) % 2 ? 0.15 : 1}} />
            REC
          </div>
          <div style={{position: 'absolute', left: '7%', bottom: '24%', whiteSpace: 'pre-line', lineHeight: 0.95}}>{t.text}</div>
        </div>
      );
    }

    case 'vhs':
      return <CameraDisplay sign={t.icon ?? 'play'} text={t.text} opacity={(1 - leaving) * (Math.floor(f / 8) % 3 === 2 ? 0.25 : 1)} />;

    case 'emoji':
      return place(
        <div style={{fontFamily: EMOJI, fontSize: 250 * u * v, lineHeight: 1.1, filter: `drop-shadow(0 ${12 * u}px ${20 * u}px rgba(0,0,0,.35))`}}>
          {t.text}
        </div>,
        {scale: k, sway: wobble(f, 0.35, 7, random(t.text) * 9)},
      );

    case 'day': {
      // a counter in the corner that rolls to the new number: "DAY 3"
      const [first, ...rest] = t.text.split(' ');
      return (
        <div
          style={{
            position: 'absolute',
            left: `${t.x ?? 7}%`,
            top: `${t.y ?? 14}%`,
            display: 'flex',
            alignItems: 'baseline',
            gap: 16 * u,
            color: '#fff',
            textShadow: shadow(u),
            fontFamily: `"${HEADLINE}"`,
            fontWeight: 900,
            letterSpacing: '-0.03em',
            opacity: 1 - leaving,
            transform: `scale(${v})`,
            transformOrigin: '0 0',
          }}
        >
          <span style={{fontSize: 40 * u}}>{first}</span>
          <span style={{fontSize: 118 * u, lineHeight: 1, overflow: 'hidden', display: 'inline-block'}}>
            <span style={{display: 'inline-block', transform: `translateY(${between(f, 0, 7, 1.1, 0)}em)`, color: colors.second}}>{rest.join(' ')}</span>
          </span>
        </div>
      );
    }

    case 'bubble': {
      // speech bubble; side left or right says where the voice comes from
      const left = t.side === 'left';
      const back = t.color ?? (left ? '#fff' : '#34c759');
      const size = sized(lines, TEXT, 0.72, 150 * u, 800);
      const jump = spring({frame: f, fps, config: {stiffness: 260, damping: 13, mass: 0.6}});
      return (
        <div
          style={{
            position: 'absolute',
            left: left ? `${t.x ?? 7}%` : undefined,
            right: left ? undefined : `${100 - (t.x ?? 93)}%`,
            top: `${t.y ?? 40}%`,
            transform: `translateY(-50%) rotate(${t.rotate ?? (left ? -2 : 2)}deg) scale(${jump * (1 - 0.3 * leaving) * pulse})`,
            transformOrigin: left ? '8% 118%' : '92% 118%',
            opacity: 1 - leaving,
            filter: `drop-shadow(0 ${14 * u}px ${30 * u}px rgba(0,0,0,.35))`,
          }}
        >
          <div
            style={{
              background: back,
              color: back === '#fff' ? '#111' : '#fff',
              borderRadius: 0.62 * size,
              padding: `${0.26 * size}px ${0.52 * size}px ${0.34 * size}px`,
              fontFamily: `"${TEXT}", ${EMOJI}`,
              fontWeight: 800,
              fontSize: size,
              lineHeight: 1.06,
              letterSpacing: '-0.03em',
              whiteSpace: 'pre',
              textAlign: 'left',
            }}
          >
            {t.text}
          </div>
          <svg
            width={0.62 * size}
            height={0.5 * size}
            viewBox="0 0 62 50"
            style={{position: 'absolute', bottom: -0.4 * size, [left ? 'left' : 'right']: 0.42 * size, transform: left ? undefined : 'scaleX(-1)'}}
          >
            <path d="M8 0 C 10 22 4 38 0 48 C 24 44 44 28 54 0 Z" fill={back} />
          </svg>
        </div>
      );
    }

    case 'jiggle': {
      // rattles like a ringing phone
      const shake = wobble(f, 2.9, 9 * u);
      return place(
        <div
          style={{
            fontFamily: `"${PLAYFUL}"`,
            fontSize: 118 * u * v,
            lineHeight: 0.95,
            color: t.color ?? colors.second,
            WebkitTextStroke: `${16 * u * v}px ${colors.dark}`,
            paintOrder: 'stroke fill',
            textTransform: 'uppercase',
            whiteSpace: 'pre',
          }}
        >
          {t.text}
        </div>,
        {
          y: 30,
          scale: k,
          rotate: -8,
          sway: wobble(f, 2.3, 7, 2),
          css: {marginLeft: shake, marginTop: shake * 0.6},
        },
      );
    }

    case 'wavy': {
      // letters wave and change colours
      const size = sized(
        lines.map((l) => `${l.toUpperCase()} `),
        PLAYFUL,
        0.9,
        150 * u,
        400,
      );
      let i = -1;
      return place(
        lines.map((line, a) => (
          <div key={a} style={{whiteSpace: 'nowrap', lineHeight: 1.08}}>
            {Array.from(line).map((c) => {
              i++;
              const q = f * 0.13 - i * 0.5;
              const emoji = /\p{Extended_Pictographic}/u.test(c);
              return (
                <span
                  key={i}
                  style={{
                    display: 'inline-block',
                    whiteSpace: 'pre',
                    fontFamily: `"${PLAYFUL}", ${EMOJI}`,
                    fontSize: size,
                    textTransform: 'uppercase',
                    color: `hsl(${(f * 5 + i * 24) % 360} 100% 66%)`,
                    WebkitTextStroke: emoji ? undefined : `${14 * u * v}px #1b0b3b`,
                    paintOrder: 'stroke fill',
                    transform: `translateY(${Math.sin(q) * 0.17}em) rotate(${Math.cos(q * 0.8) * 9}deg) scale(${1 + 0.1 * Math.sin(q * 1.3)})`,
                    opacity: f >= i * 0.7 ? 1 : 0,
                  }}
                >
                  {c}
                </span>
              );
            })}
          </div>
        )),
      );
    }

    case 'badge': {
      // counter: an icon in a circle, a small line above and a name
      const size = 60 * u * v;
      const h = 168 * u * v;
      const sway = wobble(f, 0.2, 2.2);
      const jump = spring({frame: f - 3, fps, config: {stiffness: 260, damping: 9, mass: 0.6}});
      return (
        <div
          style={{
            position: 'absolute',
            right: `${100 - (t.x ?? 94)}%`,
            top: `${t.y ?? 13}%`,
            display: 'flex',
            alignItems: 'center',
            transform: `translateX(${(1 - k) * 130}%) rotate(${(t.rotate ?? 2) + sway * 0.3}deg) scale(${pulse})`,
            transformOrigin: '100% 50%',
            opacity: 1 - leaving,
            filter: `drop-shadow(0 ${10 * u}px ${26 * u}px rgba(0,0,0,.35))`,
          }}
        >
          <div
            style={{
              width: h,
              height: h,
              borderRadius: 999,
              background: colors.second,
              border: `${9 * u * v}px solid #fff`,
              display: 'grid',
              placeItems: 'center',
              fontFamily: EMOJI,
              fontSize: h * 0.56,
              zIndex: 1,
              transform: `scale(${0.5 + 0.5 * jump}) rotate(${sway * 3}deg)`,
            }}
          >
            {t.icon ?? '⭐'}
          </div>
          <div
            style={{
              background: '#fff',
              marginLeft: -h * 0.38,
              padding: `${0.24 * size}px ${0.6 * size}px ${0.32 * size}px ${h * 0.46}px`,
              borderRadius: 0.5 * size,
              fontFamily: `"${TEXT}", ${EMOJI}`,
              color: '#111',
              lineHeight: 1.05,
            }}
          >
            {t.number ? (
              <div style={{fontWeight: 800, fontSize: size * 0.56, letterSpacing: '0.06em', color: colors.main, textTransform: 'uppercase'}}>{t.number}</div>
            ) : null}
            <div style={{fontWeight: 800, fontSize: size, letterSpacing: '-0.02em', whiteSpace: 'nowrap'}}>{t.text}</div>
          </div>
        </div>
      );
    }

    default:
      throw new Error(`Unknown text style ${style}`);
  }
};
