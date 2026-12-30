// "Como funciona" as a living assembly manual: the same 105 frames drawn in ink on paper. They stand as
// a dome in three sizes, come apart into the stacks they ship in, wait while the base goes down, and
// go up ring by ring. Everything follows one number, `target`, from 0 to 4: one unit per step. The page beside
// it turns at 1, 2 and 3 (src/scripts/home.ts), so that is where the drawing sets off too; it settles early in the
// step and then holds still to be read. Only the last page takes longer: 105 frames go up before the view closes in.
import {
  BufferAttribute,
  BufferGeometry,
  CircleGeometry,
  Color,
  CustomBlending,
  DoubleSide,
  DstColorFactor,
  Group,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NotEqualStencilFunc,
  OrthographicCamera,
  Quaternion,
  ReplaceStencilOp,
  Scene,
  ShaderMaterial,
  Shape,
  ShapeGeometry,
  Vector3,
  ZeroFactor,
  type WebGLRenderer,
} from 'three';
import { mergePieces, Pose, POSE_GLSL } from './batch';
import { hash, ramp, smooth } from './curves';
import { buildPieces, DEPTH, type PieceData } from './pieces';
import { PERSON } from './person';
import type { Act } from './stage';

const METRE = 0.985 / 3; // sphere radii per metre on the D’OME 6
const DECK_TOP = 0.42 * METRE;
const DECK_RADIUS = 1.16;
const LIGHT = new Vector3(-0.62, 1, 0.42).normalize();
const PAPER = '#fbfbf8';
const UP = new Vector3(0, 1, 0);
/** Lying flat on the ground, face up. */
const LYING = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const hex = (c: string) => {
  // Drawn straight to the screen: keep the colour as written, no colour management.
  const n = parseInt(c.slice(1), 16);
  return new Color((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
};

const DRAW_VERT = /* glsl */ `
  ${POSE_GLSL}
  attribute vec3 aEdge;
  varying vec3 vEdge;
  varying float vTone;
  varying vec2 vKind;
  uniform vec3 uLight;
  void main() {
    mat4 m = pieceMatrix();
    vec3 n = normalize(mat3(m) * normal);
    vTone = dot(n, uLight);
    vEdge = aEdge;
    vKind = pieceState(0).xy;
    gl_Position = projectionMatrix * viewMatrix * m * vec4(position, 1.0);
  }
`;
// State 0: kind (0 = triangle A, 1 = triangle B, 2 = base), highlight.
const DRAW_FRAG = /* glsl */ `
  precision highp float;
  varying vec3 vEdge;
  varying float vTone;
  varying vec2 vKind;
  uniform float uLine;
  void main() {
    vec3 hi = vec3(0.941, 0.831, 0.671), mid = vec3(0.847, 0.682, 0.475), lo = vec3(0.671, 0.498, 0.314);
    if (vKind.x > 1.5) { hi = vec3(0.905, 0.900, 0.865); mid = vec3(0.800, 0.800, 0.760); lo = vec3(0.640, 0.650, 0.615); }
    else if (vKind.x > 0.5) { hi = vec3(0.941, 0.757, 0.333); mid = vec3(0.831, 0.604, 0.165); lo = vec3(0.655, 0.451, 0.086); }
    vec3 c = vTone > 0.62 ? hi : mix(lo, mid, smoothstep(-0.25, 0.45, vTone));
    // Distance to each outline in pixels; on faces only a few pixels wide the lines get thinner.
    vec3 px = 1.0 / max(fwidth(vEdge), 1e-5);
    vec3 d = min(vEdge, 1.0 - vEdge) * px;
    vec3 half_ = min(vec3(uLine), px * 0.13);
    vec3 l = 1.0 - smoothstep(half_ - 0.5, half_ + 0.5, d);
    float line = max(l.x, max(l.y, l.z)) * min(1.0, min(px.x, min(px.y, px.z)) / 5.0);
    c = mix(c, vec3(0.118, 0.239, 0.204), line * 0.9);
    gl_FragColor = vec4(mix(c, vec3(1.0), vKind.y * 0.25), 1.0);
  }
`;
// Shadows are the pieces themselves, flattened onto the ground (or onto the base) along the light.
const SHADOW_VERT = /* glsl */ `
  ${POSE_GLSL}
  uniform vec3 uLight;
  uniform float uPlane;
  varying vec2 vAt;
  void main() {
    vec4 w = pieceMatrix() * vec4(position, 1.0);
    w.xz -= uLight.xz / uLight.y * max(w.y - uPlane, 0.0);
    w.y = uPlane + 0.002;
    vAt = w.xz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const SHADOW_FRAG = /* glsl */ `
  precision highp float;
  uniform vec3 uColor;
  uniform float uRadius;
  varying vec2 vAt;
  void main() {
    if (uRadius > 0.0 && length(vAt) > uRadius) discard;
    gl_FragColor = vec4(uColor, 1.0);
  }
`;

/**
 * How each page looks at the table: turned how far, from how high up (both in radians), how much of it across the
 * drawing's room (sphere radii), and how far what is on it stands right of and above the middle. The first page also
 * follows the size of the dome.
 */
const VIEWS = [
  { turn: 0.42, tilt: 0.3, across: 1.05, right: -0.1, up: 0.14 },
  { turn: 0.3, tilt: 0.86, across: 3.2, right: 0.05, up: -0.08 },
  { turn: 0.42, tilt: 0.88, across: 3.9, right: 0.02, up: 0.16 },
  { turn: -0.46, tilt: 0.36, across: 2.5, right: 0.02, up: 0.3 },
];
/** When the view goes over to pages 2, 3 and 4. It only comes closer to the dome once the stacks around it are empty. */
const TURNS = [[1, 1.45], [2, 2.4], [3.45, 3.9]] as const;

interface Slot {
  x: number;
  z: number;
  yaw: number;
  level: number;
  stack: number;
}

export class ManualAct implements Act {
  target = 0;
  readonly ready = true;
  private p = 0;
  private scene = new Scene();
  private camera = new OrthographicCamera(-1, 1, 1, -1, -20, 40);
  private pieces: PieceData[] = buildPieces();
  private pose = new Pose(105);
  private rest: { q: Quaternion; p: Vector3 }[];
  private slots: Slot[];
  private order: number[];
  private deck: { pose: Pose; boxes: DeckPiece[] };
  private person = new Group();
  private dimension: LineSegments;
  private draw_: ShaderMaterial;
  private onDeck: Mesh;
  private size = 6;
  private time = 0;
  private yaw = 0;
  private spin = 0;
  /** The person and the dimension line: here for the first page, gone as it turns. */
  private measures = 1;
  private w = 1;
  private h = 1;
  /** Share of the width, from the left, that the drawing keeps to; text sits over the rest. */
  private room = 1;
  /** Height at the top, in pixels, that belongs to the title. */
  private head = 0;
  private last = { ring: -1, count: -1, size: -1 };

  constructor(
    readonly host: HTMLElement,
    private on: { size(d: number): void; count(ring: number, placed: number): void; label(x: number, y: number, show: number): void },
  ) {
    this.scene.background = null;
    const g = this.pieces;
    this.rest = g.map((p) => {
      const [q, v] = [new Quaternion(), new Vector3()];
      new Matrix4().fromArray(p.rest).decompose(v, q, new Vector3());
      return { q, p: v };
    });
    // Assembly order: ring by ring from the base, sweeping round each ring.
    const sorted = [...g].sort((a, b) => a.ring - b.ring || angle(a) - angle(b));
    this.order = new Array(105);
    sorted.forEach((p, k) => (this.order[p.index] = k));
    this.slots = stackUp(sorted);

    this.draw_ = new ShaderMaterial({ vertexShader: DRAW_VERT, fragmentShader: DRAW_FRAG, uniforms: { uPose: { value: this.pose.texture }, uLight: { value: LIGHT }, uLine: { value: 1.2 } } });
    const frames = mergePieces(g, (p) => p.frame);
    const solid = new Mesh(frames, this.draw_);
    const shadow = new Mesh(frames, this.shadow(this.pose));
    this.onDeck = new Mesh(frames, this.shadow(this.pose, DECK_TOP, DECK_RADIUS - 0.004));
    this.deck = makeDeck();
    const deckSolid = new Mesh(deckGeometry(this.deck.boxes), this.draw_.clone());
    deckSolid.material.uniforms.uPose.value = this.deck.pose.texture;
    deckSolid.material.uniforms.uLight.value = LIGHT;
    deckSolid.material.uniforms.uLine = this.draw_.uniforms.uLine;
    const deckShadow = new Mesh(deckSolid.geometry, this.shadow(this.deck.pose));
    for (const m of [solid, shadow, this.onDeck, deckSolid, deckShadow]) {
      m.frustumCulled = false;
      this.scene.add(m);
    }

    // A person for scale, always facing the reader.
    const body = new Shape();
    PERSON.body.forEach(([x, y], i) => (i ? body.lineTo(x * METRE, y * METRE) : body.moveTo(x * METRE, y * METRE)));
    const ink = new MeshBasicMaterial({ color: hex('#1e3d34'), side: DoubleSide, toneMapped: false });
    const head = new Mesh(new CircleGeometry(PERSON.head.r * METRE, 24), ink);
    head.position.y = PERSON.head.y * METRE;
    this.person.add(new Mesh(new ShapeGeometry(body), ink), head);
    this.scene.add(this.person);

    const d = new BufferGeometry();
    d.setAttribute('position', new BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 0, -0.05, -1, 0, 0.05, 1, 0, -0.05, 1, 0, 0.05]), 3));
    this.dimension = new LineSegments(d, new LineBasicMaterial({ color: hex('#1e3d34'), transparent: true, toneMapped: false }));
    this.dimension.frustumCulled = false;
    this.scene.add(this.dimension);
  }

  /** `plane` is the height the shadow falls on; `radius` cuts it off at the edge of the base. */
  private shadow(pose: Pose, plane = 0, radius = 0) {
    return new ShaderMaterial({
      vertexShader: SHADOW_VERT,
      fragmentShader: SHADOW_FRAG,
      uniforms: { uPose: { value: pose.texture }, uLight: { value: LIGHT }, uPlane: { value: plane }, uRadius: { value: radius }, uColor: { value: hex('#dfe0d6') } },
      side: DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendSrc: DstColorFactor,
      blendDst: ZeroFactor,
      // Overlapping pieces darken the paper once, not twice.
      stencilWrite: true,
      stencilRef: 1,
      stencilFunc: NotEqualStencilFunc,
      stencilZPass: ReplaceStencilOp,
    });
  }

  drag(dx: number) {
    this.yaw -= dx * 0.008;
    this.spin = -dx * 0.008 * 40;
  }

  resize(w: number, h: number, dpr: number) {
    this.w = w;
    this.h = h;
    const style = getComputedStyle(this.host);
    this.room = parseFloat(style.getPropertyValue('--room')) || 1;
    const title = this.host.closest('[data-manual]')?.querySelector('[data-manual-title]');
    this.head = title && style.getPropertyValue('--head') !== '0' ? Math.max(0, title.getBoundingClientRect().bottom - this.host.getBoundingClientRect().top) : 0;
    this.draw_.uniforms.uLine.value = Math.max(1, 1.05 * dpr);
  }

  update(_t: number, dt: number) {
    this.time += dt;
    this.p += (this.target - this.p) * (1 - Math.exp(-dt * 7));
    if (Math.abs(this.target - this.p) < 0.0005) this.p = this.target;
    const p = this.p;

    // Step 1 shows the three sizes one after the other; after that the D’OME 6 is the example.
    const wanted = p < 0.3 ? 4 : p < 0.58 ? 6 : p < 0.94 ? 8 : 6;
    this.size += (wanted - this.size) * (1 - Math.exp(-dt * 6));
    if (this.last.size !== wanted) this.on.size((this.last.size = wanted));

    const wantMeasures = p < 0.97 ? 1 : 0;
    this.measures += (wantMeasures - this.measures) * (1 - Math.exp(-dt * 12));
    if (Math.abs(wantMeasures - this.measures) < 0.01) this.measures = wantMeasures;

    this.yaw += this.spin * dt;
    this.spin *= Math.exp(-dt * 4);
    const idle = Math.sin(this.time * 0.32) * 0.16;
    this.frame(idle + this.yaw, p);
    this.place(p);
    return true;
  }

  private frame(turned: number, p: number) {
    const s = this.size / 6;
    // A small dome is seen from closer by, though it still grows on the page from one size to the next; the person
    // beside it keeps the scale honest.
    const v = { ...VIEWS[0], across: VIEWS[0].across + s * 1.5, up: VIEWS[0].up + s * 0.24 };
    TURNS.forEach(([from, to], i) => {
      const t = smooth(from, to, p);
      for (const k of Object.keys(v) as (keyof typeof v)[]) v[k] += (VIEWS[i + 1][k] - v[k]) * t;
    });
    const azimuth = v.turn + turned;
    const c = this.camera;
    c.position.set(Math.sin(azimuth) * Math.cos(v.tilt), Math.sin(v.tilt), Math.cos(azimuth) * Math.cos(v.tilt)).multiplyScalar(6);
    c.lookAt(0, 0, 0);
    const half = v.across / 2;
    const free = this.h - this.head;
    const aspect = (this.w * this.room) / free;
    const [hw, hh] = aspect > 1.12 ? [half * 0.9 * aspect, half * 0.9] : [half, half / aspect];
    c.left = -hw - v.right;
    c.right = c.left + (2 * hw) / this.room;
    c.top = hh * (1 + (2 * this.head) / free) + v.up;
    c.bottom = -hh + v.up;
    c.updateProjectionMatrix();
    c.updateMatrixWorld();

    // Person and dimension line stay to the reader's right and front, and grow with nothing.
    const right = new Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth));
    const front = new Vector3(Math.sin(azimuth), 0, Math.cos(azimuth));
    const show = this.measures;
    this.person.visible = show > 0.01;
    this.person.position.copy(right).multiplyScalar(s * 0.985 + 0.2).addScaledVector(front, 0.35);
    this.person.rotation.y = azimuth;
    this.person.scale.setScalar(Math.max(show, 0.001));
    this.dimension.visible = show > 0.01;
    this.dimension.rotation.y = azimuth;
    this.dimension.position.copy(front).multiplyScalar(s * 0.985 + 0.32);
    this.dimension.scale.set(s * 0.985, 1, 1);
    (this.dimension.material as LineBasicMaterial).opacity = show;
    const at = this.dimension.position.clone().addScaledVector(front, 0.16).project(c);
    this.on.label(((at.x + 1) / 2) * this.w, ((1 - at.y) / 2) * this.h, show);
  }

  private place(p: number) {
    const apart = ramp(1, 1.5, p);
    const aside = smooth(2, 2.24, p);
    const build = ramp(3, 3.6, p);
    const s = this.size / 6;
    const m = new Matrix4();
    const q = new Quaternion();
    const from = new Vector3();
    const to = new Vector3();
    const one = new Vector3();
    const building = p > 1.8;
    let placed = 0;
    let ring = 1;
    for (let i = 0; i < 105; i++) {
      const piece = this.pieces[i];
      const slot = this.slots[i];
      const k = this.order[i] / 105;
      // Where it lies in its stack, first in the middle, later around the base.
      const arc = -2.05 + (slot.stack / 14) * 4.1 + Math.PI;
      const ax = Math.sin(arc) * 1.68;
      const az = Math.cos(arc) * 1.68;
      const y = (slot.level + 1) * DEPTH * 1.03;
      from.set(slot.x + (ax - slot.x) * aside, y, slot.z + (az - slot.z) * aside);
      q.setFromAxisAngle(UP, slot.yaw + (arc - slot.yaw) * aside).multiply(LYING);
      const rest = this.rest[i];
      let t: number; // 0 in the stack, 1 on the dome
      if (!building) t = 1 - ramp((1 - k) * 0.72, (1 - k) * 0.72 + 0.28, apart); // the cap comes off first
      else t = ramp(k * 0.9, k * 0.9 + 0.1, build);
      const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      to.copy(rest.p).multiplyScalar(building ? 1 : s);
      to.y += building ? DECK_TOP : 0;
      from.lerp(to, e);
      from.y += Math.sin(Math.PI * e) * (building ? 0.55 : 0.35);
      q.slerp(rest.q, e);
      m.compose(from, q, one.setScalar(building ? 1 : 1 + (s - 1) * e));
      this.pose.setMatrix(i, m);
      this.pose.setState(i, 0, piece.type === 'B' ? 1 : 0, building && t > 0 && t < 1 ? 1 : 0, 0, 0);
      if (building && t >= 1) {
        placed++;
        ring = Math.max(ring, piece.ring);
      }
    }
    if (placed === 105) ring = 5;
    const count = p < 2.995 ? -1 : placed;
    if (count !== this.last.count) this.on.count(ring, (this.last.count = count));

    // The base: ground screws first, then the boards from one side to the other.
    const { pose, boxes } = this.deck;
    const screws = ramp(2.1, 2.3, p);
    const boards = ramp(2.24, 2.62, p);
    boxes.forEach((b, i) => {
      const t = b.board ? ramp(b.at * 0.8, b.at * 0.8 + 0.2, boards) : ramp(b.at * 0.6, b.at * 0.6 + 0.4, screws);
      const e = 1 - Math.pow(1 - t, 3);
      if (t <= 0) m.makeScale(0, 0, 0);
      else m.makeTranslation(0, (1 - e) * 0.5, 0);
      pose.setMatrix(i, m);
      pose.setState(i, 0, 2, 0, 0, 0);
    });
    this.onDeck.visible = p > 2.7;
  }

  draw(renderer: WebGLRenderer) {
    renderer.setClearColor(hex(PAPER), 1);
    renderer.render(this.scene, this.camera);
  }
}

const angle = (p: PieceData) => Math.atan2(p.centroid[0], p.centroid[2]);

/** The kit as it ships: stacks of up to 8 equal triangles, grouped by ring, first ones needed on top. */
function stackUp(sorted: PieceData[]) {
  const slots: Slot[] = new Array(105);
  let stack = 0;
  for (let ring = 1; ring <= 5; ring++) {
    const groups: PieceData[][] = [];
    for (const type of ['A', 'B'] as const) {
      const list = sorted.filter((p) => p.ring === ring && p.type === type);
      const n = Math.ceil(list.length / 8);
      for (let k = 0; k < n; k++) groups.push(list.filter((_, j) => j % n === k));
    }
    groups.forEach((group, column) => {
      const x = (column - (groups.length - 1) / 2) * 0.62;
      const z = (3 - ring) * 0.62;
      group.forEach((p, j) => (slots[p.index] = { x, z, yaw: ((column + ring) % 2) * Math.PI + (hash(p.index, 9) - 0.5) * 0.05, level: group.length - 1 - j, stack }));
      stack++;
    });
  }
  return slots;
}

interface DeckPiece {
  board: boolean;
  at: number; // place in the sequence, 0 to 1
  x: [number, number];
  y: [number, number];
  /** Half length at the left and right edge: boards are cut to the circle. */
  z: [number, number];
  cz: number;
}
function makeDeck() {
  const boxes: DeckPiece[] = [];
  const w = 0.142 * METRE * 1.6;
  const n = Math.round((DECK_RADIUS * 2) / w);
  for (let i = 0; i < n; i++) {
    const x0 = -DECK_RADIUS + (i / n) * DECK_RADIUS * 2;
    const x1 = -DECK_RADIUS + ((i + 1) / n) * DECK_RADIUS * 2;
    const len = (x: number) => Math.sqrt(Math.max(DECK_RADIUS ** 2 - x * x, 0.0004));
    boxes.push({ board: true, at: i / (n - 1), x: [x0, x1], y: [DECK_TOP - 0.05, DECK_TOP], z: [len(x0), len(x1)], cz: 0 });
  }
  const posts = [...Array(12)].map((_, i) => [(i / 12) * Math.PI * 2, DECK_RADIUS - 0.13]);
  posts.push(...[...Array(5)].map((_, i) => [(i / 5) * Math.PI * 2 + 0.3, 0.5]));
  posts.forEach(([a, r], i) => {
    const [x, z, s] = [Math.sin(a) * r, Math.cos(a) * r, 0.022];
    boxes.push({ board: false, at: i / (posts.length - 1), x: [x - s, x + s], y: [0, DECK_TOP - 0.05], z: [s, s], cz: z });
  });
  return { pose: new Pose(boxes.length), boxes };
}
function deckGeometry(boxes: DeckPiece[]) {
  const pos: number[] = [];
  const nor: number[] = [];
  const edge: number[] = [];
  const piece: number[] = [];
  const index: number[] = [];
  const E = [[0, 0, 0.5], [0, 1, 0.5], [1, 1, 0.5], [1, 0, 0.5]];
  boxes.forEach((b, i) => {
    const [x0, x1] = b.x;
    const [y0, y1] = b.y;
    const c = (x: number, y: number, z: number) => [x, y, b.cz + z * (x === x0 ? b.z[0] : b.z[1])];
    const quads: [number[][], number[]][] = [
      [[c(x0, y1, 1), c(x1, y1, 1), c(x1, y1, -1), c(x0, y1, -1)], [0, 1, 0]],
      [[c(x0, y0, 1), c(x1, y0, 1), c(x1, y1, 1), c(x0, y1, 1)], [0, 0, 1]],
      [[c(x1, y0, -1), c(x0, y0, -1), c(x0, y1, -1), c(x1, y1, -1)], [0, 0, -1]],
      [[c(x1, y0, 1), c(x1, y0, -1), c(x1, y1, -1), c(x1, y1, 1)], [1, 0, 0]],
      [[c(x0, y0, -1), c(x0, y0, 1), c(x0, y1, 1), c(x0, y1, -1)], [-1, 0, 0]],
    ];
    for (const [q, n] of quads) {
      const o = pos.length / 3;
      q.forEach((v, k) => {
        pos.push(...v);
        nor.push(...n);
        edge.push(...E[k]);
        piece.push(i);
      });
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(edge), 3));
  g.setAttribute('aPiece', new BufferAttribute(new Float32Array(piece), 1));
  g.setIndex(index);
  return g;
}
