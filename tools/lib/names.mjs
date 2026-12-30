// Every name an edit list can use. docs/EDITING.md explains them, check-edit.mjs compares edit lists with them.
export const FORMATS = {portrait: [1080, 1920], landscape: [1920, 1080], square: [1080, 1080], feed: [1080, 1350]};
export const COLORS = {main: '#ff4f5e', second: '#ffd23f', third: '#12b5cb', dark: '#0b2447', light: '#fff6e5'};
// length in frames, how many of them come before the beat, sound and its volume in dB
export const TRANSITIONS = {
  whip: [10, 5, 'swish', -13],
  zoom: [10, 5, 'swish', -13],
  spin: [12, 6, 'swish', -12],
  tunnel: [16, 11, 'whoosh', -9],
  dark: [16, 8, null, 0],
  glitch: [9, 4, 'glitch', -18],
  paper: [14, 8, 'paper', -13],
  wave: [18, 10, 'wave', -11],
  flash: [8, 4, 'click', -9],
  black: [10, 5, null, 0],
  dissolve: [14, 7, null, 0],
  circle: [14, 8, 'swishShort', -14],
  cube: [18, 11, 'swishShort', -13],
  stripes: [14, 8, 'swish', -13],
  film: [20, 10, null, 0],
  page: [18, 10, 'paper', -16],
  figure: [10, 9, 'pop', -12],
  smoke: [38, 19, 'breath', -10],
  cut: [0, 0, null, 0],
};
export const DIRECTIONS = ['left', 'right', 'up', 'down', 'in', 'out']; // in and out are for zoom
export const MOVES = ['in', 'out', 'still', 'breathe', 'punch', 'left', 'right', 'up', 'down'];
export const RAMPS = ['even', 'brake', 'launch', 'wave'];
export const TRICKS = ['boomerang', 'stutter', 'freeze', 'reverse'];
export const LAYOUTS = ['rows', 'columns', 'grid', 'big'];
export const STYLES = ['fun', 'film'];
export const TEXT_STYLES = [
  'big',
  'playful',
  'bold',
  'hand',
  'label',
  'place',
  'stamp',
  'message',
  'caption',
  'camera',
  'vhs',
  'emoji',
  'day',
  'bubble',
  'jiggle',
  'wavy',
  'badge',
];
export const SCENERY = ['island', 'beach', 'city', 'mountains', 'countryside'];
// how people travel and the sound of leaving
export const VEHICLES = {
  ship: 'horn',
  ferry: 'horn',
  cruise: 'horn',
  boat: 'horn',
  plane: 'plane',
  flight: 'plane',
  train: 'train',
  bus: 'engine',
  coach: 'engine',
  van: 'engine',
  camper: 'engine',
  motorhome: 'engine',
  car: 'engine',
  taxi: 'engine',
};
export const EXTRAS = ['night', 'fireworks', 'caps', 'late'];
export const CALLS = ['incoming', 'ringing', 'decline', 'ended'];
export const WORDS = ['incoming', 'ended', 'decline', 'accept', 'message', 'nextStop', 'route'];

const keys = (text) => text.split(' ');
export const TOP_KEYS = keys('title format language words style colors pulse filter soundEffects music scenes layers sounds route crew crewHeight');
export const MUSIC_KEYS = keys('file fromScene toScene fromBeat volume fadeIn fadeOut phoneUntil');
export const SOUND_KEYS = keys('sound at shift volume length fadeIn fadeOut');
export const STOP_KEYS = keys('name gps place flag by via scenery');
export const PERSON_KEYS = keys('file name height seat head');
export const TRANSITION_KEYS = keys('type length direction center color sound volume');
export const TEXT_KEYS = keys('text style x y size color rotate at beats sound pulse sub icon arrow side number');
export const LAYER_KEYS = [...TEXT_KEYS, 'fromScene', 'toScene'];
/** What can be said about one shot: which part of it, how fast, which crop. */
export const SHOT_KEYS = keys('from to speed ramp trick span hold center zoom filter still rotate sound');
const ALWAYS = keys('id type media beats seconds exact pulse transition texts sound music silence');
export const SCENE_KEYS = Object.fromEntries(
  Object.entries({
    shot: ['move', 'frame', 'textBehind', 'textY', 'textColor', 'depth', ...SHOT_KEYS],
    montage: ['step'],
    split: keys('layout step color'),
    polaroids: keys('captions step color'),
    sticker: keys('text color color2'),
    wall: keys('move darken speed color'),
    title: keys('text sub subColor color step flyThrough'),
    call: keys('state name sub icon'),
    chat: keys('name sub icon messages'),
    stripes: keys('text icon color textColor'),
    card: keys('rays color color2 move frame'),
    cast: keys('crew keep lines step'),
    map: keys('stops legBeats hold zoom sea sea2 land'),
    travel: keys('leg by jump hold crew heading headingY above names namesAbove next day horn hornVolume jumpers luggage extras sea sea2 land sign'),
    route: keys('crew heading hold closeUp placeSize vehicleSize shifts numbers km sign sea sea2 land'),
    kaleidoscope: ['pattern', 'strength', 'saturation', 'emoji', 'fadeIn', 'fadeOut', ...SHOT_KEYS],
    rewind: ['moments'],
  }).map(([type, more]) => [type, [...ALWAYS, ...more]]),
);
export const TYPES = Object.keys(SCENE_KEYS);
