// The porch with the front door: a solid that docks onto the finished wall, and the triangles it stands in front of.
// Sizes in metres on the D’OME 6. Keep in step with door() in scripts/photos/blender/scene.py.
import { BufferAttribute, BufferGeometry, DoubleSide, MathUtils, Matrix4, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import type { PieceData } from './pieces';
import { facing, refCamera } from './plate';

const R = 3.046; // sphere radius of the D’OME 6
const AZIMUTH = MathUtils.degToRad(13.7);
/** Straight out of the door, and along its wall to the right, for somebody looking at it. */
export const OUT = new Vector3(Math.sin(AZIMUTH), 0, Math.cos(AZIMUTH));
export const SIDE = new Vector3(Math.cos(AZIMUTH), 0, -Math.sin(AZIMUTH));

/** Every part is a box: from and to along the wall, out of it, and up. */
const PARTS = [
  [-0.585, -0.51, 2.3, 3.32, 0, 2.14], // cheeks
  [0.51, 0.585, 2.3, 3.32, 0, 2.14],
  [-0.593, -0.502, 3.31, 3.352, 0, 2.16], // posts
  [0.502, 0.593, 3.31, 3.352, 0, 2.16],
  [-0.67, 0.67, 2.05, 3.47, 2.14, 2.21], // roof
  [-0.685, 0.685, 2.05, 3.485, 2.21, 2.222],
  [-0.56, 0.56, 2.3, 3.36, 0, 0.035], // step
  [-0.51, 0.51, 3.095, 3.14, 0.035, 2.13], // door
  [-0.425, -0.403, 3.168, 3.19, 0.86, 1.32], // handle
];
const at = (side: number, out: number, up: number) => new Vector3().addScaledVector(SIDE, side / R).addScaledVector(OUT, out / R).setY(up / R);

/** The porch where it belongs, ready to wear its part of a photo (see PhotoPieces). */
export function porchGeometry() {
  const pos: number[] = [];
  const index: number[] = [];
  // Corners of a box by bit: 1 = right, 2 = out, 4 = up. Seen from outside, every face runs anticlockwise.
  const faces = [[2, 3, 7, 6], [1, 0, 4, 5], [3, 1, 5, 7], [0, 2, 6, 4], [6, 7, 5, 4], [0, 1, 3, 2]];
  for (const [x0, x1, o0, o1, u0, u1] of PARTS)
    for (const face of faces) {
      const n = pos.length / 3;
      for (const k of face) pos.push(...at(k & 1 ? x1 : x0, k & 2 ? o1 : o0, k & 4 ? u1 : u0).toArray());
      index.push(n, n + 1, n + 2, n, n + 2, n + 3);
    }
  const count = pos.length / 3;
  const g = new BufferGeometry();
  const own = new BufferAttribute(new Float32Array(pos), 3);
  g.setAttribute('position', own);
  g.setAttribute('aRest', own);
  g.setAttribute('aFlip', own);
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(count * 3).fill(0.5), 3));
  g.setAttribute('aInfo', new BufferAttribute(new Float32Array(count * 2), 2));
  g.setAttribute('aPiece', new BufferAttribute(new Float32Array(count), 1));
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
    this.home = new Matrix4().makeBasis(across, deep, new Vector3(0, 1, 0)).setPosition(at(0.8, 2.9, 0.006));
    this.matrixAutoUpdate = false;
    this.frustumCulled = false;
    this.renderOrder = -4;
  }
  private home: Matrix4;
  /** `x`, `z`: how far the porch is from its place. `strength`: 0 in the air, 1 standing on the deck. */
  place(x: number, z: number, strength: number) {
    this.matrix.copy(this.home);
    this.matrix.elements[12] += x;
    this.matrix.elements[14] += z;
    this.matrixWorldNeedsUpdate = true;
    this.material.uniforms.uStrength.value = strength;
    this.visible = strength > 0.004;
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
