// The world under the trip: distances, paths between stops and the drawn map. The shapes of countries come with the project, nothing is downloaded.
import {random} from 'remotion';
import {geoArea, geoBounds, geoInterpolate, geoMercator, geoPath, type GeoProjection} from 'd3-geo';
import {feature} from 'topojson-client';
import detailed from 'world-atlas/countries-10m.json';
import simple from 'world-atlas/countries-50m.json';
import type {Stop} from './base';

type Point = [number, number]; // longitude, latitude
export type Path = (t: number) => Point;
export type MapColors = {sea?: string; sea2?: string; land?: string; night?: boolean};
const EARTH = 6371;
const RAD = Math.PI / 180;
const wrap = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/** Kilometres between two places [latitude, longitude]. */
export const distance = (a: Point, b: Point) => EARTH * Math.hypot(wrap(b[1] - a[1]) * RAD * Math.cos(((a[0] + b[0]) / 2) * RAD), (b[0] - a[0]) * RAD);

/** The line between two stops. With `via` [latitude, longitude] it bends towards that place, so that a ship does not cross land. */
export const pathBetween = (a: Stop, b: Stop): Path => {
  const from: Point = [a.gps[1], a.gps[0]];
  if (!b.via) return geoInterpolate(from, [b.gps[1], b.gps[0]]);
  const to: Point = [from[0] + wrap(b.gps[1] - from[0]), b.gps[0]];
  const bend: Point = [from[0] + wrap(b.via[1] - from[0]), b.via[0]];
  return (t) => [0, 1].map((x) => (1 - t) ** 2 * from[x] + 2 * t * (1 - t) * bend[x] + t * t * to[x]) as Point;
};
export const pathLength = (path: Path) => {
  let sum = 0;
  for (let i = 0; i < 24; i++) {
    const [[x, y], [p, q]] = [path(i / 24), path((i + 1) / 24)];
    sum += distance([y, x], [q, p]);
  }
  return sum;
};

/** Mercator map with a place in the middle. It turns the globe, so trips over the Pacific work too. */
export const projectionAt = ([lon, lat]: Point, scale: number, middle: Point): GeoProjection =>
  geoMercator().rotate([-lon, 0]).center([0, lat]).scale(scale).translate(middle);

/** Points of a path on the screen as an SVG path. */
export const drawPath = (projection: GeoProjection, path: Path, from = 0, to = 1, steps = 50) =>
  Array.from({length: steps}, (_, i) => projection(path(from + ((to - from) * i) / (steps - 1)))!)
    .map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`)
    .join(' ');

type Country = {shape: any; bounds: [Point, Point]};
// every island is one shape; tiny ones that collapsed into a line would colour the whole world
const countries = (topology: any): Country[] =>
  (feature(topology, topology.objects.countries) as any).features
    .flatMap((f: any) =>
      f.geometry.type === 'MultiPolygon'
        ? f.geometry.coordinates.map((c: any) => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: c}, properties: {}}))
        : [f],
    )
    .filter((f: any) => geoArea(f) < 6)
    .map((f: any) => ({shape: f, bounds: geoBounds(f)}));
const loaded: Record<string, Country[]> = {};

/**
 * Small drawings spread over the map. They keep their place when the camera moves, and new ones fade in between them when it comes closer.
 * step: distance on the screen in pixels, it grows up to twice as much before the next ones appear.
 */
const scatter = (projection: GeoProjection, W: number, H: number, step: number, draw: (x: number, y: number, alpha: number, chance: number) => void) => {
  const k = projection.scale();
  const [ox, oy] = projection([0, 0])!;
  const level = Math.floor(Math.log2(k / step));
  const size = k / 2 ** level;
  const fresh = size / step - 1;
  const [cos, sin] = [Math.cos(0.42), Math.sin(0.42)]; // a slightly turned grid does not look like a table
  const corners = [
    [0, 0],
    [W, 0],
    [0, H],
    [W, H],
  ].map(([x, y]) => [((x - ox) * cos + (y - oy) * sin) / size, (-(x - ox) * sin + (y - oy) * cos) / size]);
  const [i0, i1] = [Math.floor(Math.min(...corners.map((c) => c[0]))), Math.ceil(Math.max(...corners.map((c) => c[0])))];
  const [j0, j1] = [Math.floor(Math.min(...corners.map((c) => c[1]))), Math.ceil(Math.max(...corners.map((c) => c[1])))];
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const x = ox + (i * cos - j * sin) * size;
      const y = oy + (i * sin + j * cos) * size;
      if (x < -step || x > W + step || y < -step || y > H + step) continue;
      let [a, b, l] = [i, j, level];
      while (a % 2 === 0 && b % 2 === 0 && l > level - 14) [a, b, l] = [a / 2, b / 2, l - 1];
      draw(x, y, l === level ? fresh : 1, random(`${a},${b},${l}`));
    }
};

const doodle = (c: CanvasRenderingContext2D, x: number, y: number, u: number, chance: number) => {
  c.beginPath();
  if (chance < 0.4) {
    // fir tree
    c.moveTo(x, y - 26 * u);
    c.lineTo(x + 13 * u, y);
    c.lineTo(x - 13 * u, y);
    c.closePath();
    c.fill();
  } else if (chance < 0.72) {
    // round tree
    c.arc(x, y - 14 * u, 11 * u, 0, 7);
    c.fill();
    c.fillRect(x - 1.8 * u, y - 6 * u, 3.6 * u, 9 * u);
  } else {
    // hills
    c.arc(x, y, 17 * u, Math.PI, 0);
    c.moveTo(x + 32 * u, y);
    c.arc(x + 20 * u, y, 12 * u, Math.PI, 0);
    c.stroke();
  }
};

/** Sea with waves, shallow water, land with borders, trees and hills. */
export const drawMap = (c: CanvasRenderingContext2D, projection: GeoProjection, W: number, H: number, u: number, {sea, sea2, land, night}: MapColors = {}) => {
  const k = projection.scale();
  const fine = k > 2600;
  const name = fine ? 'detailed' : 'simple';
  loaded[name] ??= countries(fine ? detailed : simple);
  const [lon, lat] = [-projection.rotate()[0], projection.center()[1]];
  const half = Math.min(180, (W / 2 + 60) / k / RAD);
  const [north, south] = [projection.invert!([W / 2, -60])![1], projection.invert!([W / 2, H + 60])![1]];

  const water = c.createLinearGradient(0, 0, W * 0.4, H);
  water.addColorStop(0, sea ?? (night ? '#123a78' : '#23cbd6'));
  water.addColorStop(1, sea2 ?? (night ? '#050b26' : '#0a5a94'));
  c.fillStyle = water;
  c.fillRect(0, 0, W, H);

  const coast = new Path2D();
  const shape = geoPath(
    geoMercator()
      .rotate(projection.rotate())
      .center(projection.center())
      .scale(k)
      .translate(projection.translate())
      .clipExtent([
        [-80, -80],
        [W + 80, H + 80],
      ]),
    coast as unknown as CanvasRenderingContext2D,
  );
  for (const {
    shape: country,
    bounds: [[x0, y0], [x1, y1]],
  } of loaded[name]) {
    const crosses = x0 > x1; // over the date line
    const near = crosses || Math.abs(wrap((x0 + x1) / 2 - lon)) < half + (x1 - x0) / 2;
    if (near && y1 > Math.min(south, lat) && y0 < Math.max(north, lat)) shape(country);
  }

  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.lineWidth = 5 * u;
  scatter(projection, W, H, 125 * u, (x, y, alpha) => {
    if (c.isPointInPath(coast, x, y)) return;
    c.strokeStyle = `rgba(255,255,255,${0.17 * alpha})`;
    c.beginPath();
    c.arc(x - 22 * u, y, 24 * u, Math.PI * 0.15, Math.PI * 0.85);
    c.arc(x + 22 * u, y, 24 * u, Math.PI * 0.85, Math.PI * 0.15, true);
    c.stroke();
  });
  for (const [width, alpha] of [
    [58, 0.13],
    [30, 0.2],
  ]) {
    c.strokeStyle = `rgba(190,255,246,${alpha})`;
    c.lineWidth = width * u;
    c.stroke(coast);
  }
  c.save();
  c.shadowColor = 'rgba(0,30,60,.45)';
  c.shadowBlur = 20 * u;
  c.shadowOffsetY = 8 * u;
  c.fillStyle = land ?? (night ? '#c9b98f' : '#ffedc2');
  c.fill(coast);
  c.restore();
  c.strokeStyle = 'rgba(120,80,20,.26)';
  c.lineWidth = 3 * u;
  c.stroke(coast);
  scatter(projection, W, H, 100 * u, (x, y, alpha, chance) => {
    const margin = 34 * u;
    if (
      ![
        [0, 0],
        [margin, 0],
        [-margin, 0],
        [0, -margin],
        [0, margin * 0.5],
      ].every(([a, b]) => c.isPointInPath(coast, x + a, y + b))
    )
      return;
    c.fillStyle = `rgba(116,152,70,${(night ? 0.5 : 0.42) * alpha})`;
    c.strokeStyle = `rgba(160,128,70,${0.45 * alpha})`;
    c.lineWidth = 3.5 * u;
    doodle(c, x, y, u, chance);
  });
};
