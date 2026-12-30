// Small worlds where the vehicle stops: island, beach, city, mountains and countryside. Field 900 x 470, people stand around y 292.
import React from 'react';
import {random} from 'remotion';
import {PLAYFUL, measure} from './base';

const PLATE = 'M44 312 C70 226 250 196 452 204 C660 194 836 226 858 306 C872 388 690 432 452 434 C210 434 26 396 44 312 Z';
const TOP = 'M96 286 C150 236 280 214 452 218 C640 212 760 236 806 280 C700 252 590 250 452 254 C300 250 180 254 96 286 Z';
type Pick = (from: number, to: number, name: string) => number;
type PlaceProps = {f: number; seed: number; pick: Pick; night?: boolean};

const Palm = ({x, y, size, f, seed}: {x: number; y: number; size: number; f: number; seed: number}) => {
  const sway = Math.sin(f * 0.09 + seed * 2) * 3.5;
  return (
    <g transform={`translate(${x} ${y}) scale(${size}) rotate(${sway * 0.5})`}>
      <path d="M-9 0 C-6 -60 4 -110 30 -158 L46 -150 C24 -104 14 -58 13 0 Z" fill="#b07a42" stroke="#8a5a2b" strokeWidth={3} />
      <g transform={`translate(38 -156) rotate(${sway})`}>
        {[-168, -128, -78, -28, 14, 52].map((a, j) => (
          <path
            key={j}
            d="M0 0 C30 -34 84 -34 124 8 C88 -4 44 0 0 0 Z"
            transform={`rotate(${a})`}
            fill={j % 2 ? '#2fae5b' : '#1f9450'}
            stroke="#157040"
            strokeWidth={2.5}
          />
        ))}
        <circle cx={-6} cy={9} r={9} fill="#7a4b23" />
        <circle cx={9} cy={11} r={9} fill="#8b5a2d" />
      </g>
    </g>
  );
};
const Fir = ({x, y, size}: {x: number; y: number; size: number}) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <rect x={-7} y={-22} width={14} height={24} fill="#8a5a2b" />
    {[0, 1, 2].map((i) => (
      <path key={i} d={`M0 ${-150 + i * 36} L${34 + i * 12} ${-78 + i * 30} L${-34 - i * 12} ${-78 + i * 30} Z`} fill={i % 2 ? '#2a8f57' : '#237d4b'} />
    ))}
  </g>
);
const Tree = ({x, y, size, f = 0, seed = 0}: {x: number; y: number; size: number; f?: number; seed?: number}) => (
  <g transform={`translate(${x} ${y}) scale(${size}) rotate(${Math.sin(f * 0.07 + seed) * 1.6})`}>
    <rect x={-7} y={-50} width={14} height={52} rx={4} fill="#8a5a2b" />
    <circle cx={0} cy={-92} r={44} fill="#3aa65c" />
    <circle cx={-24} cy={-68} r={30} fill="#2f9651" />
    <circle cx={25} cy={-70} r={29} fill="#49b86b" />
  </g>
);
/** Ground on land, with a soft shadow instead of surf. */
const Ground = ({fill, top}: {fill: string; top: string}) => (
  <>
    <path d={PLATE} transform="translate(0 16)" fill="rgba(60,40,10,.22)" />
    <path d={PLATE} fill={fill} stroke="#fff" strokeWidth={16} strokeLinejoin="round" />
    <path d={TOP} fill={top} />
  </>
);
const Surf = ({f}: {f: number}) => (
  <>
    <path d={PLATE} fill="none" stroke="#bff6f0" strokeWidth={74 + Math.sin(f * 0.12) * 8} opacity={0.35} strokeLinejoin="round" />
    <path d={PLATE} fill="none" stroke="#fff" strokeWidth={30 + Math.sin(f * 0.12 + 1) * 7} opacity={0.85} strokeLinejoin="round" />
  </>
);

const Island = ({f, seed, pick}: PlaceProps) => (
  <>
    <Surf f={f} />
    <path d={PLATE} fill="#ffe2a3" />
    <path d={TOP} fill="#fff0c9" />
    <path
      d={`M120 250 C${150 + pick(0, 40, 'a')} ${70 + pick(-20, 40, 'b')} 330 ${60 + pick(0, 50, 'c')} 400 214 C470 ${120 + pick(-30, 30, 'd')} 660 ${96 + pick(-20, 40, 'e')} 770 246 C640 220 300 214 120 250 Z`}
      fill="#4cb96a"
    />
    <path d="M150 250 C210 150 300 130 372 216 C300 212 220 222 150 250 Z" fill="#6bcf80" />
    <Palm x={118} y={284} size={pick(1, 1.25, 'p')} f={f} seed={seed} />
    <Palm x={790} y={280} size={pick(0.95, 1.2, 'q')} f={f} seed={seed + 1} />
    <Palm x={724} y={250} size={0.8} f={f} seed={seed + 2} />
  </>
);

const Beach = ({f, seed, pick}: PlaceProps) => (
  <>
    <Surf f={f} />
    <path d={PLATE} fill="#ffe2a3" />
    <path d={TOP} fill="#fff0c9" />
    <Palm x={112} y={286} size={pick(1.05, 1.25, 'p')} f={f} seed={seed} />
    {/* parasol with a deck chair */}
    <path d="M706 288 L722 120" stroke="#fff" strokeWidth={10} strokeLinecap="round" />
    {[0, 1, 2, 3].map((i) => (
      <path
        key={i}
        d={`M722 104 L${612 + i * 55} ${172 - Math.sin((i / 4) * Math.PI) * 16} Q${640 + i * 55} ${150 - Math.sin(((i + 0.5) / 4) * Math.PI) * 14} ${667 + i * 55} ${172 - Math.sin(((i + 1) / 4) * Math.PI) * 16} Z`}
        fill={i % 2 ? '#fff' : '#ff5f6d'}
      />
    ))}
    <path d="M770 296 L832 262 M784 262 L826 300 M770 296 L752 236" stroke="#8a5a2b" strokeWidth={9} strokeLinecap="round" />
    <path d="M752 236 C770 262 790 270 828 262" fill="none" stroke="#12b5cb" strokeWidth={13} strokeLinecap="round" />
    <Palm x={606} y={246} size={0.72} f={f} seed={seed + 1} />
  </>
);

const HOUSES = ['#f7b267', '#f4845f', '#f27059', '#8ecae6', '#90be6d', '#f9c74f', '#cdb4db', '#a2d2ff'];
const City = ({f, seed, pick, night}: PlaceProps) => {
  let x = 128;
  const houses = Array.from({length: 9}, (_, i) => {
    const w = pick(56, 92, `w${i}`);
    const middle = 1 - Math.abs(i - 4) / 4.5;
    const h = 84 + middle * 96 + pick(-30, 34, `h${i}`);
    const at = x;
    x += w - 6;
    return {x: at, w, h, color: HOUSES[Math.floor(pick(0, HOUSES.length, `c${i}`))], roof: Math.floor(pick(0, 3, `r${i}`))};
  });
  const shift = (904 - x) / 2 - 64;
  return (
    <>
      <Ground fill="#dfe5ea" top="#eef2f5" />
      <g transform={`translate(${shift} 0)`}>
        {houses.map((b, i) => {
          const y = 252 - b.h;
          return (
            <g key={i}>
              {b.roof === 1 ? <path d={`M${b.x - 5} ${y + 2} L${b.x + b.w / 2} ${y - 34} L${b.x + b.w + 5} ${y + 2} Z`} fill="#b5483a" /> : null}
              {b.roof === 2 ? <path d={`M${b.x + b.w / 2} ${y - 34} V${y}`} stroke="#8795a5" strokeWidth={5} /> : null}
              <rect x={b.x} y={y} width={b.w} height={b.h + 6} rx={4} fill={b.color} stroke="rgba(0,20,40,.16)" strokeWidth={3} />
              {Array.from({length: Math.floor((b.h - 14) / 27)}, (_, r) =>
                Array.from({length: Math.floor((b.w - 12) / 20)}, (_, c) => (
                  <rect
                    key={`${r}-${c}`}
                    x={b.x + 9 + c * 20}
                    y={y + 12 + r * 27}
                    width={11}
                    height={15}
                    rx={2}
                    fill={random(`${seed}${i}${r}${c}`) < (night ? 0.7 : 0.25) ? '#fff2b0' : 'rgba(255,255,255,.62)'}
                  />
                )),
              )}
            </g>
          );
        })}
      </g>
      <Tree x={112} y={284} size={0.8} f={f} seed={seed} />
      <Tree x={796} y={280} size={0.86} f={f} seed={seed + 2} />
    </>
  );
};

const Mountains = ({pick}: PlaceProps) => {
  const peak = (x: number, top: number, half: number, color: string, dark: string) => (
    <g key={x}>
      <path d={`M${x - half} 250 L${x} ${top} L${x + half} 250 Z`} fill={color} strokeLinejoin="round" stroke={color} strokeWidth={8} />
      <path d={`M${x} ${top} L${x + half} 250 L${x + half * 0.15} 250 L${x + half * 0.22} ${top + (250 - top) * 0.55} Z`} fill={dark} />
      <path
        d={`M${x} ${top - 3} L${x + half * 0.36} ${top + (250 - top) * 0.36} L${x + half * 0.17} ${top + (250 - top) * 0.3} L${x + 2} ${top + (250 - top) * 0.42} L${x - half * 0.16} ${top + (250 - top) * 0.29} L${x - half * 0.35} ${top + (250 - top) * 0.35} Z`}
        fill="#fff"
      />
    </g>
  );
  return (
    <>
      <Ground fill="#9ad07f" top="#b4df97" />
      {peak(290, 26 + pick(0, 34, 'a'), 178, '#8fa1b8', '#768aa3')}
      {peak(610, 40 + pick(0, 34, 'b'), 172, '#8fa1b8', '#768aa3')}
      {peak(452, -6 + pick(0, 24, 'c'), 206, '#a3b3c7', '#8799b0')}
      <path d="M112 262 C260 214 640 210 792 260 C640 246 260 246 112 262 Z" fill="#6fbd64" />
      <Fir x={104} y={290} size={1} />
      <Fir x={166} y={262} size={0.74} />
      <Fir x={808} y={286} size={1.04} />
      <Fir x={744} y={258} size={0.7} />
    </>
  );
};

const Countryside = ({f, seed, pick}: PlaceProps) => (
  <>
    <Ground fill="#a6d676" top="#c3e693" />
    <path
      d={`M104 262 C210 ${130 + pick(0, 40, 'a')} 330 140 452 236 C560 ${120 + pick(0, 40, 'b')} 700 130 800 258 C640 236 260 238 104 262 Z`}
      fill="#7cc563"
    />
    {[0, 1, 2, 3].map((i) => (
      <path
        key={i}
        d={`M${560 + i * 44} 246 C${566 + i * 40} 214 ${580 + i * 34} 190 ${596 + i * 30} 176`}
        stroke="#e8d27a"
        strokeWidth={12}
        fill="none"
        strokeLinecap="round"
      />
    ))}
    <g transform="translate(262 240)">
      <rect x={-58} y={-74} width={116} height={78} rx={4} fill="#fff6e8" stroke="rgba(0,20,40,.18)" strokeWidth={3} />
      <path d="M-74 -70 L0 -132 L74 -70 Z" fill="#c8553d" stroke="#a8432d" strokeWidth={4} strokeLinejoin="round" />
      <rect x={-13} y={-44} width={26} height={48} rx={3} fill="#8a5a2b" />
      <rect x={-46} y={-54} width={22} height={22} fill="#8fd3f0" />
      <rect x={25} y={-54} width={22} height={22} fill="#8fd3f0" />
    </g>
    <Tree x={112} y={288} size={1.05} f={f} seed={seed} />
    <Tree x={378} y={236} size={0.66} f={f} seed={seed + 1} />
    <Tree x={800} y={284} size={1.12} f={f} seed={seed + 2} />
  </>
);

const PLACES: Record<string, React.FC<PlaceProps>> = {island: Island, beach: Beach, city: City, mountains: Mountains, countryside: Countryside};

/** sign: size of the wooden sign with the name, 0 = none. */
export const Place = ({f, name, kind, seed, sign, night}: {f: number; name: string; kind: string; seed: number; sign: number; night?: boolean}) => {
  const Scenery = PLACES[kind] ?? Island;
  const size = Math.min(74, 330 / Math.max(1, measure(name, PLAYFUL, 400)));
  return (
    <svg viewBox="0 0 900 470" style={{width: '100%', height: '100%', overflow: 'visible'}}>
      <Scenery f={f} seed={seed} night={night} pick={(from, to, key) => from + (to - from) * random(`${seed}${key}`)} />
      {sign > 0 && name ? (
        <g transform={`translate(452 452) scale(${sign})`}>
          <rect x={-9} y={-6} width={18} height={52} fill="#8a5a2b" />
          <g transform="rotate(-2.5)">
            <rect x={-200} y={-76} width={400} height={96} rx={18} fill="#c98b4a" stroke="#8a5a2b" strokeWidth={8} />
            <path d="M-184 -46 H184 M-184 -14 H184" stroke="#b67a3c" strokeWidth={4} opacity={0.6} />
            <text
              x={0}
              y={size * 0.35 - 28}
              textAnchor="middle"
              fontFamily={PLAYFUL}
              fontSize={size}
              fill="#fff"
              stroke="#6d431b"
              strokeWidth={9}
              paintOrder="stroke"
            >
              {name}
            </text>
          </g>
        </g>
      ) : null}
    </svg>
  );
};
