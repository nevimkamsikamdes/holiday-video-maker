// Drawn "photos" and people for the demo and the tests, so that nobody's real pictures have to be part of the project.
import {random} from './synth.mjs';

const svg = (w, h, inside) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${inside}</svg>`);
const sky = (id, ...colors) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${colors.map((c, i) => `<stop offset="${i / (colors.length - 1)}" stop-color="${c}"/>`).join('')}</linearGradient></defs>`;
const hill = (w, h, top, wave, phase, color) =>
  `<path d="M0 ${h} ${Array.from({length: 41}, (_, i) => `L${(i * w) / 40} ${top + Math.sin(i * 0.31 + phase) * wave + Math.sin(i * 0.83 + phase * 2) * wave * 0.4}`).join(' ')} L${w} ${h} Z" fill="${color}"/>`;
const cloud = (x, y, k) =>
  `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff" opacity="0.9"><circle cx="0" cy="0" r="60"/><circle cx="70" cy="-34" r="76"/><circle cx="150" cy="-6" r="62"/><rect x="-10" y="0" width="170" height="58" rx="29"/></g>`;
const fir = (x, y, k, color = '#1f7a4d') =>
  `<g transform="translate(${x} ${y}) scale(${k})"><rect x="-9" y="-30" width="18" height="34" fill="#74492a"/>${[0, 1, 2].map((i) => `<path d="M0 ${-210 + i * 52} L${50 + i * 16} ${-104 + i * 40} L${-50 - i * 16} ${-104 + i * 40} Z" fill="${color}"/>`).join('')}</g>`;

/** A drawn person on a transparent background, 480 x 1160. */
export const drawPerson = ({skin = '#f1c7a3', hair = '#4b2e1e', long = false, shirt = '#ff4f5e', trousers = '#2f4b7c', hat, waves = false}) => {
  const arm = (side, up) =>
    `<g transform="translate(${240 + side * 92} 400)"><path d="M0 0 ${up ? `C${side * 60} -30 ${side * 96} -110 ${side * 104} -210` : `C${side * 40} 60 ${side * 56} 160 ${side * 48} 260`}" fill="none" stroke="${skin}" stroke-width="52" stroke-linecap="round"/><path d="M${side * -6} -4 ${up ? `C${side * 40} -22 ${side * 66} -56 ${side * 80} -96` : `C${side * 28} 36 ${side * 40} 70 ${side * 46} 116`}" fill="none" stroke="${shirt}" stroke-width="70" stroke-linecap="round"/></g>`;
  return svg(
    480,
    1160,
    `
    ${long ? `<path d="M128 190 C112 330 120 400 150 420 L330 420 C360 400 368 330 352 190 Z" fill="${hair}"/>` : ''}
    <path d="M160 640 L152 1080 L228 1080 L240 760 L252 1080 L328 1080 L320 640 Z" fill="${trousers}" stroke="${trousers}" stroke-width="16" stroke-linejoin="round"/>
    <path d="M136 1132 C136 1090 170 1074 232 1080 L232 1132 Z M344 1132 C344 1090 310 1074 248 1080 L248 1132 Z" fill="#fff" stroke="#d7dee6" stroke-width="6"/>
    ${arm(-1, waves)}${arm(1, !waves)}
    <path d="M140 400 C146 356 184 342 240 342 C296 342 334 356 340 400 L334 690 L146 690 Z" fill="${shirt}"/>
    <rect x="208" y="290" width="64" height="80" rx="30" fill="${skin}"/>
    <circle cx="240" cy="200" r="116" fill="${skin}"/>
    <path d="M122 206 C108 90 176 56 240 56 C304 56 372 90 358 206 C340 160 300 132 262 134 C214 148 160 150 122 206 Z" fill="${hair}"/>
    <circle cx="200" cy="208" r="13" fill="#26313f"/><circle cx="280" cy="208" r="13" fill="#26313f"/>
    <path d="M196 250 C214 282 266 282 284 250 Z" fill="#fff" stroke="#b5483a" stroke-width="6" stroke-linejoin="round"/>
    <circle cx="166" cy="246" r="19" fill="#ff8d7a" opacity="0.4"/><circle cx="314" cy="246" r="19" fill="#ff8d7a" opacity="0.4"/>
    ${hat ? `<path d="M122 134 C122 22 358 22 358 134 Z" fill="${hat}"/><path d="M96 138 C96 118 384 118 384 138 C384 156 96 156 96 138 Z" fill="${hat}"/>` : ''}`,
  );
};
export const PEOPLE = {
  mia: {hair: '#e2a64a', long: true, shirt: '#ffd23f', trousers: '#2f4b7c', waves: true},
  ben: {skin: '#8d5a3a', hair: '#1f1713', shirt: '#12b5cb', trousers: '#5b6470'},
  zoe: {skin: '#e8b48c', hair: '#7a2f1d', long: true, shirt: '#ff4f5e', trousers: '#f4efe6', waves: true},
  leo: {skin: '#f3cfb0', hair: '#5a3b22', shirt: '#7b61ff', trousers: '#37404d', hat: '#f4efe6'},
};
const inside = (picture) => picture.toString().replace(/^<svg[^>]*>|<\/svg>$/g, '');
const people = (names, x, y, k) =>
  names.map((name, i) => `<g transform="translate(${x + i * 330 * k} ${y}) scale(${k})">${inside(drawPerson(PEOPLE[name]))}</g>`).join('');

/** Drawn places. Every one is a function of its size, so that there are upright and wide "photos". */
export const VIEWS = {
  beach: (
    w,
    h,
  ) => `${sky('a', '#35b9f1', '#bdeefb')}<rect width="${w}" height="${h}" fill="url(#a)"/><circle cx="${w * 0.78}" cy="${h * 0.16}" r="${h * 0.07}" fill="#fff6c2"/>${cloud(w * 0.12, h * 0.17, h / 1600)}
    <rect y="${h * 0.46}" width="${w}" height="${h * 0.3}" fill="#14a7c4"/>${[0, 1, 2, 3].map((i) => `<rect x="${w * (0.08 + i * 0.22)}" y="${h * (0.5 + (i % 3) * 0.05)}" width="${w * 0.16}" height="${h * 0.006}" rx="6" fill="#fff" opacity="0.7"/>`).join('')}
    <path d="M0 ${h * 0.7} C${w * 0.3} ${h * 0.64} ${w * 0.6} ${h * 0.76} ${w} ${h * 0.68} V${h} H0 Z" fill="#fff"/><path d="M0 ${h * 0.72} C${w * 0.3} ${h * 0.66} ${w * 0.6} ${h * 0.78} ${w} ${h * 0.7} V${h} H0 Z" fill="#ffe1a0"/>`,
  mountains: (w, h) => `${sky('a', '#5aa9e6', '#e3f4ff')}<rect width="${w}" height="${h}" fill="url(#a)"/>${cloud(w * 0.6, h * 0.14, h / 1900)}
    ${[
      [0.24, 0.24, 0.34],
      [0.76, 0.28, 0.34],
      [0.5, 0.13, 0.42],
    ]
      .map(
        ([x, y, s], i) =>
          `<path d="M${w * (x - s)} ${h * 0.66} L${w * x} ${h * y} L${w * (x + s)} ${h * 0.66} Z" fill="${['#7f93ad', '#8a9db5', '#9aabc0'][i]}"/><path d="M${w * (x - s * 0.24)} ${h * (y + (0.66 - y) * 0.24)} L${w * x} ${h * y} L${w * (x + s * 0.24)} ${h * (y + (0.66 - y) * 0.24)} L${w * (x + s * 0.1)} ${h * (y + (0.66 - y) * 0.19)} L${w * x} ${h * (y + (0.66 - y) * 0.29)} L${w * (x - s * 0.11)} ${h * (y + (0.66 - y) * 0.18)} Z" fill="#fff"/>`,
      )
      .join('')}
    <rect y="${h * 0.63}" width="${w}" height="${h * 0.12}" fill="#3aa0c9"/>${hill(w, h, h * 0.75, h * 0.014, 1, '#5fb35f')}${[0.06, 0.17, 0.86, 0.95].map((x, i) => fir(w * x, h * (0.79 + (i % 2) * 0.03), h / 1500)).join('')}`,
  city: (w, h) => {
    const rnd = random(5);
    const houses = Array.from({length: 11}, (_, i) => {
      const [bw, bh] = [w / 9.5, h * (0.2 + rnd() * 0.32)];
      const x = (i * w) / 10.4 - w * 0.02;
      const windows = Array.from({length: Math.floor(bh / (h * 0.045))}, (_r, r) =>
        [0.2, 0.55]
          .map((c) =>
            rnd() < 0.62
              ? `<rect x="${x + bw * c}" y="${h * 0.74 - bh + h * 0.02 + r * h * 0.045}" width="${bw * 0.24}" height="${h * 0.022}" fill="#ffe08a"/>`
              : '',
          )
          .join(''),
      ).join('');
      return `<rect x="${x}" y="${h * 0.74 - bh}" width="${bw}" height="${bh}" fill="${['#2a3563', '#34407a', '#232c55'][i % 3]}"/>${windows}`;
    });
    return `${sky('a', '#141b41', '#5a3d8a', '#ff8a6b')}<rect width="${w}" height="${h}" fill="url(#a)"/>${Array.from({length: 40}, () => `<circle cx="${rnd() * w}" cy="${rnd() * h * 0.3}" r="${1.5 + rnd() * 3}" fill="#fff"/>`).join('')}<circle cx="${w * 0.24}" cy="${h * 0.14}" r="${h * 0.045}" fill="#fff4d0"/>
      ${houses.join('')}<rect y="${h * 0.74}" width="${w}" height="${h * 0.26}" fill="#3b3f63"/><path d="M0 ${h * 0.9} H${w}" stroke="#ffe08a" stroke-width="${h * 0.008}" stroke-dasharray="${w * 0.07} ${w * 0.05}"/>`;
  },
  sunset: (
    w,
    h,
  ) => `${sky('a', '#3b2a72', '#ff5f6d', '#ffc371')}<rect width="${w}" height="${h}" fill="url(#a)"/><circle cx="${w / 2}" cy="${h * 0.56}" r="${Math.min(w, h) * 0.17}" fill="#fff0b0"/>
    <rect y="${h * 0.6}" width="${w}" height="${h * 0.4}" fill="#5b2f6f"/>${Array.from({length: 9}, (_, i) => `<rect x="${w / 2 - (w * (0.16 - i * 0.008)) / 1}" y="${h * (0.615 + i * 0.03)}" width="${w * (0.32 - i * 0.016)}" height="${h * 0.011}" rx="8" fill="#ffc371" opacity="${0.95 - i * 0.08}"/>`).join('')}
    <path d="M${w * 0.7} ${h * 0.72} l${w * 0.16} 0 l${-w * 0.035} ${h * 0.03} l${-w * 0.09} 0 Z M${w * 0.77} ${h * 0.71} l0 ${-h * 0.12} l${w * 0.06} ${h * 0.11} Z" fill="#2a1638"/>`,
  balloons: (
    w,
    h,
  ) => `${sky('a', '#7ed0ff', '#ffe9c9')}<rect width="${w}" height="${h}" fill="url(#a)"/>${hill(w, h, h * 0.78, h * 0.03, 2, '#d9a066')}${hill(w, h, h * 0.86, h * 0.02, 4, '#c18246')}
    ${[
      [0.3, 0.3, 1.25, '#ff4f5e'],
      [0.72, 0.2, 0.85, '#ffd23f'],
      [0.68, 0.54, 0.62, '#12b5cb'],
      [0.14, 0.58, 0.5, '#7b61ff'],
    ]
      .map(
        ([x, y, k, c]) =>
          `<g transform="translate(${w * x} ${h * y}) scale(${(k * Math.min(w, h)) / 1100})"><path d="M0 -190 C130 -190 170 -70 120 10 C90 60 50 100 34 130 H-34 C-50 100 -90 60 -120 10 C-170 -70 -130 -190 0 -190 Z" fill="${c}"/><path d="M0 -190 C50 -190 66 -70 48 10 C36 60 20 100 14 130 H-14 C-20 100 -36 60 -48 10 C-66 -70 -50 -190 0 -190 Z" fill="#fff" opacity="0.55"/><path d="M-30 134 L-24 176 M30 134 L24 176" stroke="#74492a" stroke-width="5"/><rect x="-28" y="174" width="56" height="40" rx="8" fill="#74492a"/></g>`,
      )
      .join('')}`,
  camp: (
    w,
    h,
  ) => `${sky('a', '#0c1f3f', '#2c5a6e')}<rect width="${w}" height="${h}" fill="url(#a)"/><circle cx="${w * 0.8}" cy="${h * 0.13}" r="${h * 0.05}" fill="#fdf6d8"/>${hill(w, h, h * 0.62, h * 0.05, 3, '#173a45')}${hill(w, h, h * 0.76, h * 0.012, 5, '#1f5a48')}
    ${[0.07, 0.2, 0.9].map((x, i) => fir(w * x, h * 0.8, (h / 1300) * (1 + (i % 2) * 0.3), '#0f3d33')).join('')}<path d="M${w * 0.34} ${h * 0.84} L${w * 0.56} ${h * 0.6} L${w * 0.8} ${h * 0.84} Z" fill="#ff8a3d"/><path d="M${w * 0.5} ${h * 0.84} L${w * 0.56} ${h * 0.6} L${w * 0.64} ${h * 0.84} Z" fill="#ffe08a"/>
    <path d="M${w * 0.2} ${h * 0.87} C${w * 0.17} ${h * 0.8} ${w * 0.23} ${h * 0.79} ${w * 0.22} ${h * 0.74} C${w * 0.28} ${h * 0.79} ${w * 0.29} ${h * 0.84} ${w * 0.26} ${h * 0.87} Z" fill="#ffb03b"/>`,
};

/** A drawn "photo": a place, with people if there are any. */
export const drawPhoto = (view, w, h, names = [], x = 0.5) => {
  const k = (h * 0.46) / 1160;
  const width = (330 * (names.length - 1) + 480) * k;
  return svg(w, h, VIEWS[view](w, h) + (names.length ? people(names, w * x - width / 2, h * 0.5, k) : ''));
};
