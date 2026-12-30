// Ship, plane, train, bus, van and car. All are drawn in a field of 1000 x 640 and look to the right.
// Every one has two layers: people stand between them, so that a railing or a door covers their feet.
import React from 'react';
import {Colors, EMOJI, TEXT, Timeline} from './base';

/** moving: 0 stands to 1 on the way. low: 1 on the ground to 0 high in the air. mirrored: the vehicle goes to the left, so its sign has to be turned back. */
export type VehicleProps = {f: number; moving: number; low: number; mirrored: boolean; colors: Colors; sign?: string};
type Vehicle = {
  emoji: string;
  way: 'sea' | 'air' | 'road' | 'rail';
  /** where people stand: from x to x, height of their feet and of the edge they can sit on */
  deck: {from: number; to: number; feet: number; seat: number};
  base: number; // waterline or bottom of the wheels
  horn: Record<string, string>;
  hornAt: [number, number, number]; // middle of that word and its angle
  Back: React.FC<VehicleProps>;
  Front: React.FC<VehicleProps>;
};

const EDGE = '#c4d3e1';
const METAL = '#33445c';
const GLASS = '#2c7fb8';
const LIGHT_GLASS = '#8fd3f0';
const Field = ({children}: {children: React.ReactNode}) => (
  <svg viewBox="0 0 1000 640" style={{position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible'}}>
    {children}
  </svg>
);
const Pane = ({x, y, w, h, r = 6}: {x: number; y: number; w: number; h: number; r?: number}) => (
  <g>
    <rect x={x} y={y} width={w} height={h} rx={r} fill={GLASS} />
    <rect x={x} y={y} width={w} height={h * 0.42} rx={r} fill={LIGHT_GLASS} />
  </g>
);
const Panes = ({y, from, to, step, w, h, r}: {y: number; from: number; to: number; step: number; w: number; h: number; r?: number}) => (
  <>
    {Array.from({length: Math.ceil((to - w - from) / step)}, (_, i) => (
      <Pane key={i} x={from + i * step} y={y} w={w} h={h} r={r} />
    ))}
  </>
);
const Sign = ({x, y, size, color, mirrored, children}: {x: number; y: number; size: number; color: string; mirrored: boolean; children?: string}) =>
  children ? (
    <text
      x={mirrored ? -x : x}
      y={y}
      transform={mirrored ? 'scale(-1 1)' : undefined}
      textAnchor="middle"
      fontFamily={`"${TEXT}", ${EMOJI}`}
      fontWeight={800}
      fontSize={size}
      letterSpacing="-0.02em"
      fill={color}
    >
      {children}
    </text>
  ) : null;
/** Puffs of steam or smoke that stay behind. */
const Smoke = ({f, x, y}: {f: number; x: number; y: number}) => (
  <>
    {[0, 1, 2, 3].map((i) => {
      const q = ((f + i * 11) % 44) / 44;
      return <circle key={i} cx={x - q * 150} cy={y - q * 120} r={14 + q * 40} fill="#fff" opacity={0.75 * (1 - q)} />;
    })}
  </>
);
const Railing = ({from, to, top, bottom, posts, color = '#fff'}: {from: number; to: number; top: number; bottom: number; posts: number; color?: string}) => (
  <>
    <rect x={from} y={top} width={to - from} height={bottom - top} fill="#aee6f7" opacity={0.5} />
    <path d={`M${from} ${top} L${to} ${top}`} stroke={color} strokeWidth={9} strokeLinecap="round" />
    {Array.from({length: posts + 1}, (_, i) => (
      <path key={i} d={`M${from + ((to - from) * i) / posts} ${top} V${bottom}`} stroke={color} strokeWidth={6} />
    ))}
  </>
);
const Wheel = ({x, y, r, f, moving}: {x: number; y: number; r: number; f: number; moving: number}) => (
  <g transform={`translate(${x} ${y}) rotate(${moving > 0.05 ? f * 17 : 0})`}>
    <circle r={r} fill="#1c2636" />
    <circle r={r * 0.62} fill="#e6edf4" />
    {[0, 72, 144, 216, 288].map((a) => (
      <path key={a} d={`M0 0 V${-r * 0.5}`} transform={`rotate(${a})`} stroke="#9fb0c2" strokeWidth={r * 0.17} strokeLinecap="round" />
    ))}
    <circle r={r * 0.17} fill={METAL} />
  </g>
);
/** Fades a strip under the vehicle out on both sides. */
const Fade = ({id, y, h}: {id: string; y: number; h: number}) => (
  <defs>
    <linearGradient id={`${id}-side`} x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stopColor="#fff" stopOpacity="0" />
      <stop offset="0.12" stopColor="#fff" />
      <stop offset="0.88" stopColor="#fff" />
      <stop offset="1" stopColor="#fff" stopOpacity="0" />
    </linearGradient>
    <mask id={id} maskUnits="userSpaceOnUse" x={-60} y={y} width={1120} height={h}>
      <rect x={-60} y={y} width={1120} height={h} fill={`url(#${id}-side)`} />
    </mask>
  </defs>
);
const Road = ({f, moving, y}: {f: number; moving: number; y: number}) => (
  <g>
    <Fade id="road" y={y - 20} h={70} />
    <g mask="url(#road)">
      <rect x={-60} y={y - 16} width={1120} height={50} fill="#46546a" />
      <path d={`M-60 ${y + 12} H1060`} stroke="#fff" strokeWidth={6} strokeDasharray="60 44" strokeDashoffset={moving > 0.05 ? f * 26 : 0} />
    </g>
  </g>
);
const Rails = ({f, moving, y}: {f: number; moving: number; y: number}) => (
  <g>
    <Fade id="rails" y={y - 20} h={70} />
    <g mask="url(#rails)">
      <path d={`M-60 ${y + 14} H1060`} stroke="#8a6a4a" strokeWidth={24} strokeDasharray="26 34" strokeDashoffset={moving > 0.05 ? f * 26 : 0} />
      <path d={`M-60 ${y + 4} H1060 M-60 ${y + 24} H1060`} stroke="#6b7a8f" strokeWidth={8} />
    </g>
  </g>
);
const shade = {stroke: 'rgba(0,20,40,.28)', strokeWidth: 4, strokeLinejoin: 'round'} as const;

// ---------- ship ----------
const HULL = 'M58 380 L916 380 C950 378 976 366 992 348 C980 424 944 522 884 586 L132 586 C92 576 66 520 57 450 Z';
const ShipBack = ({f, colors}: VehicleProps) => (
  <Field>
    <Smoke f={f} x={214} y={52} />
    <path d="M182 214 L298 214 L272 62 L168 62 Z" fill="#fff" stroke="#cbd9e6" strokeWidth={4} />
    <path d="M168 62 L272 62 L277 90 L170 90 Z" fill={colors.dark} />
    <path d="M170 90 L277 90 L283 126 L173 126 Z" fill={colors.main} />
    <path d="M173 126 L283 126 L286 144 L175 144 Z" fill={colors.third} />
    <path d="M848 214 L856 120 M832 150 L880 150 M838 132 L874 132" stroke="#fff" strokeWidth={8} strokeLinecap="round" />
    <circle cx={856} cy={112} r={11} fill="#fff" />
  </Field>
);
const ShipFront = ({f, moving, mirrored, colors, sign}: VehicleProps) => {
  const wave = (phase: number, height: number, y: number) =>
    `M-60 660 ${Array.from({length: 57}, (_, i) => `L${-60 + i * 20} ${(y + Math.sin(i * 0.62 + phase) * height).toFixed(1)}`).join(' ')} L1060 660 Z`;
  return (
    <Field>
      <defs>
        <linearGradient id="hull" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset="0.7" stopColor="#f4f8fc" />
          <stop offset="1" stopColor="#cddbe9" />
        </linearGradient>
        <clipPath id="hull-shape">
          <path d={HULL} />
        </clipPath>
        <linearGradient id="water-down" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.45" stopColor="#fff" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <mask id="water-low">
          <rect x={-60} y={560} width={1120} height={100} fill="url(#water-down)" />
        </mask>
      </defs>
      <Fade id="water" y={540} h={130} />
      {/* decks */}
      <path d="M100 324 L892 324 L926 381 L100 381 Z" fill="#fff" stroke="#d5e0ea" strokeWidth={3} />
      <Panes y={336} from={118} to={892} step={46} w={34} h={32} />
      <path d="M120 268 L850 268 L888 325 L120 325 Z" fill="#fff" stroke="#d5e0ea" strokeWidth={3} />
      <Panes y={280} from={138} to={846} step={46} w={34} h={32} />
      <path d="M140 212 L806 212 L846 269 L140 269 Z" fill="#fff" stroke="#d5e0ea" strokeWidth={3} />
      <Panes y={224} from={158} to={740} step={66} w={54} h={30} />
      <path d="M752 226 L806 226 L826 254 L752 254 Z" fill={colors.dark} />
      <Railing from={300} to={808} top={176} bottom={214} posts={12} />
      {/* hull */}
      <path d={HULL} fill="url(#hull)" stroke={EDGE} strokeWidth={3} />
      <g clipPath="url(#hull-shape)">
        <rect x={0} y={556} width={1000} height={40} fill={colors.dark} />
        <path d="M20 470 C300 486 720 486 1000 404" fill="none" stroke={colors.main} strokeWidth={34} />
        <path d="M20 504 C300 520 720 520 1000 438" fill="none" stroke={colors.second} strokeWidth={13} />
        {Array.from({length: 12}, (_, i) => (
          <circle key={i} cx={132 + i * 60} cy={422} r={14} fill={GLASS} stroke="#dbe6ef" strokeWidth={6} />
        ))}
      </g>
      <Sign x={400} y={549} size={42} color={colors.dark} mirrored={mirrored}>
        {sign}
      </Sign>
      {/* water along the hull */}
      <g mask="url(#water)">
        <g mask="url(#water-low)">
          <path d={wave(f * 0.22, 9, 580)} fill="#fff" opacity={0.95} />
          <path d={wave(f * 0.22 + 0.5, 9, 590)} fill="#23b7d3" />
          <path d={wave(-f * 0.17, 8, 610)} fill="#7fe3ee" opacity={0.65} />
        </g>
      </g>
      {moving > 0.05
        ? [0, 1, 2, 3, 4].map((i) => {
            const q = ((f * 1.6 + i * 6) % 30) / 30;
            return (
              <ellipse key={i} cx={900 - q * 90} cy={574 - Math.sin(q * Math.PI) * 38} rx={20 - q * 8} ry={13 - q * 5} fill="#fff" opacity={moving * (1 - q)} />
            );
          })
        : null}
    </Field>
  );
};

// ---------- plane, people look out of the open top ----------
const FUSELAGE =
  'M62 360 C130 352 190 344 270 344 L800 344 C880 344 942 376 966 420 C976 440 972 470 944 486 C900 510 850 516 790 516 L330 516 C230 512 130 450 62 360 Z';
const PlaneBack = ({colors}: VehicleProps) => (
  <Field>
    <path d="M68 368 L34 196 C32 182 42 172 56 172 L122 172 C136 172 146 178 154 190 L266 352 Z" fill={colors.main} {...shade} />
    <path d="M44 246 L190 246 L214 280 L51 280 Z" fill={colors.second} />
    <rect x={282} y={326} width={534} height={40} rx={20} fill="#8fa6bd" />
  </Field>
);
const PlaneFront = ({f, low, mirrored, colors, sign}: VehicleProps) => (
  <Field>
    <defs>
      <linearGradient id="fuselage" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="0.6" stopColor="#f4f8fc" />
        <stop offset="1" stopColor="#c3d2e1" />
      </linearGradient>
      <clipPath id="fuselage-shape">
        <path d={FUSELAGE} />
      </clipPath>
    </defs>
    {[430, 840].map((x) => (
      <g key={x} transform={`translate(0 ${-70 * (1 - low)})`}>
        <path d={`M${x} 500 V576`} stroke={METAL} strokeWidth={12} />
        <Wheel x={x - 16} y={580} r={20} f={f} moving={0} />
        <Wheel x={x + 16} y={580} r={20} f={f} moving={0} />
      </g>
    ))}
    <path d={FUSELAGE} fill="url(#fuselage)" stroke={EDGE} strokeWidth={3} />
    <g clipPath="url(#fuselage-shape)">
      <path d="M40 452 C300 478 740 478 1000 432" fill="none" stroke={colors.main} strokeWidth={26} />
      <path d="M40 478 C300 504 740 504 1000 456" fill="none" stroke={colors.second} strokeWidth={11} />
    </g>
    <Panes y={384} from={296} to={830} step={54} w={28} h={38} r={13} />
    <path d="M850 374 C888 380 918 396 934 418 L866 418 C854 418 846 410 846 398 L846 380 C846 375 847 373 850 374 Z" fill={GLASS} />
    <path d="M850 374 C870 377 888 383 904 393 L846 393 L846 380 C846 375 847 373 850 374 Z" fill={LIGHT_GLASS} />
    <path d="M130 406 L22 380 C8 376 8 356 22 354 L122 350 L222 392 Z" fill="#e8eef4" stroke={EDGE} strokeWidth={3} strokeLinejoin="round" />
    <rect x={476} y={520} width={146} height={64} rx={32} fill={colors.main} {...shade} />
    <ellipse cx={610} cy={552} rx={13} ry={27} fill="#1c2636" />
    <path
      d="M640 474 L452 474 L322 598 C312 610 320 624 336 624 L404 624 C418 624 430 620 440 610 Z"
      fill="#eef3f8"
      stroke={EDGE}
      strokeWidth={4}
      strokeLinejoin="round"
    />
    <path d="M336 624 L404 624 C418 624 430 620 440 610 L468 584 L350 572 L322 598 C312 610 320 624 336 624 Z" fill={colors.second} />
    <Sign x={250} y={436} size={40} color={colors.dark} mirrored={mirrored}>
      {sign}
    </Sign>
  </Field>
);

// ---------- train: a steam engine with an open coach ----------
const TrainBack = ({f, moving, colors}: VehicleProps) => (
  <Field>
    <Rails f={f} moving={moving} y={572} />
    <Smoke f={f} x={884} y={236} />
    <rect x={44} y={322} width={560} height={44} rx={18} fill="#8fa6bd" />
    <path d="M856 356 L864 262 L908 262 L916 356 Z" fill={METAL} />
    <rect x={850} y={246} width={72} height={26} rx={10} fill={colors.dark} />
    <path d="M660 240 H764 V500 H660 Z" fill={colors.main} {...shade} />
    <Pane x={682} y={272} w={60} h={74} r={12} />
  </Field>
);
const TrainFront = ({f, moving, mirrored, colors, sign}: VehicleProps) => {
  const angle = moving > 0.05 ? (f * 17 * Math.PI) / 180 : 0;
  const rod = [Math.sin(angle) * 20, -Math.cos(angle) * 20];
  return (
    <Field>
      <rect x={596} y={492} width={60} height={14} rx={7} fill={METAL} />
      {/* coach */}
      <path d="M40 342 H608 V516 C608 526 600 534 590 534 H58 C48 534 40 526 40 516 Z" fill={colors.third} {...shade} />
      <rect x={30} y={330} width={588} height={22} rx={11} fill="#fff" stroke={EDGE} strokeWidth={3} />
      <rect x={40} y={466} width={568} height={20} fill={colors.second} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={66 + i * 106} y={376} width={92} height={66} rx={12} fill="#fff" opacity={0.28} />
      ))}
      <Sign x={324} y={428} size={48} color="#fff" mirrored={mirrored}>
        {sign}
      </Sign>
      {[126, 214, 434, 522].map((x) => (
        <Wheel key={x} x={x} y={546} r={36} f={f} moving={moving} />
      ))}
      {/* engine */}
      <rect x={742} y={348} width={212} height={152} rx={62} fill={colors.main} {...shade} />
      <rect x={742} y={348} width={90} height={152} fill={colors.main} />
      <path d="M826 350 V498 M890 350 V498" stroke={colors.second} strokeWidth={10} />
      <path d="M786 350 C786 316 836 316 836 350 Z" fill={colors.second} {...shade} />
      <circle cx={944} cy={400} r={22} fill="#fff3b0" stroke={METAL} strokeWidth={8} />
      <rect x={640} y={222} width={148} height={30} rx={15} fill={colors.dark} />
      <path d="M652 498 H930 L988 570 H912 L896 530 H652 Z" fill={METAL} />
      <Wheel x={716} y={540} r={42} f={f} moving={moving} />
      <Wheel x={808} y={540} r={42} f={f} moving={moving} />
      <Wheel x={892} y={552} r={28} f={f} moving={moving} />
      <path d={`M${716 + rod[0]} ${540 + rod[1]} L${808 + rod[0]} ${540 + rod[1]}`} stroke="#dfe8f0" strokeWidth={12} strokeLinecap="round" />
    </Field>
  );
};

// ---------- open sightseeing bus ----------
const BUS = 'M62 544 L62 270 C62 250 74 238 92 238 L896 238 C920 238 934 250 936 272 L950 440 L950 544 Z';
const BusBack = ({f, moving}: VehicleProps) => (
  <Field>
    <Road f={f} moving={moving} y={588} />
    <path d="M900 240 L872 168 L900 168 L930 246 Z" fill="#aee6f7" opacity={0.8} />
  </Field>
);
const BusFront = ({f, moving, mirrored, colors, sign}: VehicleProps) => (
  <Field>
    <defs>
      <clipPath id="bus">
        <path d={BUS} />
      </clipPath>
    </defs>
    <Railing from={80} to={880} top={198} bottom={240} posts={16} />
    <path d={BUS} fill={colors.main} {...shade} />
    <g clipPath="url(#bus)">
      <rect x={40} y={304} width={930} height={20} fill={colors.second} />
      <rect x={40} y={512} width={930} height={40} fill={colors.dark} opacity={0.35} />
      {[226, 700].map((x) => (
        <circle key={x} cx={x} cy={536} r={70} fill="#1c2636" />
      ))}
    </g>
    <Panes y={346} from={96} to={800} step={116} w={100} h={86} r={12} />
    <path d="M902 346 L943 346 L950 436 L902 436 Z" fill={LIGHT_GLASS} />
    <rect x={806} y={346} width={80} height={184} rx={8} fill="#fff" />
    <Pane x={814} y={354} w={29} h={168} />
    <Pane x={849} y={354} w={29} h={168} />
    {sign ? <rect x={330} y={252} width={420} height={44} rx={10} fill={colors.dark} /> : null}
    <Sign x={540} y={286} size={34} color={colors.second} mirrored={mirrored}>
      {sign}
    </Sign>
    <circle cx={934} cy={488} r={15} fill="#fff3b0" />
    <rect x={56} y={452} width={14} height={40} rx={7} fill="#e4002b" />
    <Wheel x={226} y={540} r={54} f={f} moving={moving} />
    <Wheel x={700} y={540} r={54} f={f} moving={moving} />
  </Field>
);

// ---------- camper van with people on the roof ----------
const VanBack = ({f, moving}: VehicleProps) => (
  <Field>
    <Road f={f} moving={moving} y={588} />
  </Field>
);
const VanFront = ({f, moving, mirrored, colors, sign}: VehicleProps) => (
  <Field>
    <defs>
      <clipPath id="van">
        <path d="M78 536 L78 300 C78 262 104 240 146 240 L786 240 C838 240 868 262 884 304 L916 392 C930 406 940 426 942 454 L944 536 Z" />
      </clipPath>
    </defs>
    <Railing from={150} to={776} top={200} bottom={242} posts={9} color={METAL} />
    <path
      d="M78 536 L78 300 C78 262 104 240 146 240 L786 240 C838 240 868 262 884 304 L916 392 C930 406 940 426 942 454 L944 536 Z"
      fill={colors.light}
      {...shade}
    />
    <g clipPath="url(#van)">
      <path d="M60 398 L790 398 C860 398 916 424 960 486 L960 560 L60 560 Z" fill={colors.main} stroke="#fff" strokeWidth={10} />
      {[232, 772].map((x) => (
        <circle key={x} cx={x} cy={534} r={74} fill="#1c2636" />
      ))}
    </g>
    {[126, 322, 518].map((x) => (
      <g key={x}>
        <Pane x={x} y={280} w={174} h={92} r={18} />
        <path
          d={`M${x + 4} 282 H${x + 42} C${x + 38} 322 ${x + 20} 352 ${x + 4} 366 Z M${x + 170} 282 H${x + 132} C${x + 136} 322 ${x + 154} 352 ${x + 170} 366 Z`}
          fill={colors.second}
          opacity={0.9}
        />
      </g>
    ))}
    <path d="M722 280 L800 280 C824 280 838 290 846 310 L870 372 L722 372 Z" fill={GLASS} />
    <path d="M722 280 L800 280 C824 280 838 290 846 310 L850 320 L722 320 Z" fill={LIGHT_GLASS} />
    <path d="M708 272 V520 M508 398 V520" stroke="rgba(0,20,40,.2)" strokeWidth={5} />
    <rect x={650} y={424} width={40} height={11} rx={5} fill="#fff" />
    <Sign x={420} y={478} size={54} color="#fff" mirrored={mirrored}>
      {sign}
    </Sign>
    <circle cx={924} cy={466} r={19} fill="#fff3b0" stroke="#fff" strokeWidth={6} />
    <rect x={906} y={506} width={56} height={24} rx={12} fill="#e6edf4" stroke={EDGE} strokeWidth={3} />
    <rect x={62} y={506} width={56} height={24} rx={12} fill="#e6edf4" stroke={EDGE} strokeWidth={3} />
    <Wheel x={232} y={536} r={58} f={f} moving={moving} />
    <Wheel x={772} y={536} r={58} f={f} moving={moving} />
  </Field>
);

// ---------- open car ----------
const CarBack = ({f, moving, colors}: VehicleProps) => (
  <Field>
    <Road f={f} moving={moving} y={588} />
    <rect x={112} y={322} width={118} height={82} rx={12} fill={colors.third} {...shade} />
    <rect x={128} y={262} width={90} height={62} rx={10} fill={colors.second} {...shade} />
    {[270, 420, 570].map((x) => (
      <rect key={x} x={x} y={338} width={92} height={90} rx={24} fill="#8a5a3a" {...shade} />
    ))}
  </Field>
);
const CAR = 'M90 536 C80 488 84 442 100 424 C120 404 172 398 232 396 L752 394 C828 396 906 412 932 442 C948 464 950 504 942 536 Z';
const CarFront = ({f, moving, mirrored, colors, sign}: VehicleProps) => (
  <Field>
    <defs>
      <clipPath id="car">
        <path d={CAR} />
      </clipPath>
    </defs>
    <path d="M718 396 L772 288 L792 292 L748 396 Z" fill="#aee6f7" opacity={0.7} />
    <path d="M718 396 L772 288" stroke="#fff" strokeWidth={12} strokeLinecap="round" />
    <path d={CAR} fill={colors.main} {...shade} />
    <g clipPath="url(#car)">
      <path d="M60 456 H980" stroke={colors.second} strokeWidth={12} />
      <rect x={60} y={514} width={920} height={30} fill={colors.dark} opacity={0.35} />
      {[236, 788].map((x) => (
        <circle key={x} cx={x} cy={534} r={80} fill="#1c2636" />
      ))}
    </g>
    <path d="M336 402 V512 M524 402 V514 M712 402 L718 512" stroke="rgba(0,20,40,.24)" strokeWidth={5} />
    <rect x={456} y={424} width={44} height={12} rx={6} fill="#fff" />
    <rect x={646} y={424} width={44} height={12} rx={6} fill="#fff" />
    <Sign x={516} y={500} size={36} color="#fff" mirrored={mirrored}>
      {sign}
    </Sign>
    <ellipse cx={924} cy={458} rx={15} ry={21} fill="#fff3b0" stroke="#fff" strokeWidth={5} />
    <ellipse cx={96} cy={458} rx={8} ry={18} fill="#e4002b" />
    <rect x={912} y={502} width={56} height={26} rx={13} fill="#e6edf4" stroke={EDGE} strokeWidth={3} />
    <rect x={64} y={502} width={56} height={26} rx={13} fill="#e6edf4" stroke={EDGE} strokeWidth={3} />
    <Wheel x={236} y={532} r={62} f={f} moving={moving} />
    <Wheel x={788} y={532} r={62} f={f} moving={moving} />
  </Field>
);

const BEEP = {en: 'BEEP BEEP!', de: 'TUUT TUUT!', cs: 'TÚT TÚT!', sk: 'TÚT TÚT!', fr: 'TUT TUT!', es: '¡PIII PIII!', it: 'PO PO!'};
export const VEHICLES: Record<string, Vehicle> = {
  ship: {
    emoji: '🚢',
    way: 'sea',
    deck: {from: 300, to: 808, feet: 214, seat: 180},
    base: 585,
    horn: {en: 'TOOOT!', de: 'TUUUT!', cs: 'TÚÚÚT!', sk: 'TÚÚÚT!', fr: 'TUUUT !', es: '¡TUUU!', it: 'TUUUT!'},
    hornAt: [110, 10, -10],
    Back: ShipBack,
    Front: ShipFront,
  },
  plane: {
    emoji: '✈️',
    way: 'air',
    deck: {from: 300, to: 806, feet: 392, seat: 352},
    base: 600,
    horn: {en: 'WHOOSH!', de: 'WUSCH!', cs: 'FŠŠŠ!', sk: 'FŠŠŠ!', fr: 'VROUM !', es: '¡FIUUU!', it: 'VRUUUM!'},
    hornAt: [190, 592, -7],
    Back: PlaneBack,
    Front: PlaneFront,
  },
  train: {
    emoji: '🚂',
    way: 'rail',
    deck: {from: 60, to: 590, feet: 382, seat: 342},
    base: 582,
    horn: {en: 'CHOO CHOO!', de: 'TSCHU TSCHU!', cs: 'HÚÚÚ!', sk: 'HÚÚÚ!', fr: 'TCHOU TCHOU !', es: '¡CHU CHU!', it: 'CIUF CIUF!'},
    hornAt: [760, 96, 9],
    Back: TrainBack,
    Front: TrainFront,
  },
  bus: {
    emoji: '🚌',
    way: 'road',
    deck: {from: 96, to: 872, feet: 262, seat: 214},
    base: 594,
    horn: BEEP,
    hornAt: [730, 668, -5],
    Back: BusBack,
    Front: BusFront,
  },
  van: {
    emoji: '🚐',
    way: 'road',
    deck: {from: 160, to: 766, feet: 240, seat: 216},
    base: 594,
    horn: BEEP,
    hornAt: [730, 668, -5],
    Back: VanBack,
    Front: VanFront,
  },
  car: {
    emoji: '🚗',
    way: 'road',
    deck: {from: 262, to: 700, feet: 436, seat: 398},
    base: 594,
    horn: BEEP,
    hornAt: [730, 668, -5],
    Back: CarBack,
    Front: CarFront,
  },
};
const ALSO: Record<string, string> = {ferry: 'ship', boat: 'ship', cruise: 'ship', flight: 'plane', camper: 'van', motorhome: 'van', taxi: 'car', coach: 'bus'};
export const vehicleOf = (by = 'ship') => VEHICLES[by] ?? VEHICLES[ALSO[by]] ?? VEHICLES.ship;
/** On a map a stop can also say by: "🚲". */
export const emojiOf = (by = 'ship') => (/\p{Extended_Pictographic}/u.test(by) ? by : vehicleOf(by).emoji);
export const hornOf = (timeline: Timeline, by?: string) => {
  const {horn} = vehicleOf(by);
  return horn[timeline.language] ?? horn.en;
};
