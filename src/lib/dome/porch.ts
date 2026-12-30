// The porch with the front door. Like everything else it comes in parts: two side walls, the door on its step and the roof
// fly in one after another and lock onto the finished wall. Sizes in metres on the D’OME 6.
// Keep in step with door() in scripts/photos/blender/scene.py.
import { BufferAttribute, BufferGeometry, DoubleSide, MathUtils, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { ramp, smooth } from './curves';
import type { PieceData } from './pieces';
import { facing, refCamera } from './plate';

const R = 3.046; // sphere radius of the D’OME 6
const AZIMUTH = MathUtils.degToRad(13.7);
/** Straight out of the door, and along its wall to the right, for somebody looking at it. */
const OUT = new Vector3(Math.sin(AZIMUTH), 0, Math.cos(AZIMUTH));
const SIDE = new Vector3(Math.cos(AZIMUTH), 0, -Math.sin(AZIMUTH));
const UP = new Vector3(0, 1, 0);

/** From and to: along the wall, out of it, and up. */
type Box = [number, number, number, number, number, number];
/** Metres along the wall, up, and out of it. */
type Way = [number, number, number];
interface Part {
  boxes: Box[];
  /** Its share of the porch's time. */
  when: [number, number];
  /** Where it comes from, and the straight way home at the end. */
  from: Way;
  slide: Way;
  /** How it is turned at first: about the upright, and leaning over the way the wall runs. */
  turn: number;
  lean: number;
}
const PARTS: Part[] = [
  // Each wall with its post
  { boxes: [[-0.585, -0.51, 2.3, 3.32, 0, 2.14], [-0.593, -0.502, 3.31, 3.352, 0, 2.16]], when: [0, 0.46], from: [-1.5, 1.1, 1.2], slide: [0, 0, 1.15], turn: 0.95, lean: 0.1 },
  { boxes: [[0.51, 0.585, 2.3, 3.32, 0, 2.14], [0.502, 0.593, 3.31, 3.352, 0, 2.16]], when: [0.1, 0.56], from: [3.4, 0.9, 0.9], slide: [0, 0, 1.15], turn: 0.8, lean: -0.12 },
  // Step, door, handle
  { boxes: [[-0.56, 0.56, 2.3, 3.36, 0, 0.035], [-0.51, 0.51, 3.095, 3.14, 0.035, 2.13], [-0.425, -0.403, 3.168, 3.19, 0.86, 1.32]], when: [0.24, 0.7], from: [2.6, 0.7, 2.2], slide: [0, 0, 1.3], turn: -0.7, lean: 0.08 },
  // Roof
  { boxes: [[-0.67, 0.67, 2.05, 3.47, 2.14, 2.21], [-0.685, 0.685, 2.05, 3.485, 2.21, 2.222]], when: [0.4, 0.86], from: [2.2, 1.3, 1.4], slide: [0, 0.8, 0], turn: -0.5, lean: 0.35 },
];
export const PORCH_PARTS = PARTS.length;
/** When the porch sets off, within the cladding, and the share of its own time after which every part is home. */
export const PORCH = 0.72;
export const PORCH_SHUT = 0.86;

const at = (side: number, out: number, up: number) => new Vector3().addScaledVector(SIDE, side / R).addScaledVector(OUT, out / R).setY(up / R);
const way = ([side, up, out]: Way, far: number) => at(side * far, out * far, up * far);
const middles = PARTS.map(({ boxes: [[x0, x1, o0, o1, u0, u1]] }) => at((x0 + x1) / 2, (o0 + o1) / 2, (u0 + u1) / 2));

/** How far along part `k` is, 0 to 1, when the porch as a whole is at `t`. */
export const partTime = (k: number, t: number) => ramp(...PARTS[k].when, t);

/** Where part `k` is, `t` of its own way home. */
export function placePart(k: number, t: number, m: Matrix4) {
  const { from, slide, turn, lean } = PARTS[k];
  const away = Math.pow(1 - t, 2.6);
  const press = t > 0.9 ? Math.sin(((t - 0.9) / 0.1) * Math.PI) * 0.024 : 0;
  const by = way(from, away).add(way(slide, 1 - smooth(0.3, 0.9, t) + press));
  const c = middles[k];
  return m
    .makeTranslation(c.x + by.x, c.y + by.y, c.z + by.z)
    .multiply(new Matrix4().makeRotationAxis(UP, turn * away))
    .multiply(new Matrix4().makeRotationAxis(OUT, lean * away))
    .scale(new Vector3().setScalar(smooth(0, 0.25, t)))
    .multiply(new Matrix4().makeTranslation(-c.x, -c.y, -c.z));
}

/** Every part's boxes as they stand when home, eight corners each. Corners by bit: 1 = right, 2 = out, 4 = up. */
export const porchBoxes = () => PARTS.map((p) => p.boxes.map(([x0, x1, o0, o1, u0, u1]) => Array.from({ length: 8 }, (_, k) => at(k & 1 ? x1 : x0, k & 2 ? o1 : o0, k & 4 ? u1 : u0))));

/**
 * The porch where it belongs, ready to wear its part of a photo (see PhotoPieces). In the air it shows sides that no photo has:
 * those wear the boards of the left wall (`aStand`), which the photo of the porch shows best.
 */
export function porchGeometry() {
  const pos: number[] = [];
  const stand: number[] = [];
  const part: number[] = [];
  const index: number[] = [];
  const { position: eye } = refCamera();
  // Seen from outside, every face runs anticlockwise. The third entry is the face towards the right.
  const faces = [[2, 3, 7, 6], [1, 0, 4, 5], [3, 1, 5, 7], [0, 2, 6, 4], [6, 7, 5, 4], [0, 1, 3, 2]];
  porchBoxes().forEach((boxes, p) =>
    boxes.forEach((corner, b) => {
      for (const face of faces) {
        const n = pos.length / 3;
        const [k0, k1, , k3] = face.map((k) => corner[k]);
        const normal = k1.clone().sub(k0).cross(k3.clone().sub(k0));
        // The right wall stands half behind the door, so its inner side counts as hidden too.
        const hidden = normal.dot(eye.clone().sub(k0)) <= 0 || (p === 1 && b === 0);
        const upright = face.some((k) => k & 4) && face.some((k) => !(k & 4));
        for (const k of face) {
          pos.push(...corner[k].toArray());
          const across = upright ? (face.every((q) => (q & 1) === (k & 1)) ? k & 2 : k & 1) : k & 2;
          const board = at(-0.585, across ? 3.26 : 2.5, (upright ? k & 4 : k & 1) ? 2.05 : 0.1);
          stand.push(...(hidden ? board : corner[k]).toArray());
          part.push(p);
        }
        index.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
    }),
  );
  const count = pos.length / 3;
  const g = new BufferGeometry();
  const own = new BufferAttribute(new Float32Array(pos), 3);
  g.setAttribute('position', own);
  g.setAttribute('aRest', own);
  g.setAttribute('aFlip', own);
  g.setAttribute('aStand', new BufferAttribute(new Float32Array(stand), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(count * 3).fill(0.5), 3));
  g.setAttribute('aInfo', new BufferAttribute(new Float32Array(count * 2), 2));
  g.setAttribute('aPiece', new BufferAttribute(new Float32Array(part), 1));
  g.setIndex(index);
  return g;
}

/** The shadow it draws on the deck: dark where it stands, and a softer band away from the sun. */
export class PorchShadow extends Mesh<PlaneGeometry, ShaderMaterial> {
  constructor() {
    super(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uStrength: { value: 0 } },
        vertexShader: /* glsl */ `
          varying vec2 vAt; // metres along the wall and out of it
          void main() {
            vAt = mix(vec2(-1.0, 1.9), vec2(2.6, 3.9), uv);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform float uStrength;
          varying vec2 vAt;
          float box(vec2 p, vec2 lo, vec2 hi, float soft) {
            vec2 a = smoothstep(lo - soft, lo + soft, p) * (1.0 - smoothstep(hi - soft, hi + soft, p));
            return a.x * a.y;
          }
          void main() {
            float stands = box(vAt, vec2(-0.6, 2.3), vec2(0.6, 3.38), 0.1);
            float falls = box(vAt + vec2(0.0, 0.4 * (vAt.x - 0.6)), vec2(0.3, 2.3), vec2(1.7, 3.3), 0.24) * (1.0 - smoothstep(0.5, 2.3, vAt.x));
            gl_FragColor = vec4(0.09, 0.07, 0.05, uStrength * max(stands * 0.8, falls * 0.5));
          }`,
      }),
    );
    // One unit of the plane covers the area the shader paints, in the porch's own directions.
    const across = SIDE.clone().multiplyScalar(3.6 / R);
    const deep = OUT.clone().multiplyScalar(2 / R);
    this.matrix.makeBasis(across, deep, UP).setPosition(at(0.8, 2.9, 0.006));
    this.matrixAutoUpdate = false;
    this.matrixWorldNeedsUpdate = true;
    this.frustumCulled = false;
    this.renderOrder = -4;
  }
  /** 0 while the porch is in the air, 1 once all of it stands on the deck. */
  set strength(v: number) {
    this.material.uniforms.uStrength.value = v;
    this.visible = v > 0.004;
  }
}

/** How much of each triangle the porch covers in the photos, 0 to 1. The far side of the dome counts as 0. */
export function porchCover(pieces: PieceData[]) {
  const camera = refCamera();
  const [lo, hi] = [new Vector3(1, 1, 1), new Vector3(-1, -1, -1)];
  for (const out of [2.3, 3.47])
    for (const side of [-0.6, 0.6])
      for (const up of [0, 2.22]) {
        const p = at(side, out, up).project(camera);
        lo.min(p);
        hi.max(p);
      }
  const N = 12;
  return pieces.map((piece) => {
    if (facing(piece, camera) <= 0) return 0;
    const [a, b, c] = piece.corners.map((v) => new Vector3(...v).project(camera));
    let inside = 0;
    let all = 0;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N - i; j++) {
        const x = (a.x * i + b.x * j + c.x * (N - i - j)) / N;
        const y = (a.y * i + b.y * j + c.y * (N - i - j)) / N;
        all++;
        if (x > lo.x && x < hi.x && y > lo.y && y < hi.y) inside++;
      }
    return inside / all;
  });
}
