// All 105 pieces in one draw call: merged geometry plus a small texture with each piece's position
// and state, read in the vertex shader. Several meshes (solid, shadow) can share the same pose.
import { BufferAttribute, BufferGeometry, DataTexture, FloatType, Matrix4, NearestFilter, RGBAFormat, Vector3 } from 'three';
import { FLIP_Z, type Mesh as PieceMesh, type PieceData } from './pieces';

const COLS = 6; // 4 matrix columns + 2 state vectors

export class Pose {
  readonly data: Float32Array;
  readonly texture: DataTexture;
  constructor(readonly count: number) {
    this.data = new Float32Array(count * COLS * 4);
    this.texture = new DataTexture(this.data, COLS, count, RGBAFormat, FloatType);
    this.texture.minFilter = this.texture.magFilter = NearestFilter;
    this.texture.needsUpdate = true;
  }
  setMatrix(i: number, m: Matrix4) {
    this.data.set(m.elements, i * COLS * 4);
    this.texture.needsUpdate = true;
  }
  /** Two free vectors per piece; each shader documents what it reads from them. */
  setState(i: number, slot: 0 | 1, x: number, y: number, z: number, w: number) {
    const o = (i * COLS + 4 + slot) * 4;
    this.data[o] = x;
    this.data[o + 1] = y;
    this.data[o + 2] = z;
    this.data[o + 3] = w;
    this.texture.needsUpdate = true;
  }
}

/** GLSL: the piece's matrix and state in the vertex shader. */
export const POSE_GLSL = /* glsl */ `
  uniform highp sampler2D uPose;
  attribute float aPiece;
  mat4 pieceMatrix() {
    int i = int(aPiece + 0.5);
    return mat4(texelFetch(uPose, ivec2(0, i), 0), texelFetch(uPose, ivec2(1, i), 0), texelFetch(uPose, ivec2(2, i), 0), texelFetch(uPose, ivec2(3, i), 0));
  }
  vec4 pieceState(int slot) {
    return texelFetch(uPose, ivec2(4 + slot, int(aPiece + 0.5)), 0);
  }
`;

/**
 * Merges one mesh per piece. Adds where each vertex rests on the dome, as built and flipped over, and where it
 * would rest in the place of another piece (`stand`). The pieces marked `last` are drawn after all the others,
 * so that those show through them.
 */
export function mergePieces(pieces: PieceData[], pick: (p: PieceData) => PieceMesh, stand?: number[], last?: boolean[]) {
  const meshes = pieces.map(pick);
  const count = meshes.reduce((n, m) => n + m.position.length / 3, 0);
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const edge = new Float32Array(count * 3);
  const rest = new Float32Array(count * 3);
  const flip = new Float32Array(count * 3);
  const other = new Float32Array(stand ? count * 3 : 0);
  const info = new Float32Array(count * 2); // part, tint
  const piece = new Float32Array(count);
  const index: number[] = [];
  const late: number[] = [];
  const v = new Vector3();
  const m4 = new Matrix4();
  const m4b = new Matrix4();
  let o = 0;
  meshes.forEach((m, i) => {
    m4.fromArray(pieces[i].rest);
    if (stand) m4b.fromArray(pieces[stand[i]].rest);
    position.set(m.position, o * 3);
    normal.set(m.normal, o * 3);
    edge.set(m.edge, o * 3);
    const n = m.position.length / 3;
    for (let k = 0; k < n; k++) {
      const [x, y, z] = [m.position[k * 3], m.position[k * 3 + 1], m.position[k * 3 + 2]];
      v.set(x, y, z).applyMatrix4(m4).toArray(rest, (o + k) * 3);
      v.set(-x, y, FLIP_Z - z).applyMatrix4(m4).toArray(flip, (o + k) * 3);
      if (stand) v.set(x, y, z).applyMatrix4(m4b).toArray(other, (o + k) * 3);
      info[(o + k) * 2] = m.part[k];
      info[(o + k) * 2 + 1] = m.tint[k];
      piece[o + k] = i;
    }
    for (const k of m.index) (last?.[i] ? late : index).push(o + k);
    o += n;
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('aEdge', new BufferAttribute(edge, 3));
  g.setAttribute('aRest', new BufferAttribute(rest, 3));
  g.setAttribute('aFlip', new BufferAttribute(flip, 3));
  if (stand) g.setAttribute('aStand', new BufferAttribute(other, 3));
  g.setAttribute('aInfo', new BufferAttribute(info, 2));
  g.setAttribute('aPiece', new BufferAttribute(piece, 1));
  g.setIndex(index.concat(late));
  return g;
}
