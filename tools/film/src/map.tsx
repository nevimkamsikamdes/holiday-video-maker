// A quick look at the way: the camera flies with a plane, ship or car from place to place.
import React, {useLayoutEffect, useMemo, useRef} from 'react';
import {AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {EMOJI, Scene, Stop, TEXT, clamped, useTimeline, useUnit} from './base';
import {distance, drawMap, drawPath, pathBetween, projectionAt} from './geo';
import {emojiOf} from './vehicles';

export const TravelMap = ({s}: {s: Scene}) => {
  const f = useCurrentFrame();
  const {fps, width: W, height: H} = useVideoConfig();
  const {colors} = useTimeline();
  const u = useUnit();
  const canvas = useRef<HTMLCanvasElement>(null);
  const stops = s.stops as Stop[];
  const arrivals = s.arrivals as number[];
  const paths = useMemo(() => stops.slice(1).map((b, i) => pathBetween(stops[i], b)), [stops]);
  const last = paths.length - 1;
  let leg = 0;
  while (leg < last && f > arrivals[leg + 1]) leg++;
  const alone = !paths.length;
  const t = alone ? 1 : interpolate(f, [arrivals[leg] + (leg ? 2 : 0), arrivals[leg + 1]], [0, 1], {...clamped, easing: Easing.inOut(Easing.cubic)});
  const at = (x: number): [number, number] => (alone ? [stops[0].gps[1], stops[0].gps[0]] : paths[leg](x));

  // the longer the way, the further the camera; between two legs it changes smoothly
  const scales = alone
    ? [30000]
    : paths.map((_, j) => Math.min(60000, (Math.min(W, H) * 0.62 * 6371) / Math.max(150, distance(stops[j].gps, stops[j + 1].gps))) * (s.zoom ?? 1));
  const next = Math.max(scales[leg], scales[Math.min(scales.length - 1, leg + 1)]);
  const scale = Math.exp(interpolate(t, [0.55, 1], [Math.log(scales[leg]), Math.log(next)], {...clamped, easing: Easing.inOut(Easing.quad)}));
  const [head, half] = [at(t), at(0.5 + 0.5 * t)];
  const projection = projectionAt([head[0] * 0.6 + half[0] * 0.4, head[1] * 0.6 + half[1] * 0.4], scale, [W / 2, H * 0.5]);
  useLayoutEffect(() => drawMap(canvas.current!.getContext('2d')!, projection, W, H, u, {sea: s.sea, sea2: s.sea2, land: s.land}));

  const [x, y] = projection(head)!;
  const [ahead] = projection(at(Math.min(1, t + 0.02)))!;
  const by = stops[Math.min(stops.length - 1, leg + 1)].by ?? 'plane';
  const flies = emojiOf(by).startsWith('✈');
  const bob = Math.sin(f * 0.35) * 5;
  return (
    <AbsoluteFill style={{overflow: 'hidden'}}>
      <canvas ref={canvas} width={W} height={H} style={{position: 'absolute', inset: 0}} />
      <svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
        {paths.slice(0, leg + 1).map((path, j) => (
          <path
            key={j}
            d={drawPath(projection, path, 0, j < leg ? 1 : Math.max(0.0001, t))}
            fill="none"
            stroke={colors.main}
            strokeWidth={13 * u}
            strokeLinecap="round"
            strokeDasharray={`${2 * u} ${27 * u}`}
          />
        ))}
      </svg>
      {stops.map((stop, j) => {
        const from = j ? arrivals[j] - 3 : -9;
        if (f < from) return null;
        const [px, py] = projection([stop.gps[1], stop.gps[0]])!;
        if (px < -300 || px > W + 300 || py < -300 || py > H + 300) return null;
        const k = spring({frame: f - from, fps, config: {stiffness: 210, damping: 12, mass: 0.7}});
        return (
          <React.Fragment key={j}>
            <div
              style={{
                position: 'absolute',
                left: px,
                top: py,
                width: 40 * u,
                height: 40 * u,
                borderRadius: 99,
                background: '#fff',
                border: `${11 * u}px solid ${colors.main}`,
                boxSizing: 'border-box',
                transform: `translate(-50%,-50%) scale(${k})`,
              }}
            />
            {stop.name ? (
              <div
                style={{
                  position: 'absolute',
                  left: Math.max(170 * u, Math.min(W - 170 * u, px)),
                  top: py + 66 * u,
                  transform: `translate(-50%, 0) scale(${k}) rotate(${j % 2 ? 2 : -2}deg)`,
                  background: '#fff',
                  color: '#111',
                  fontFamily: `"${TEXT}", ${EMOJI}`,
                  fontWeight: 800,
                  fontSize: 56 * u,
                  letterSpacing: '-0.02em',
                  padding: `${10 * u}px ${26 * u}px ${13 * u}px`,
                  borderRadius: 20 * u,
                  whiteSpace: 'nowrap',
                  boxShadow: `0 ${8 * u}px ${26 * u}px rgba(0,0,0,.3)`,
                }}
              >
                {stop.name}
                {stop.flag ? ` ${stop.flag}` : ''}
              </div>
            ) : null}
          </React.Fragment>
        );
      })}
      {alone ? null : (
        <div
          style={{
            position: 'absolute',
            left: x,
            top: y - 18 * u + bob * u,
            fontSize: 150 * u,
            lineHeight: 1,
            fontFamily: EMOJI,
            transform: `translate(-50%,-62%) scaleX(${!flies && ahead > x + 0.01 ? -1 : 1}) rotate(${flies ? (ahead < x ? -135 : 45) : bob}deg)`,
            filter: `drop-shadow(0 ${14 * u}px ${12 * u}px rgba(0,0,0,.35))`,
          }}
        >
          {emojiOf(by)}
        </div>
      )}
    </AbsoluteFill>
  );
};
