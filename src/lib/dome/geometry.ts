// The 3V 5/8 geodesic dome, built exactly like scripts/illustrations/geo.py + render.py:
// an icosahedron with a vertex pointing up, each face split 3 × 3, projected onto the unit sphere,
// cut at z = −0.2 (105 faces) with the base ring flattened. Each face is a type A (75) or type B (30)
// structure triangle, classified by its side lengths on the sphere.
// No three.js in here: Astro components also use it at build time (drawings, areas, ring counts).
export type Vec3 = [number, number, number];
export type FaceType = 'A' | 'B';
export interface Face {
  /** Corners in three.js space: y up, unit sphere radius, base ring at y = 0. */
  v: [Vec3, Vec3, Vec3];
  type: FaceType;
  /** Assembly ring, 1 (on the deck) to 5 (the cap). */
  ring: number;
}

/** Height of the sphere centre above the deck, in sphere radii. */
export const CENTRE = 0.18;
/** Sphere radius in metres for a dome with this floor diameter (base radius = 0.985 R). */
export const sphereRadius = (diameter: number) => diameter / 2 / 0.985;

const norm = (p: Vec3): Vec3 => {
  const l = Math.hypot(p[0], p[1], p[2]);
  return [p[0] / l, p[1] / l, p[2] / l];
};

function icosahedron(): { V: Vec3[]; F: [number, number, number][] } {
  const p = (1 + Math.sqrt(5)) / 2;
  const V: Vec3[] = [
    [-1, p, 0], [1, p, 0], [-1, -p, 0], [1, -p, 0],
    [0, -1, p], [0, 1, p], [0, -1, -p], [0, 1, -p],
    [p, 0, -1], [p, 0, 1], [-p, 0, -1], [-p, 0, 1],
  ];
  const F: [number, number, number][] = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];
  return { V, F };
}

// Rotate so that vertex 0 points to +z (Rodrigues' rotation), as in geo.py.
function vertexUp(V: Vec3[]): Vec3[] {
  const a = norm(V[0]);
  const ax: Vec3 = [a[1], -a[0], 0]; // a × (0, 0, 1)
  const s = Math.hypot(ax[0], ax[1], ax[2]);
  const k: Vec3 = [ax[0] / s, ax[1] / s, ax[2] / s];
  const th = Math.atan2(s, a[2]);
  const cos = Math.cos(th);
  const sin = Math.sin(th);
  return V.map((v) => {
    const kv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
    const cr: Vec3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
    return [0, 1, 2].map((i) => v[i] * cos + cr[i] * sin + k[i] * kv * (1 - cos)) as Vec3;
  });
}

function geodesic(freq: number) {
  const ico = icosahedron();
  const V = vertexUp(ico.V.map(norm));
  const verts: Vec3[] = [];
  const index = new Map<string, number>();
  const add = (q: Vec3) => {
    const p = norm(q);
    const key = p.map((c) => (Math.round(c * 1e6) / 1e6).toFixed(6)).join(',');
    let i = index.get(key);
    if (i === undefined) {
      i = verts.length;
      index.set(key, i);
      verts.push(p);
    }
    return i;
  };
  const faces: [number, number, number][] = [];
  for (const [ia, ib, ic] of ico.F) {
    const A = V[ia];
    const B = V[ib];
    const C = V[ic];
    const grid = new Map<string, number>();
    for (let i = 0; i <= freq; i++)
      for (let j = 0; j <= freq - i; j++) {
        const k = freq - i - j;
        grid.set(`${i},${j}`, add([0, 1, 2].map((t) => (A[t] * i + B[t] * j + C[t] * k) / freq) as Vec3));
      }
    const g = (i: number, j: number) => grid.get(`${i},${j}`)!;
    for (let i = 0; i < freq; i++)
      for (let j = 0; j < freq - i; j++) {
        faces.push([g(i, j), g(i + 1, j), g(i, j + 1)]);
        if (i + j < freq - 1) faces.push([g(i + 1, j), g(i + 1, j + 1), g(i, j + 1)]);
      }
  }
  return { verts, faces };
}

/** Where, at window height, five triangles meet instead of six (degrees around the dome). Glazed, they make the pentagons. */
const PENTAGONS = [-166.3, -94.3, -22.3, 49.7, 121.7];
export const inPentagon = (corners: readonly Vec3[]) =>
  corners.some(([x, y, z]) => {
    const around = (Math.atan2(x, z) * 180) / Math.PI;
    return Math.abs(y - 0.63) < 0.02 && PENTAGONS.some((a) => Math.abs(((around - a + 540) % 360) - 180) < 2);
  });

const CUT = -0.2;
const BASE = -CENTRE;
// The rings are clearly apart in height, so the centroid tells which one a face belongs to.
const ringOf = (y: number) => (y < 0.35 ? 1 : y < 0.68 ? 2 : y < 0.93 ? 3 : y < 1.1 ? 4 : 5);

export function domeFaces(): Face[] {
  const { verts, faces } = geodesic(3);
  const kept = faces.filter((f) => f.every((i) => verts[i][2] >= CUT));
  const dist = (p: Vec3, q: Vec3) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
  const list = kept.map((f) => {
    const [p, q, r] = f.map((i) => verts[i]);
    const sides = [dist(p, q), dist(q, r), dist(r, p)].sort((x, y) => x - y);
    const type: FaceType = Math.abs(sides[2] - sides[1]) < 1e-3 ? 'A' : 'B';
    // Flatten the base ring like render.py, then convert z-up to three.js y-up with the base at y = 0.
    const v = f.map((i) => {
      const [x, y, z] = verts[i];
      const zz = z < -0.15 ? Math.max(z, BASE) : z;
      return [x, zz - BASE, -y] as Vec3;
    }) as [Vec3, Vec3, Vec3];
    const c = [0, 1, 2].map((k) => (v[0][k] + v[1][k] + v[2][k]) / 3) as Vec3;
    return { face: { v, type, ring: ringOf(c[1]) }, around: Math.atan2(c[0], c[2]) };
  });
  // Numbered the way the kit is packed: ring by ring from the deck up, then around.
  return list.sort((a, b) => a.face.ring - b.face.ring || a.around - b.around).map((x) => x.face);
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * Outside surface of the dome compared with a square-plan box of the same floor area and the same
 * inside volume (walls + roof), in m². Everything is measured on the faceted dome, never on the
 * smooth sphere: mixing the two inflates the saving.
 */
export function envelope(diameter: number) {
  const faces = domeFaces();
  const R = sphereRadius(diameter);
  const centre: Vec3 = [0, CENTRE, 0];
  let area = 0;
  let volume = 0;
  const rim = new Map<string, Vec3>();
  for (const { v } of faces) {
    area += Math.hypot(...cross(sub(v[1], v[0]), sub(v[2], v[0]))) / 2;
    volume += Math.abs(dot(sub(v[0], centre), cross(sub(v[1], centre), sub(v[2], centre)))) / 6;
    for (const p of v) if (p[1] < 0.02) rim.set(p.map((x) => x.toFixed(4)).join(), p);
  }
  const base = [...rim.values()].sort((a, b) => Math.atan2(a[2], a[0]) - Math.atan2(b[2], b[0]));
  const floor = Math.abs(base.reduce((sum, p, i) => sum + p[0] * base[(i + 1) % base.length][2] - base[(i + 1) % base.length][0] * p[2], 0)) / 2;
  volume += (floor * CENTRE) / 3;
  const side = Math.sqrt(floor);
  const wall = volume / floor;
  const box = 4 * side * wall + floor;
  return { dome: area * R * R, box: box * R * R, side: side * R, wall: wall * R, saving: 1 - area / box };
}
