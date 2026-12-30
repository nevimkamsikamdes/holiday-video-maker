// Shared by all scenes: types, words, fonts, pictures and small movements.
import React, {createContext, useContext, useEffect, useState} from 'react';
import {Easing, Img, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Video} from '@remotion/media';
import '@fontsource/unbounded/900.css';
import '@fontsource/dela-gothic-one/400.css';
import '@fontsource/titan-one/400.css';
import '@fontsource/caveat-brush/400.css';
import '@fontsource/vt323/400.css';
import '@fontsource/noto-color-emoji/400.css';
import '@fontsource-variable/bricolage-grotesque/index.css';
import type {TransitionSpec} from './transitions';

export type Colors = {main: string; second: string; third: string; dark: string; light: string};
/** center: where the main thing is, in percent. mask: the person on a transparent background. sticker: the same with a white edge. box: where the person is, in percent. */
export type Media = {
  src: string;
  type: 'video' | 'photo';
  width: number;
  height: number;
  center: [number, number];
  mask?: string;
  sticker?: string;
  box?: [number, number, number, number];
};
export type Person = {
  src: string;
  width: number;
  height: number;
  name?: string;
  line?: string;
  tall?: number;
  seat?: [number, number];
  head?: [number, number];
};
/** gps and via are [latitude, longitude]. by: how people get there, via: a place the way bends to, scenery: what the place looks like. */
export type Stop = {name?: string; gps: [number, number]; flag?: string; by?: string; via?: [number, number]; scenery?: string};
export type TextSpec = {
  text: string;
  style?: string;
  at: number;
  n: number;
  x?: number;
  y?: number;
  size?: number;
  color?: string;
  rotate?: number;
  hits?: number[];
  sub?: string;
  icon?: string;
  arrow?: [number, number] | true;
  side?: string;
  number?: string;
};
export type Scene = {
  i: number;
  type: string;
  n: number;
  lead: number;
  tail: number;
  hits: number[];
  media: Media[];
  transition?: TransitionSpec | null;
  texts: TextSpec[];
  [key: string]: any;
};
export type Timeline = {
  language: string;
  words?: Record<string, string>;
  width: number;
  height: number;
  fps: number;
  length: number;
  style: string;
  colors: Colors;
  scenes: Scene[];
  layers: TextSpec[];
};

// The few words that scenes write themselves. Other languages: add "words" to the edit list.
const WORDS: Record<string, string[]> = {
  en: ['incoming call', 'Call ended', 'Decline', 'Accept', 'Message', 'Next stop', 'Our route'],
  de: ['eingehender Anruf', 'Anruf beendet', 'Ablehnen', 'Annehmen', 'Nachricht', 'Nächster Halt', 'Unsere Route'],
  cs: ['příchozí hovor', 'Hovor ukončen', 'Odmítnout', 'Přijmout', 'Zpráva', 'Další zastávka', 'Naše trasa'],
  sk: ['prichádzajúci hovor', 'Hovor ukončený', 'Odmietnuť', 'Prijať', 'Správa', 'Ďalšia zastávka', 'Naša trasa'],
  pl: ['połączenie przychodzące', 'Połączenie zakończone', 'Odrzuć', 'Odbierz', 'Wiadomość', 'Następny przystanek', 'Nasza trasa'],
  es: ['llamada entrante', 'Llamada finalizada', 'Rechazar', 'Aceptar', 'Mensaje', 'Próxima parada', 'Nuestra ruta'],
  fr: ['appel entrant', 'Appel terminé', 'Refuser', 'Accepter', 'Message', 'Prochain arrêt', 'Notre itinéraire'],
  it: ['chiamata in arrivo', 'Chiamata terminata', 'Rifiuta', 'Rispondi', 'Messaggio', 'Prossima tappa', 'Il nostro percorso'],
  nl: ['inkomende oproep', 'Gesprek beëindigd', 'Weigeren', 'Opnemen', 'Bericht', 'Volgende stop', 'Onze route'],
  pt: ['chamada recebida', 'Chamada encerrada', 'Recusar', 'Atender', 'Mensagem', 'Próxima parada', 'Nossa rota'],
};
const KEYS = ['incoming', 'ended', 'decline', 'accept', 'message', 'nextStop', 'route'];
export const word = (t: Timeline, key: string) => t.words?.[key] ?? (WORDS[t.language] ?? WORDS.en)[KEYS.indexOf(key)];
export const formatNumber = (t: Timeline, x: number) => {
  try {
    return Math.round(x).toLocaleString(t.language);
  } catch {
    return String(Math.round(x));
  }
};

const TimelineContext = createContext<Timeline>(null as unknown as Timeline);
export const TimelineProvider = TimelineContext.Provider;
export const useTimeline = () => useContext(TimelineContext);
/** One unit is a pixel of a 1080 pixels wide film. */
export const useUnit = () => {
  const {width, height} = useVideoConfig();
  return Math.min(width, height) / 1080;
};
/** How little room there is above and below: 0 in a tall film (9:16), 1 in a square or wide one. */
export const useLow = () => interpolate(useVideoConfig().height / useUnit(), [1080, 1920], [1, 0], clamped);

export const [HEADLINE, TEXT, HAND, CAMERA, BOLD, PLAYFUL] = [
  'Unbounded',
  'Bricolage Grotesque Variable',
  'Caveat Brush',
  'VT323',
  'Dela Gothic One',
  'Titan One',
];
export const EMOJI = '"Apple Color Emoji", "Noto Color Emoji"'; // Windows has no emoji flags, so the second one comes with the project
export const clamped = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;
/** A value that goes from x to y between the frames a and b and stays there. */
export const between = (f: number, a: number, b: number, x: number, y: number, easing = Easing.out(Easing.cubic)) =>
  interpolate(f, [a, b], [x, y], {...clamped, easing});

/** Fonts have to be there before anything is measured or drawn. */
export const Fonts = ({timeline, children}: {timeline: Timeline; children: React.ReactNode}) => {
  const [ready, setReady] = useState(false);
  const [handle] = useState(() => delayRender('loading fonts'));
  useEffect(() => {
    const letters = 'AaBbCc 0123 ěščřžýáíéůúďťňó ĚŠČŘŽÝÁÍÉŮÚĎŤŇÓ äöüß łąęśżźćń ñçãõ';
    const emoji = JSON.stringify(timeline).replace(/[^\p{Extended_Pictographic}\p{Regional_Indicator}]/gu, '') + '🌴📍';
    const wanted: [string, string][] = [
      `900 80px "${HEADLINE}"`,
      `800 80px "${TEXT}"`,
      `600 80px "${TEXT}"`,
      ...[HAND, CAMERA, BOLD, PLAYFUL].map((n) => `400 80px "${n}"`),
    ].map((font) => [font, letters]);
    Promise.all([...wanted, ['400 80px "Noto Color Emoji"', emoji] as [string, string]].map(([font, text]) => document.fonts.load(font, text))).then(() => {
      setReady(true);
      requestAnimationFrame(() => continueRender(handle));
    });
  }, [handle, timeline]);
  return ready ? <>{children}</> : null;
};

let ruler: CanvasRenderingContext2D | null = null;
/** Width of a text whose font size is 1. */
export const measure = (text: string, font: string, weight = 900, spacing = 0) => {
  ruler ??= document.createElement('canvas').getContext('2d')!;
  ruler.font = `${weight} 100px "${font}"`;
  return ruler.measureText(text).width / 100 + spacing * text.length;
};
/** The largest font size at which every line fits into the width. */
export const fitText = (lines: string[], font: string, width: number, largest: number, weight = 900, spacing = 0) =>
  Math.min(largest, width / Math.max(0.01, ...lines.map((l) => measure(l, font, weight, spacing))));

export const Picture = ({m, style}: {m: Media; style?: React.CSSProperties}) =>
  m.type === 'video' ? (
    <Video src={staticFile(m.src)} muted objectFit="cover" style={{width: '100%', height: '100%', display: 'block', ...style}} />
  ) : (
    <Img src={staticFile(m.src)} style={{width: '100%', height: '100%', objectFit: 'cover', display: 'block', ...style}} />
  );

/** 0 to 1 with a small overshoot. */
export const useSpring = (from: number, stiffness: number, damping: number, mass = 0.7) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  return f < from ? 0 : spring({frame: f - from, fps, config: {stiffness, damping, mass}});
};
/** A tap on every beat: grows for a moment and fades at once. */
export const tap = (f: number, hits: number[], strength = 0.05, fade = 3.6) =>
  hits.reduce((sum, b) => (f >= b ? sum + strength * Math.exp(-(f - b) / fade) : sum), 0);
/** Smooth trembling, like a ringing phone or a hand with a camera. */
export const wobble = (f: number, speed: number, strength: number, seed = 0) =>
  (Math.sin(f * speed + seed) * 0.6 + Math.sin(f * speed * 1.73 + seed * 2.1) * 0.4) * strength;

/** Moving dots under cards and polaroids. */
export const Dots = ({color}: {color: string}) => {
  const f = useCurrentFrame();
  const u = useUnit();
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: `radial-gradient(${color} ${7 * u}px, transparent ${7.6 * u}px)`,
        backgroundSize: `${46 * u}px ${46 * u}px`,
        backgroundPosition: `${f * 0.7 * u}px ${f * 0.7 * u}px`,
      }}
    />
  );
};
/** Slowly turning rays of two colours. */
export const Rays = ({a, b}: {a: string; b: string}) => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: 'absolute',
        left: '-60%',
        top: '-60%',
        width: '220%',
        height: '220%',
        background: `repeating-conic-gradient(from ${f * 0.55}deg at 50% 50%, ${a} 0deg 11.25deg, ${b} 11.25deg 22.5deg)`,
      }}
    />
  );
};
