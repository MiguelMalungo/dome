// Building blocks for "a photograph whose triangles are real": textures, the background, and meshes
// that paint each piece with the part of the photo it covers when it is in place.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  NoColorSpace,
  Ray,
  ShaderMaterial,
  Texture,
  Vector3,
  Vector4,
  type PerspectiveCamera,
  type Side,
  FrontSide,
} from 'three';
import { POSE_GLSL, type Pose } from './batch';
import { PANEL, type PieceData } from './pieces';
import { HORIZON, type Crop, type PhotoBox } from './plate';

const blank = (() => {
  const t = new DataTexture(new Uint8Array([20, 42, 34, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
})();

/** Decodes off the main thread. Colours stay exactly as delivered; row 0 is the top of the photo. */
export async function loadPhoto(url: string): Promise<Texture> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  const bitmap = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const t = new Texture(bitmap as unknown as HTMLImageElement);
  t.flipY = false;
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const PIECE_VERT = /* glsl */ `
  ${POSE_GLSL}
  uniform mat4 uPhoto;
  uniform float uOpenings;
  attribute vec3 aRest;
  attribute vec3 aFlip;
  attribute vec3 aStand;
  attribute vec3 aEdge;
  attribute vec2 aInfo;
  varying vec3 vFront;
  varying vec3 vBack;
  varying vec3 vStand;
  varying vec3 vEdge;
  varying float vInside;
  varying vec2 vPlane;
  varying vec4 vS;
  varying vec4 vN;
  void main() {
    vPlane = position.xy + aPiece;
    vS = pieceState(0);
    vN = pieceState(1);
    vFront = (uPhoto * vec4(aRest, 1.0)).xyw;
    vBack = (uPhoto * vec4(aFlip, 1.0)).xyw;
    vStand = (uPhoto * vec4(aStand, 1.0)).xyw;
    vEdge = aEdge;
    vInside = aInfo.x;
    gl_Position = projectionMatrix * viewMatrix * pieceMatrix() * vec4(position, 1.0);
    // An opening showing photo 0 lies behind everything; one showing photo 1 seals its triangle.
    if (uOpenings > 0.5 && vS.x < 0.5) gl_Position.z = gl_Position.w * 0.99999;
  }
`;
// State 0: photo on the outside, photo on the inside (-1 = bare lining), light, highlight.
// State 1: night (0 to 1), dim (a window at dusk before its lamp is lit), how much the outside wears another
// piece's part of the photo (for pieces the camera only sees edge on or from behind), and the width of the
// wooden frame around a window seen from inside (0 = none; a third reaches the middle).
const PIECE_FRAG = /* glsl */ `
  precision highp float;
  uniform sampler2D tDay0, tDay1, tDay2, tDay3, tDay4, tNight0, tNight1, tNight2, tNight3, tNight4;
  uniform vec3 uLining, uAccent;
  varying vec3 vFront;
  varying vec3 vBack;
  varying vec3 vStand;
  varying vec3 vEdge;
  varying float vInside;
  varying vec2 vPlane;
  varying vec4 vS;
  varying vec4 vN;
  // The bare inside of a panel: pressed wood strands lying every which way.
  vec3 board() {
    float v = 0.5;
    for (int k = 0; k < 4; k++) {
      float a = float(k) * 0.83 + 0.35;
      vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a)) * vPlane * vec2(16.0, 74.0);
      vec2 cell = floor(q + float(k) * 7.7);
      float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
      if (h > 0.45) v = fract(h * 13.7);
    }
    return uLining * (0.86 + 0.26 * v);
  }
  vec3 pick(int src, vec2 uv, vec2 dx, vec2 dy) {
    vec3 day, night;
    if (src == 0) { day = textureGrad(tDay0, uv, dx, dy).rgb; night = textureGrad(tNight0, uv, dx, dy).rgb; }
    else if (src == 1) { day = textureGrad(tDay1, uv, dx, dy).rgb; night = textureGrad(tNight1, uv, dx, dy).rgb; }
    else if (src == 2) { day = textureGrad(tDay2, uv, dx, dy).rgb; night = textureGrad(tNight2, uv, dx, dy).rgb; }
    else if (src == 3) { day = textureGrad(tDay3, uv, dx, dy).rgb; night = textureGrad(tNight3, uv, dx, dy).rgb; }
    else { day = textureGrad(tDay4, uv, dx, dy).rgb; night = textureGrad(tNight4, uv, dx, dy).rgb; }
    day *= mix(vec3(1.0), vec3(0.15, 0.24, 0.33), vN.y);
    return mix(day, night, vN.x);
  }
  void main() {
    vec2 front = vFront.xy / vFront.z;
    vec2 back = vBack.xy / vBack.z;
    vec2 stand = vStand.xy / max(vStand.z, 1e-4);
    vec2 fx = dFdx(front), fy = dFdy(front), bx = dFdx(back), by = dFdy(back), sx = dFdx(stand), sy = dFdy(stand);
    bool inside = vInside > 0.5;
    int src = int(floor((inside ? vS.y : vS.x) + 0.5));
    vec3 c;
    if (src < 0) c = board() * mix(1.0, 0.2, vN.x);
    else if (inside) {
      c = pick(src, back, bx, by);
      if (vN.w > 0.0) c = mix(board(), c * vec3(0.9, 0.96, 0.97), step(vN.w, min(vEdge.x, min(vEdge.y, vEdge.z))));
    } else {
      c = pick(src, front, fx, fy);
      if (vN.z > 0.0) c = mix(c, pick(src, stand, sx, sy), vN.z);
    }
    c *= vS.z;
    if (vS.w > 0.0) {
      vec3 a = min(vEdge, 1.0 - vEdge) / max(fwidth(vEdge), 1e-5);
      float line = 1.0 - smoothstep(2.0, 3.4, min(a.x, min(a.y, a.z)));
      c = mix(c * (1.0 + 0.12 * vS.w), uAccent, line * vS.w);
    }
    gl_FragColor = vec4(c, 1.0);
  }
`;

const SOURCES = 5;

/** One draw call with every piece, each painted with its part of a photo. */
export class PhotoPieces extends Mesh<BufferGeometry, ShaderMaterial> {
  constructor(geometry: BufferGeometry, pose: Pose, photo: Matrix4, side: Side = FrontSide) {
    const uniforms: Record<string, { value: unknown }> = {
      uPose: { value: pose.texture },
      uPhoto: { value: photo },
      uOpenings: { value: 0 },
      uLining: { value: new Color().setRGB(0.84, 0.61, 0.37) },
      uAccent: { value: new Color().setRGB(0.89, 0.68, 0.26) },
    };
    for (let i = 0; i < SOURCES; i++) {
      uniforms[`tDay${i}`] = { value: blank };
      uniforms[`tNight${i}`] = { value: blank };
    }
    super(geometry, new ShaderMaterial({ uniforms, vertexShader: PIECE_VERT, fragmentShader: PIECE_FRAG, side }));
    this.frustumCulled = false;
  }
  setSource(i: number, day: Texture | null, night: Texture | null = day) {
    this.material.uniforms[`tDay${i}`].value = day ?? blank;
    this.material.uniforms[`tNight${i}`].value = night ?? day ?? blank;
  }
  setPhoto(m: Matrix4) {
    (this.material.uniforms.uPhoto.value as Matrix4).copy(m);
  }
}

/** The photo behind everything: a full-screen triangle blending photo A into photo B, by day and by night. The sky can go first. */
export class Backdrop extends Mesh<BufferGeometry, ShaderMaterial> {
  constructor() {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    super(
      g,
      new ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: { tA: { value: blank }, tAn: { value: blank }, tB: { value: blank }, tBn: { value: blank }, uB: { value: 0 }, uSky: { value: 0 }, uHorizon: { value: 0.5 }, uNight: { value: 0 }, uBox: { value: new Vector4(0, 0, 1, 1) } },
        vertexShader: /* glsl */ `
          uniform vec4 uBox;
          varying vec2 vUv;
          void main() {
            vec2 s = vec2(position.x, -position.y) * 0.5 + 0.5;
            vUv = uBox.xy + s * uBox.zw;
            gl_Position = vec4(position.xy, 1.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          precision highp float;
          uniform sampler2D tA, tAn, tB, tBn;
          uniform float uB, uSky, uHorizon, uNight;
          varying vec2 vUv;
          void main() {
            vec3 a = mix(texture2D(tA, vUv).rgb, texture2D(tAn, vUv).rgb, uNight);
            vec3 b = mix(texture2D(tB, vUv).rgb, texture2D(tBn, vUv).rgb, uNight);
            gl_FragColor = vec4(mix(a, b, mix(uSky, uB, smoothstep(uHorizon - 0.01, uHorizon + 0.05, vUv.y))), 1.0);
          }`,
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = -10;
  }
  set(slot: 'A' | 'B', day: Texture | null, night: Texture | null = day) {
    this.material.uniforms[`t${slot}`].value = day ?? blank;
    this.material.uniforms[`t${slot}n`].value = night ?? day ?? blank;
  }
  blend(b: number, night: number, sky = b) {
    this.material.uniforms.uB.value = b;
    this.material.uniforms.uSky.value = sky;
    this.material.uniforms.uNight.value = night;
  }
  /** Same framing as the photo on the page. */
  fit(crop: Crop, box: PhotoBox, w: number, h: number) {
    const [pw, ph] = [box.side * crop.w, box.side * crop.h];
    this.material.uniforms.uBox.value.set(-box.x / pw, -box.y / ph, w / pw, h / ph);
    this.material.uniforms.uHorizon.value = (HORIZON - crop.y) / crop.h;
  }
}

/** The openings: flat triangles showing what is behind a piece while it is out of place. */
export function openings(pieces: PieceData[], pose: Pose, photo: Matrix4) {
  const mesh = new PhotoPieces(holeGeometry(pieces), pose, photo);
  mesh.material.uniforms.uOpenings.value = 1;
  mesh.renderOrder = -5;
  return mesh;
}
function holeGeometry(pieces: PieceData[]) {
  const pos: number[] = [];
  const rest: number[] = [];
  const piece: number[] = [];
  const m = new Matrix4();
  const v = new Vector3();
  for (const p of pieces) {
    m.fromArray(p.rest);
    // Neighbours lie in different planes: a little overlap closes the hairline between them.
    const k = 1 + 0.009 / p.inradius;
    for (const [ox, oy] of p.outline) {
      const [x, y] = [ox * k, oy * k];
      pos.push(x, y, PANEL);
      v.set(x, y, PANEL).applyMatrix4(m);
      rest.push(v.x, v.y, v.z);
      piece.push(p.index);
    }
  }
  const n = pos.length / 3;
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aRest', new BufferAttribute(new Float32Array(rest), 3));
  g.setAttribute('aFlip', new BufferAttribute(new Float32Array(rest), 3));
  g.setAttribute('aEdge', new BufferAttribute(new Float32Array(n * 3).fill(0.5), 3));
  g.setAttribute('aInfo', new BufferAttribute(new Float32Array(n * 2), 2));
  g.setAttribute('aPiece', new BufferAttribute(new Float32Array(piece), 1));
  return g;
}

/** The front triangle under a point of the canvas (CSS pixels), or -1. */
export function pickPiece(pieces: PieceData[], camera: PerspectiveCamera, x: number, y: number, w: number, h: number) {
  const o = new Vector3().setFromMatrixPosition(camera.matrixWorld);
  const d = new Vector3((x / w) * 2 - 1, 1 - (y / h) * 2, 0.5).unproject(camera).sub(o).normalize();
  const ray = new Ray(o, d);
  const [a, b, c, hit] = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  let best = -1;
  let near = Infinity;
  for (const p of pieces) {
    if (p.normal[0] * d.x + p.normal[1] * d.y + p.normal[2] * d.z > -0.02) continue;
    a.fromArray(p.corners[0]);
    b.fromArray(p.corners[1]);
    c.fromArray(p.corners[2]);
    if (!ray.intersectTriangle(a, b, c, false, hit)) continue;
    const dist = hit.distanceToSquared(o);
    if (dist < near) {
      near = dist;
      best = p.index;
    }
  }
  return best;
}

export const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const ramp = (a: number, b: number, x: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
/** Stable pseudo-random number per piece. */
export const hash = (i: number, k: number) => {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
