// Scenes that look like a phone: an incoming call and a chat.
import React from 'react';
import {AbsoluteFill, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {EMOJI, Picture, Scene, TEXT, between, measure, useLow, useTimeline, useUnit, wobble, word} from './base';

const GREEN = '#34c759';
const RED = '#ff3b30';
const Handset = ({size, rotate = 0}: {size: number; rotate?: number}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" style={{transform: `rotate(${rotate}deg)`}}>
    <path
      fill="#fff"
      d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"
    />
  </svg>
);

/** state: incoming (rings, answered at the end), ringing (rings until the end), decline (the red button at the end) or ended (hung up). */
export const Call = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const timeline = useTimeline();
  const u = useUnit();
  const ended = s.state === 'ended';
  const declined = s.state === 'decline';
  const pressed = s.state === 'ringing' ? Infinity : s.n - s.tail - (declined ? 12 : 5);
  const rings = !ended && f < pressed && f % 34 < 21;
  const strength = s.pulse ?? 1;
  const [shake, twist] = rings ? [wobble(f, 2.9, 7 * u) * strength, wobble(f, 2.4, 0.9, 3)] : [0, 0];
  const k = spring({frame: f + 6, fps, config: {stiffness: 160, damping: 16, mass: 0.8}});
  const buttons = ended ? between(f, 4, 9, 1, 0) : 1;
  const low = useLow();
  const face = Math.min(W, H) * (0.36 - 0.06 * low);
  const size = 200 * u;
  const name = String(s.name ?? '');
  const button = (x: string, color: string, rotate: number, label: string, active: boolean) => {
    const scale = active ? (f >= pressed ? 0.82 : declined ? 1 : 1 + 0.06 * Math.sin(f * 0.42)) : 1;
    return (
      <div
        key={x}
        style={{position: 'absolute', left: x, top: `${77 + 3 * low}%`, transform: `translate(-50%,-50%) scale(${scale * buttons})`, opacity: buttons}}
      >
        <div
          style={{
            width: size,
            height: size,
            borderRadius: 999,
            background: color,
            display: 'grid',
            placeItems: 'center',
            boxShadow: `0 ${10 * u}px ${40 * u}px rgba(0,0,0,.35)`,
            filter: active && f >= pressed ? 'brightness(1.3)' : undefined,
          }}
        >
          <Handset size={size * 0.5} rotate={rotate} />
        </div>
        <div style={{fontWeight: 600, fontSize: 38 * u, marginTop: 16 * u}}>{label}</div>
      </div>
    );
  };
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#111', fontFamily: `"${TEXT}", ${EMOJI}`, color: '#fff', textAlign: 'center'}}>
      {s.media[0] ? (
        <Picture
          m={s.media[0]}
          style={{
            transform: `scale(${ended ? 1.5 - (0.22 * f) / s.n : 1.25 + (0.15 * f) / s.n})`,
            filter: `blur(${(ended ? 22 : 30) * u}px) brightness(${ended ? between(f, 0, 30, 0.78, 0.5) : 0.66}) saturate(${ended ? 1 : 1.4})`,
          }}
        />
      ) : null}
      <AbsoluteFill style={{transform: `translate(${shake}px, ${shake * 0.4}px) rotate(${twist * 0.6 * strength}deg) scale(${0.9 + 0.1 * k})`}}>
        <div style={{position: 'absolute', left: 0, right: 0, top: `${16.5 - 9.5 * low}%`}}>
          <div style={{fontWeight: 600, fontSize: 46 * u, opacity: ended && f < 26 && Math.floor(f / 5) % 2 ? 0.15 : 0.85}}>
            {ended ? word(timeline, 'ended') : (s.sub ?? word(timeline, 'incoming'))}
          </div>
          <div
            style={{
              fontWeight: 800,
              fontSize: Math.min(136 * u, (W * 0.86) / Math.max(1, measure(name, TEXT, 800))),
              letterSpacing: '-0.035em',
              lineHeight: 1.12,
            }}
          >
            {name}
          </div>
          {ended && s.sub ? <div style={{fontWeight: 600, fontSize: 52 * u, opacity: 0.9, marginTop: 8 * u, whiteSpace: 'pre-line'}}>{s.sub}</div> : null}
        </div>
        <div style={{position: 'absolute', left: '50%', top: `${49 + (ended ? 9 : 2) * low}%`, width: face, height: face, transform: 'translate(-50%,-50%)'}}>
          {ended
            ? null
            : [0, 1, 2].map((i) => {
                const q = ((f + i * 14) % 42) / 42;
                return (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 999,
                      border: `${5 * u}px solid #fff`,
                      transform: `scale(${1 + q * 0.85})`,
                      opacity: (1 - q) * 0.5,
                    }}
                  />
                );
              })}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 999,
              overflow: 'hidden',
              border: `${9 * u}px solid #fff`,
              boxShadow: `0 ${20 * u}px ${70 * u}px rgba(0,0,0,.45)`,
              background: timeline.colors.third,
              filter: ended ? `grayscale(${between(f, 6, 24, 0, 1)})` : undefined,
              transform: ended ? `scale(${between(f, 6, 24, 1, 0.86)})` : undefined,
            }}
          >
            {s.media[1] ? (
              <Picture m={s.media[1]} />
            ) : (
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'grid',
                  placeItems: 'center',
                  fontSize: face * 0.6,
                  fontFamily: EMOJI,
                  transform: `rotate(${twist * 6}deg)`,
                }}
              >
                {s.icon ?? '🌴'}
              </div>
            )}
          </div>
        </div>
        {button(W > H ? '37%' : '28%', RED, 135, word(timeline, 'decline'), declined)}
        {button(W > H ? '63%' : '72%', GREEN, twist * 9, word(timeline, 'accept'), !declined)}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Messages come one after the other, before a message from the other side the dots blink for a while. */
export const Chat = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const low = useLow();
  const side = Math.max(W * 0.055, (W - 1100 * u) / 2); // in a wide film the messages stay together in the middle
  const starts = s.starts as number[];
  const size = 66 * u;
  const head = spring({frame: f + 4, fps, config: {stiffness: 170, damping: 18, mass: 0.7}});
  return (
    <AbsoluteFill style={{background: colors.dark, overflow: 'hidden', fontFamily: `"${TEXT}", ${EMOJI}`}}>
      {s.media[0] ? (
        <Picture m={s.media[0]} style={{transform: `scale(${1.2 + (0.1 * f) / s.n})`, filter: `blur(${26 * u}px) brightness(.62) saturate(1.35)`}} />
      ) : null}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: H * (0.085 - 0.05 * low),
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10 * u,
          color: '#fff',
          transform: `translateY(${(1 - head) * -160 * u}px)`,
        }}
      >
        <div
          style={{
            width: 150 * u,
            height: 150 * u,
            borderRadius: 999,
            overflow: 'hidden',
            border: `${6 * u}px solid #fff`,
            background: colors.third,
            display: 'grid',
            placeItems: 'center',
            fontSize: 86 * u,
          }}
        >
          {s.media[1] ? <Picture m={s.media[1]} /> : (s.icon ?? '🌴')}
        </div>
        <div style={{fontWeight: 800, fontSize: 62 * u, letterSpacing: '-0.02em', lineHeight: 1}}>{s.name}</div>
        {s.sub ? <div style={{fontWeight: 600, fontSize: 36 * u, opacity: 0.8}}>{s.sub}</div> : null}
      </div>
      <div style={{position: 'absolute', left: side, right: side, top: H * (0.27 + 0.03 * low), display: 'flex', flexDirection: 'column', gap: 26 * u}}>
        {(s.messages as {who?: string; text: string}[]).map((m, i) => {
          const mine = m.who === 'me';
          const typing = mine ? 0 : Math.min(16, starts[i] - (i ? starts[i - 1] : 0) - 4);
          const dots = !mine && typing > 5 && f < starts[i] && f >= starts[i] - typing;
          if (f < starts[i] && !dots) return null;
          const from = dots ? starts[i] - typing : starts[i];
          const k = spring({frame: f - from, fps, config: {stiffness: 260, damping: 17, mass: 0.6}});
          return (
            <div
              key={i}
              style={{
                alignSelf: mine ? 'flex-end' : 'flex-start',
                maxWidth: '86%',
                position: 'relative',
                background: mine ? GREEN : '#fff',
                color: mine ? '#fff' : '#111',
                borderRadius: 48 * u,
                borderBottomRightRadius: mine ? 14 * u : 48 * u,
                borderBottomLeftRadius: mine ? 48 * u : 14 * u,
                padding: `${24 * u}px ${38 * u}px ${28 * u}px`,
                fontWeight: 700,
                fontSize: size,
                lineHeight: 1.12,
                letterSpacing: '-0.02em',
                transformOrigin: mine ? '100% 100%' : '0% 100%',
                transform: `scale(${0.5 + 0.5 * k})`,
                opacity: between(f, from, from + 3, 0.2, 1),
                boxShadow: `0 ${10 * u}px ${34 * u}px rgba(0,0,0,.25)`,
              }}
            >
              {dots ? (
                <span style={{display: 'inline-flex', gap: 14 * u, height: size * 0.9, alignItems: 'center'}}>
                  {[0, 1, 2].map((j) => (
                    <span
                      key={j}
                      style={{
                        width: 20 * u,
                        height: 20 * u,
                        borderRadius: 99,
                        background: '#9a9aa2',
                        transform: `translateY(${-9 * u * Math.max(0, Math.sin(f * 0.55 - j * 0.9))}px)`,
                      }}
                    />
                  ))}
                </span>
              ) : (
                m.text
              )}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
