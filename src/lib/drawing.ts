// Line drawings of the dome made at build time from the same geometry as the 3D (no three.js).
import { models } from '../config';
import { domeFaces, inPentagon, type FaceType, type Vec3 } from './dome/geometry';
import { GAP, MEMBER } from './dome/pieces';

export interface Facet {
  index: number;
  type: FaceType;
  ring: number;
  /** Part of a pentagon window, where a dome has those. */
  pentagon: boolean;
  /** Corners, in sphere radii: x to the right, y down the page, the ground at y = 0. */
  points: [number, number][];
  /** The middle of its inscribed circle, and that circle's true radius: a frame of even width is measured from here. */
  centre: [number, number];
  inradius: number;
  /** How squarely it faces the reader: 1 flat on the page, 0 edge on. */
  facing: number;
  /** 0 in shade, 1 in half light, 2 in the light. */
  tone: 0 | 1 | 2;
}

const LIGHT: Vec3 = (() => {
  const v: Vec3 = [-0.62, 1, 0.55];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

const DOOR = 0.239; // where the door is, in radians from the middle of the photos
/**
 * `turn` rotates the dome about its axis (radians). As a rule a mirror plane, and the door, come to the front; at 0 the
 * dome stands as in the photos.
 * `back` is the far side, seen from the front through an open structure.
 */
export function facets(view: 'front' | 'back' | 'top', turn = DOOR): Facet[] {
  const [c, s] = [Math.cos(-turn), Math.sin(-turn)];
  return domeFaces()
    .map((f, index) => {
      const v = f.v.map(([x, y, z]) => [x * c + z * s, y, z * c - x * s] as Vec3);
      const [a, b, d] = v;
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
      let n: Vec3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const mid = [0, 1, 2].map((k) => (a[k] + b[k] + d[k]) / 3);
      const l = Math.hypot(...n) * (n[0] * mid[0] + n[1] * (mid[1] - 0.18) + n[2] * mid[2] < 0 ? -1 : 1);
      n = [n[0] / l, n[1] / l, n[2] / l];
      const light = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2];
      const flat = ([x, y, z]: Vec3) => (view === 'top' ? [x, z] : [x, -y]) as [number, number];
      // Each corner weighs as much as the side across from it.
      const side = [0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((i) => v[(k + 1) % 3][i] - v[(k + 2) % 3][i])));
      const around = side[0] + side[1] + side[2];
      const area = Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
      return {
        index,
        type: f.type,
        ring: f.ring,
        pentagon: inPentagon(f.v),
        points: v.map(flat),
        centre: flat([0, 1, 2].map((i) => (a[i] * side[0] + b[i] * side[1] + d[i] * side[2]) / around) as Vec3),
        inradius: area / around,
        facing: Math.abs(n[view === 'top' ? 1 : 2]),
        tone: (light > 0.72 ? 2 : light > 0.3 ? 1 : 0) as 0 | 1 | 2,
        faces: view === 'front' ? n[2] > 1e-6 : view === 'back' ? n[2] < -1e-6 : true,
      };
    })
    .filter((f) => f.faces)
    .map(({ faces, ...f }) => f);
}

const line = (points: [number, number][], scale: number) => `M${points.map((p) => p.map((v) => +(v * scale).toFixed(2)).join(' ')).join('L')}Z`;
/** The facet drawn in from its sides by `inset` sphere radii. */
const inner = (f: Facet, inset: number) =>
  f.points.map(([x, y]) => [f.centre[0] + (x - f.centre[0]) * (1 - inset / f.inradius), f.centre[1] + (y - f.centre[1]) * (1 - inset / f.inradius)] as [number, number]);

/** The outside line of the dome seen from the front, open at the ground. */
export function outline(scale: number, turn = DOOR) {
  const pts = facets('front', turn).flatMap((f) => f.points).sort((a, b) => a[0] - b[0] || b[1] - a[1]);
  const top: [number, number][] = [];
  for (const p of pts) {
    const turnsIn = () => {
      const [a, b] = [top[top.length - 2], top[top.length - 1]];
      return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) <= 1e-9;
    };
    while (top.length > 1 && turnsIn()) top.pop();
    top.push(p);
  }
  return line([[top[0][0], 0], ...top, [top[top.length - 1][0], 0]], scale).slice(0, -1);
}

/** SVG path of a facet, scaled. */
export const path = (f: Facet, scale: number) => line(f.points, scale);
/** Its timber frame, as wide as in the 3D: a triangle with a hole, for fill-rule evenodd. */
export const frame = (f: Facet, scale: number) => line(f.points, scale) + line(inner(f, GAP + MEMBER), scale);
/** Two bolt heads on the inside of each of its beams, where the 3D has them. */
export const bolts = (f: Facet, scale: number) => {
  const [on, off] = [inner(f, GAP + MEMBER), inner(f, GAP + MEMBER + 0.0062)];
  const between = (p: [number, number][], i: number, t: number) => [0, 1].map((k) => +((p[i][k] + (p[(i + 1) % 3][k] - p[i][k]) * t) * scale).toFixed(1)).join(' ');
  return [0, 1, 2].flatMap((i) => [0.27, 0.73].map((t) => `M${between(on, i, t)}L${between(off, i, t)}`)).join('');
};

/** Where the dome meets the ground, seen from above: a polygon in sphere radii, once round. */
export const rim = (() => {
  const pts = new Map<string, [number, number]>();
  for (const f of facets('top')) if (f.ring === 1) for (const [x, y] of f.points) if (Math.hypot(x, y) > 0.975 && Math.hypot(x, y) < 0.99) pts.set(`${x.toFixed(3)},${y.toFixed(3)}`, [x, y]);
  return [...pts.values()].sort((a, b) => Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0]));
})();
/** How wide the door is, in metres. */
export const DOORWAY = 0.9;
/** The outside wall in plan, open where the door is, and how far the door sits from the middle. In metres; the door is at the bottom. */
export function wall(radius: number) {
  const pts = rim.map(([x, y]) => [x * radius, y * radius]);
  const at = (x: number) => {
    for (let i = 0; i < pts.length; i++) {
      const [a, b] = [pts[i], pts[(i + 1) % pts.length]];
      if (a[1] > 0 && b[1] > 0 && (a[0] - x) * (b[0] - x) <= 0) return a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
    }
    return radius;
  };
  const from = (p: number[]) => (Math.PI / 2 - Math.atan2(p[1], p[0]) + 2 * Math.PI) % (2 * Math.PI); // right of the door first, once round
  const rest = pts.filter(([x, y]) => y < 0 || Math.abs(x) > DOORWAY / 2).sort((a, b) => from(a) - from(b));
  const y = at(-DOORWAY / 2);
  return { wall: `M${[[DOORWAY / 2, at(DOORWAY / 2)], ...rest, [-DOORWAY / 2, y]].map((p) => p.map((v) => v.toFixed(3)).join(' ')).join('L')}`, y };
}

/** A panel A of the D’OME 6, upright on its short side, in metres. */
export const PANEL_A = (() => {
  const [side, base] = models.find((m) => m.id === '6')!.a;
  return { base, height: Math.sqrt(side ** 2 - (base / 2) ** 2) };
})();
