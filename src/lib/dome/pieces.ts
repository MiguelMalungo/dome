// Builds one timber frame and one cover panel per face, in the face's own plane:
// x runs along the base edge, y points at the apex, z points out of the dome.
// Plain arrays only, so the same pieces also feed the Blender renders (scripts/photos/blender/export-pieces.mjs).
import { CENTRE, domeFaces, type FaceType, type Vec3 } from './geometry';

export interface Mesh {
  position: number[];
  normal: number[];
  uv: number[];
  index: number[];
  /** Frames: 1 on the steel bolts. Panels: 1 on the inside face. */
  part: number[];
  /** Tint per vertex, so every beam is its own piece of timber. */
  tint: number[];
  /** Three numbers per vertex that reach 0 or 1 exactly on the outline of its face: where ink lines go. */
  edge: number[];
}
export interface PieceData {
  index: number;
  type: FaceType;
  ring: number;
  /** The face's corners in dome space. */
  corners: [Vec3, Vec3, Vec3];
  /** Column-major 4 × 4 matrix from the face's plane to dome space. */
  rest: number[];
  normal: Vec3;
  centroid: Vec3;
  /** Corners in the face's plane: base left, base right, apex. */
  outline: [number, number][];
  inradius: number;
  frame: Mesh;
  panel: Mesh;
  /** The same cover as a stretched membrane, for the fabric. */
  cloth: Mesh;
}

export const DEPTH = 0.046; // frame depth in sphere radii (≈ 14 cm on the D’OME 6)
export const MEMBER = 0.022; // frame member width (≈ 7 cm)
export const GAP = 0.0012; // hairline between neighbouring frames
const TAPER = 0.0046; // the sides lean in so neighbours meet flush at the dome's angle
const CHAMFER = 0.0022;
export const PANEL = 0.011; // cover thickness
const SEAT = 0.0008; // the cover sits this far off the frame
/** Turning a panel over about its upright axis maps height z to FLIP_Z - z, so both faces land in the same plane. */
export const FLIP_Z = PANEL + 2 * SEAT;
const PANEL_GAP = 0.0022;
const BULGE = 0.02;

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(...a);
  return [a[0] / l, a[1] / l, a[2] / l];
};
const noise = (i: number, k: number) => {
  const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const empty = (): Mesh => ({ position: [], normal: [], uv: [], index: [], part: [], tint: [], edge: [] });
const QUAD_EDGE = [[0, 0, 0.5], [0, 1, 0.5], [1, 1, 0.5], [1, 0, 0.5]];
const TRI_EDGE = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const NO_EDGE = [0.5, 0.5, 0.5];

/** Adds a flat quad (a, b, c, d counter-clockwise from outside). */
function quad(m: Mesh, p: Vec3[], uv: [number, number][], part: number, tint: number, lines = false) {
  const n = unit(cross(sub(p[1], p[0]), sub(p[3] ?? p[2], p[0])));
  const base = m.position.length / 3;
  p.forEach((q, i) => {
    m.position.push(...q);
    m.normal.push(...n);
    m.uv.push(...uv[i]);
    m.part.push(part);
    m.tint.push(tint);
    m.edge.push(...(lines ? (p.length === 4 ? QUAD_EDGE : TRI_EDGE)[i] : NO_EDGE));
  });
  m.index.push(base, base + 1, base + 2);
  if (p.length === 4) m.index.push(base, base + 2, base + 3);
}

/** Three mitred beams with softened edges and two bolts each. */
function frameMesh(tri: [number, number][], r: number, seed: number, bolts: boolean): Mesh {
  const m = empty();
  const at = (i: number, inset: number, z: number): Vec3 => {
    const k = 1 - inset / r; // lines parallel to the sides move along the bisectors, so scaling is exact
    return [tri[i][0] * k, tri[i][1] * k, z];
  };
  // Cross-section of a beam, walking around it: [inset from the edge, height].
  const c = CHAMFER;
  const section: [number, number][] = [
    [GAP + c, 0],
    [GAP, -c],
    [GAP + TAPER, -DEPTH + c],
    [GAP + TAPER + c, -DEPTH],
    [GAP + MEMBER - c, -DEPTH],
    [GAP + MEMBER, -DEPTH + c],
    [GAP + MEMBER, -c],
    [GAP + MEMBER - c, 0],
  ];
  for (let e = 0; e < 3; e++) {
    const i = e;
    const j = (e + 1) % 3;
    const dir = unit([tri[j][0] - tri[i][0], tri[j][1] - tri[i][1], 0]);
    const along = (p: Vec3) => dot(p, dir) + noise(seed, e) * 3;
    const tint = 0.86 + noise(seed, e + 5) * 0.24;
    let v = noise(seed, e + 9) * 3;
    for (let s = 0; s < section.length; s++) {
      const [d0, z0] = section[s];
      const [d1, z1] = section[(s + 1) % section.length];
      const w = Math.hypot(d1 - d0, z1 - z0);
      const p = [at(i, d0, z0), at(i, d1, z1), at(j, d1, z1), at(j, d0, z0)];
      quad(m, p, [[along(p[0]), v], [along(p[1]), v + w], [along(p[2]), v + w], [along(p[3]), v]], 0, tint, w > CHAMFER * 1.5);
      v += w;
    }
    if (!bolts) continue;
    // Bolt heads on the inside wall, where neighbouring frames are fixed to each other.
    const inward: Vec3 = [-dir[1], dir[0], 0];
    const a = at(i, GAP + MEMBER, -DEPTH / 2);
    const b = at(j, GAP + MEMBER, -DEPTH / 2);
    for (const t of [0.27, 0.73]) {
      const o: Vec3 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -DEPTH / 2];
      disc(m, o, inward, dir, 0.0088, 0.0014, 12);
      disc(m, [o[0] + inward[0] * 0.0014, o[1] + inward[1] * 0.0014, o[2]], inward, dir, 0.0052, 0.004, 6);
    }
  }
  return m;
}

/** A short prism standing on a wall: washers and hex heads. */
function disc(m: Mesh, o: Vec3, up: Vec3, x: Vec3, radius: number, height: number, sides: number) {
  const y = cross(up, x);
  const ring = (h: number, k: number): Vec3 => {
    const t = (k / sides) * Math.PI * 2;
    const c = Math.cos(t) * radius;
    const s = Math.sin(t) * radius;
    return [0, 1, 2].map((i) => o[i] + x[i] * c + y[i] * s + up[i] * h) as Vec3;
  };
  const flat: [number, number][] = [[0, 0], [0, 0], [0, 0], [0, 0]];
  const top: Vec3 = [o[0] + up[0] * height, o[1] + up[1] * height, o[2] + up[2] * height];
  for (let k = 0; k < sides; k++) {
    quad(m, [ring(0, k), ring(0, k + 1), ring(height, k + 1), ring(height, k)], flat, 1, 1);
    quad(m, [top, ring(height, k), ring(height, k + 1)], flat.slice(0, 3), 1, 1);
  }
}

/** A flat panel with a softened edge. `level` turns the texture so its rows run level with the ground. */
function panelMesh(tri: [number, number][], r: number, level: number, seed: number): Mesh {
  const m = empty();
  const cos = Math.cos(level);
  const sin = Math.sin(level);
  const shift: [number, number] = [noise(seed, 21), noise(seed, 22)];
  const uv = (p: Vec3): [number, number] => [p[0] * cos + p[1] * sin + shift[0], -p[0] * sin + p[1] * cos + shift[1]];
  const at = (i: number, inset: number, z: number): Vec3 => [tri[i][0] * (1 - inset / r), tri[i][1] * (1 - inset / r), z];
  const tint = 0.9 + noise(seed, 23) * 0.18;
  const c = 0.0026;
  const z0 = SEAT;
  const z1 = z0 + PANEL;
  const face = (inset: number, z: number, flip: boolean, part: number) => {
    const p = [at(0, inset, z), at(1, inset, z), at(2, inset, z)];
    if (flip) p.reverse();
    quad(m, p, p.map(uv), part, tint, true);
  };
  face(PANEL_GAP + c, z1, false, 0);
  face(PANEL_GAP, z0, true, 1);
  for (let e = 0; e < 3; e++) {
    const i = e;
    const j = (e + 1) % 3;
    for (const [d0, h0, d1, h1] of [
      [PANEL_GAP, z0, PANEL_GAP, z1 - c],
      [PANEL_GAP, z1 - c, PANEL_GAP + c, z1],
    ]) {
      const p = [at(i, d0, h0), at(j, d0, h0), at(j, d1, h1), at(i, d1, h1)];
      quad(m, p, p.map(uv), 0, tint * 0.8);
    }
  }
  return m;
}

/** The membrane: a triangle that swells a little between the timbers. */
function clothMesh(tri: [number, number][], r: number, level: number, seed: number, n = 7): Mesh {
  const m = empty();
  const cos = Math.cos(level);
  const sin = Math.sin(level);
  const k = 1 - (PANEL_GAP * 0.4) / r;
  const height = (a: number, b: number, c: number) => 0.004 + BULGE * Math.pow(27 * a * b * c, 0.8);
  const point = (a: number, b: number, c: number): Vec3 => [
    (tri[0][0] * a + tri[1][0] * b + tri[2][0] * c) * k,
    (tri[0][1] * a + tri[1][1] * b + tri[2][1] * c) * k,
    height(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)),
  ];
  const id = new Map<string, number>();
  const tint = 0.97 + noise(seed, 31) * 0.05;
  const e = 0.02;
  for (let i = 0; i <= n; i++)
    for (let j = 0; j <= n - i; j++) {
      const a = i / n;
      const b = j / n;
      const c = 1 - a - b;
      const p = point(a, b, c);
      // Slope of the surface by finite differences, nudged inside so the edges stay smooth.
      const [sa, sb] = [Math.min(Math.max(a, e), 1 - 2 * e), Math.min(Math.max(b, e), 1 - 2 * e)];
      const sc = Math.max(1 - sa - sb, e);
      const o = point(sa, sb, sc);
      const nrm = unit(cross(sub(point(sa + 1e-3, sb, sc - 1e-3), o), sub(point(sa, sb + 1e-3, sc - 1e-3), o)));
      id.set(`${i},${j}`, m.position.length / 3);
      m.position.push(...p);
      m.normal.push(...(nrm[2] < 0 ? nrm.map((x) => -x) : nrm));
      m.uv.push(p[0] * cos + p[1] * sin, -p[0] * sin + p[1] * cos);
      m.part.push(0);
      m.tint.push(tint);
      m.edge.push(a, b, c);
    }
  const g = (i: number, j: number) => id.get(`${i},${j}`)!;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n - i; j++) {
      m.index.push(g(i, j), g(i + 1, j), g(i, j + 1));
      if (i + j < n - 1) m.index.push(g(i + 1, j), g(i + 1, j + 1), g(i, j + 1));
    }
  return m;
}

/** `bolts` adds the steel fixings: for renders, too fine to matter in the browser. */
export function buildPieces({ bolts = false } = {}): PieceData[] {
  return domeFaces().map((f, index) => {
    const [p0, p1, p2] = f.v;
    const dist = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));
    const len = [dist(p0, p1), dist(p1, p2), dist(p2, p0)];
    // The base edge is the odd one out: the shortest side on an A, the longest on a B.
    const order = [0, 1, 2].sort((a, b) => len[a] - len[b]);
    const e = f.type === 'A' ? order[0] : order[2];
    let a = f.v[e];
    let b = f.v[(e + 1) % 3];
    const apex = f.v[(e + 2) % 3];
    const per = len[0] + len[1] + len[2];
    const centroid = [0, 1, 2].map((k) => (p0[k] + p1[k] + p2[k]) / 3) as Vec3;
    const incentre = [0, 1, 2].map((k) => (p0[k] * len[1] + p1[k] * len[2] + p2[k] * len[0]) / per) as Vec3;
    let normal = unit(cross(sub(p1, p0), sub(p2, p0)));
    if (dot(normal, sub(centroid, [0, CENTRE, 0])) < 0) normal = normal.map((x) => -x) as Vec3;
    let u = unit(sub(b, a));
    let w = cross(normal, u);
    if (dot(w, sub(apex, incentre)) < 0) {
      [a, b] = [b, a];
      u = unit(sub(b, a));
      w = cross(normal, u);
    }
    const flat = (p: Vec3): [number, number] => [dot(sub(p, incentre), u), dot(sub(p, incentre), w)];
    const outline: [number, number][] = [flat(a), flat(b), flat(apex)];
    const inradius = Math.hypot(...cross(sub(p1, p0), sub(p2, p0))) / per;
    const horizontal = cross([0, 1, 0], normal);
    const level = Math.hypot(...horizontal) > 0.02 ? Math.atan2(dot(horizontal, w), dot(horizontal, u)) : 0;
    return {
      index,
      type: f.type,
      ring: f.ring,
      corners: [a, b, apex],
      rest: [...u, 0, ...w, 0, ...normal, 0, ...incentre, 1],
      normal,
      centroid,
      outline,
      inradius,
      frame: frameMesh(outline, inradius, index, bolts),
      panel: panelMesh(outline, inradius, level, index),
      cloth: clothMesh(outline, inradius, level, index),
    };
  });
}
