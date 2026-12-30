// Line drawings of the dome made at build time from the same geometry as the 3D (no three.js).
import { domeFaces, type FaceType, type Vec3 } from './dome/geometry';

export interface Facet {
  index: number;
  type: FaceType;
  ring: number;
  /** Corners, in sphere radii: x to the right, y down the page, the ground at y = 0. */
  points: [number, number][];
  /** 0 in shade, 1 in half light, 2 in the light. */
  tone: 0 | 1 | 2;
}

const LIGHT: Vec3 = (() => {
  const v: Vec3 = [-0.62, 1, 0.55];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
})();

/** `turn` rotates the dome about its axis (radians). 0.239 brings a mirror plane, and the door, to the front. */
export function facets(view: 'front' | 'top', turn = 0.239): Facet[] {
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
      return {
        index,
        type: f.type,
        ring: f.ring,
        points: v.map(([x, y, z]) => (view === 'front' ? [x, -y] : [x, z]) as [number, number]),
        tone: (light > 0.72 ? 2 : light > 0.3 ? 1 : 0) as 0 | 1 | 2,
        faces: view === 'front' ? n[2] > 1e-6 : true,
      };
    })
    .filter((f) => f.faces)
    .map(({ faces, ...f }) => f);
}

/** SVG path of a facet, scaled. */
export const path = (f: Facet, scale: number) => `M${f.points.map((p) => p.map((v) => +(v * scale).toFixed(2)).join(' ')).join('L')}Z`;
