// Picks a way through the air for each of the 105 cover panels, so that no two of them touch before they reach the wall
// (there they have to: they end up side by side), and checks them against the parts of the porch.
//   node scripts/flights.mjs            checks PATHS in src/lib/dome/flight.ts
//   node scripts/flights.mjs --search   looks for better ones and writes them there      (Node ≥ 22.18)
import fs from 'node:fs';
import { register } from 'node:module';

// The site's TypeScript imports leave the extension out; plain Node needs it.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
      try { return await next(s, c); } catch (e) { if (s.startsWith('.')) return next(s + '.ts', c); throw e; }
    }`),
  import.meta.url,
);
const { Matrix4, Quaternion, Vector3 } = await import('three');
const { buildPieces } = await import('../src/lib/dome/pieces.ts');
const { facing, refCamera, REF } = await import('../src/lib/dome/plate.ts');
const { Flight, FLIGHT, LAST, WAYS, takeOffs } = await import('../src/lib/dome/flight.ts');
const { partTime, placePart, PORCH, porchBoxes } = await import('../src/lib/dome/porch.ts');
const { ramp, smooth } = await import('../src/lib/dome/curves.ts');

const STEP = 0.0025; // how finely time is sampled, as a share of the cladding
const ROOM = 0.08; // the clearance to aim for, in sphere radii (≈ 24 cm on the D’OME 6)
const AT_WALL = 0.16; // the last stretch of a flight, where a panel slides in between its neighbours
const file = new URL('../src/lib/dome/flight.ts', import.meta.url);
const pieces = buildPieces();
const camera = refCamera();
camera.updateProjectionMatrix();
const front = pieces.map((p) => facing(p, camera) > 0);
const start = takeOffs(pieces);
const TIMES = Math.ceil((LAST + STEP) / STEP);

// ---- a panel's corners at every sampled moment, for one way of flying
const [pos, turn, v] = [new Vector3(), new Quaternion(), new Vector3()];
const known = new Map();
function track(i, way) {
  const key = i * 100 + way;
  if (known.has(key)) return known.get(key);
  const flight = new Flight(pieces[i], front[i], way);
  const at = [];
  for (let k = 0; k < TIMES; k++) {
    const t = ramp(start[i], start[i] + FLIGHT, k * STEP);
    if (t <= 0) {
      at.push(null);
      continue;
    }
    const size = flight.at(t, pos, turn);
    const p = pieces[i].outline.flatMap(([x, y]) => v.set(x * size, y * size, 0).applyQuaternion(turn).add(pos).toArray());
    const c = [0, 1, 2].map((a) => (p[a] + p[3 + a] + p[6 + a]) / 3);
    const r = Math.max(...[0, 3, 6].map((o) => Math.hypot(p[o] - c[0], p[o + 1] - c[1], p[o + 2] - c[2])));
    v.set(...c).project(camera);
    const depth = camera.position.distanceTo(v.set(...c));
    const s = v.set(...c).project(camera);
    at.push({ p, c, r, t, x: s.x * 0.5 + REF.x, y: -s.y * 0.5 + REF.y, wide: r / depth / (2 * Math.tan((REF.fov * Math.PI) / 360)) });
  }
  known.set(key, at);
  return at;
}

// ---- how far apart two triangles are; 0 if they cut through each other
const sub = (a, i, b, j) => [a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const clamp = (x) => Math.min(1, Math.max(0, x));
function edges(p, i, q, j) {
  const [d1, d2, r] = [sub(p, ((i + 1) % 3) * 3, p, i * 3), sub(q, ((j + 1) % 3) * 3, q, j * 3), sub(p, i * 3, q, j * 3)];
  const [a, e, f, b, c] = [dot(d1, d1), dot(d2, d2), dot(d2, r), dot(d1, d2), dot(d1, r)];
  const den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den) : 0;
  let t = (b * s + f) / e;
  if (t < 0) [t, s] = [0, clamp(-c / a)];
  else if (t > 1) [t, s] = [1, clamp((b - c) / a)];
  return Math.hypot(r[0] + d1[0] * s - d2[0] * t, r[1] + d1[1] * s - d2[1] * t, r[2] + d1[2] * s - d2[2] * t);
}
/** The corners of p above the plane of q, and whether an edge of p goes through q. */
function against(p, q) {
  const [u, w] = [sub(q, 3, q, 0), sub(q, 6, q, 0)];
  const n = cross(u, w);
  const l = Math.hypot(...n);
  const h = [0, 3, 6].map((o) => dot(sub(p, o, q, 0), n) / l);
  const inside = (x, y, z) => {
    const d = [x - q[0], y - q[1], z - q[2]];
    const [a, b] = [dot(cross(d, w), n) / (l * l), dot(cross(u, d), n) / (l * l)];
    return a >= 0 && b >= 0 && a + b <= 1;
  };
  let near = Infinity;
  for (let i = 0; i < 3; i++) {
    const o = i * 3;
    if (inside(p[o], p[o + 1], p[o + 2])) near = Math.min(near, Math.abs(h[i]));
    const j = (i + 1) % 3;
    if (h[i] * h[j] < 0) {
      const k = h[i] / (h[i] - h[j]);
      if (inside(...[0, 1, 2].map((a) => p[o + a] + (p[j * 3 + a] - p[o + a]) * k))) return 0;
    }
  }
  return near;
}
function gap(a, b) {
  let d = Math.min(against(a.p, b.p), against(b.p, a.p));
  if (d > 0) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) d = Math.min(d, edges(a.p, i, b.p, j));
  return d;
}

// ---- what is wrong with two panels flying their ways: too close in space, and, less bad, in front of each other
function clash(A, B, report) {
  let bad = 0;
  for (let k = 0; k < TIMES; k++) {
    const [a, b] = [A[k], B[k]];
    if (!a || !b || (a.t >= 1 && b.t >= 1)) continue;
    // Next to its neighbours in the wall a panel has to come close.
    const last = Math.max(a.t < 1 ? 1 - a.t : 0, b.t < 1 ? 1 - b.t : 0);
    const need = ROOM * smooth(0.02, 0.4, last);
    const far = Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1], a.c[2] - b.c[2]) - a.r - b.r;
    if (far < need) {
      const d = gap(a, b);
      if (d < need) bad += ((need - d) / need) ** 2 + (d === 0 && last > AT_WALL ? 6 : 0);
      if (report && last > AT_WALL) report(d, k * STEP, last);
    }
    if (a.t < 0.8 && b.t < 0.8) {
      const s = Math.hypot(a.x - b.x, a.y - b.y) / (a.wide + b.wide + 1e-4);
      if (s < 1) bad += 0.12 * (1 - s) ** 2;
    }
  }
  return bad;
}
/** Panels had better stay clear of the words: the headline in the sky (on phones it runs above the dome) and the count on the left. */
const alone = (A) =>
  A.reduce((sum, a) => {
    if (!a || a.t >= 0.75) return sum;
    const sky = smooth(0.27, 0.2, a.y - a.wide) * smooth(0.9, 0.8, a.x);
    return sum + smooth(0, 0.2, a.t) * (4 * sky + 0.5 * smooth(0.4, 0.3, a.x));
  }, 0);

const written = /const PATHS = (.*);/.exec(fs.readFileSync(file, 'utf8'))[1];
const ways = [...(0, eval)(written)].map((c) => WAYS.indexOf(c));
const air = (i, j) => start[i] < start[j] + FLIGHT + STEP && start[j] < LAST;
const cost = (i, way, others) => {
  const A = track(i, way);
  return others.reduce((sum, j) => sum + (j === i ? 0 : clash(A, track(j, ways[j]))), alone(A));
};
const all = pieces.map((p) => p.index);
const order = [...all].sort((a, b) => start[a] - start[b]);

if (process.argv.includes('--search')) {
  const best = (i, others) => {
    let [way, least] = [0, Infinity];
    for (let w = 0; w < WAYS.length; w++) {
      const c = cost(i, w, others);
      if (c < least) [way, least] = [w, c];
    }
    return way;
  };
  order.forEach((i, n) => (ways[i] = best(i, order.slice(0, n))));
  for (let round = 1; round <= 6; round++) {
    let changed = 0;
    for (const i of order) {
      const way = best(i, all);
      if (way !== ways[i]) changed++;
      ways[i] = way;
    }
    console.log(`round ${round}: ${changed} changed`);
    if (!changed) break;
  }
  const paths = ways.map((w) => WAYS[w]).join('');
  fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/const PATHS = .*;/, `const PATHS = '${paths}';`));
}

// ---- the result
const touching = new Set();
let [least, closest] = [Infinity, ''];
for (const i of all)
  for (const j of all)
    if (j > i)
      clash(track(i, ways[i]), track(j, ways[j]), (d, c, last) => {
        if (d === 0) touching.add(`${i}×${j}`);
        if (last > 0.4 && d < least) [least, closest] = [d, `${i} and ${j}, ${c.toFixed(3)} into the cladding`];
      });
const m = new Matrix4();
for (let k = 0; k < TIMES; k++)
  porchBoxes().forEach((boxes, part) => {
    const t = partTime(part, ramp(PORCH, 1, k * STEP));
    if (t <= 0) return;
    placePart(part, t, m);
    for (const box of boxes) {
      const c = box.map((q) => q.clone().applyMatrix4(m).toArray());
      const sides = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]].flatMap(([a, b, d, e]) => [{ p: [...c[a], ...c[b], ...c[d]] }, { p: [...c[a], ...c[d], ...c[e]] }]);
      for (const i of all) {
        const a = track(i, ways[i])[k];
        if (a && 1 - a.t > AT_WALL && sides.some((s) => gap(a, s) === 0)) touching.add(`${i}×porch ${part}`);
      }
    }
  });
const flying = Math.max(...Array.from({ length: TIMES }, (_, k) => all.filter((i) => start[i] < k * STEP && k * STEP < start[i] + FLIGHT).length));
console.log(`${touching.size} pairs touch${touching.size ? ': ' + [...touching].join(' ') : ''}. Least room in the open: ${(least * 304.6).toFixed(0)} cm (${closest}). At most ${flying} in the air.`);
process.exitCode = touching.size ? 1 : 0;
