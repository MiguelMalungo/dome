// The camera behind every exterior photo. The photos are renders of this same dome
// (scripts/photos/blender/scene.py, REF), so a live camera set up here lines up with them pixel for
// pixel: each 3D triangle can carry its own piece of the photograph.
import { MathUtils, Matrix4, PerspectiveCamera, Vector3 } from 'three';
import type { PieceData } from './pieces';

/** Keep in step with REF in scripts/photos/blender/scene.py. Lengths in sphere radii. */
export const REF = { target: 0.5, elevation: 2, distance: 7, fov: 40, x: 0.68, y: 0.5 };
/** Height of the horizon in the square master render, from the top. */
export const HORIZON = REF.y - Math.tan(MathUtils.degToRad(REF.elevation)) / (2 * Math.tan(MathUtils.degToRad(REF.fov / 2)));

/** Part of the square master render that a delivered photo shows, in fractions of its side. */
export interface Crop {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Keep in step with CROPS in scripts/photos/plates.mjs. */
export const CROPS = {
  wide: { x: 0, y: 0.06, w: 1, h: 0.69 },
  tall: { x: 0.43, y: 0, w: 0.5, h: 1 },
  cover: { x: 0.36, y: 0.26, w: 0.64, h: 0.5 },
} satisfies Record<string, Crop>;

export function refCamera() {
  const camera = new PerspectiveCamera(REF.fov, 1, 0.5, 60);
  const el = MathUtils.degToRad(REF.elevation);
  camera.position.set(0, REF.target + Math.sin(el) * REF.distance, Math.cos(el) * REF.distance);
  camera.lookAt(0, REF.target, 0);
  camera.updateMatrixWorld();
  return camera;
}

/** Where the browser puts an `object-fit: cover` photo inside its w × h box, in CSS pixels. */
export interface PhotoBox {
  /** Side of the whole square master at this size. */
  side: number;
  x: number;
  y: number;
}
export function photoBox(img: HTMLImageElement, crop: Crop, w: number, h: number): PhotoBox {
  const side = Math.max(w / crop.w, h / crop.h);
  const at = (v: string, free: number) => (v.endsWith('%') ? (free * parseFloat(v)) / 100 : parseFloat(v));
  const [x, y] = getComputedStyle(img).objectPosition.split(' ');
  return { side, x: at(x, w - side * crop.w), y: at(y, h - side * crop.h) };
}

/** Frames the camera exactly like the photo is framed on the page. */
export function fitToPhoto(camera: PerspectiveCamera, crop: Crop, box: PhotoBox, w: number, h: number) {
  const { side, x, y } = box;
  camera.setViewOffset(side, side, -(x + (REF.x - 0.5 - crop.x) * side), -(y + (REF.y - 0.5 - crop.y) * side), w, h);
}

/** Dome space → position in the delivered photo: (0, 0) top left, (1, 1) bottom right, after dividing by w. */
export function photoMatrix(crop: Crop) {
  const camera = refCamera();
  camera.updateProjectionMatrix();
  const toCrop = new Matrix4().set(
    0.5 / crop.w, 0, 0, (0.5 + REF.x - 0.5 - crop.x) / crop.w,
    0, -0.5 / crop.h, 0, (0.5 + REF.y - 0.5 - crop.y) / crop.h,
    0, 0, 1, 0,
    0, 0, 0, 1,
  );
  return toCrop.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
}

/** The porch with the front door, in metres on the D’OME 6. Keep in step with the porch in scripts/photos/blender/scene.py. */
const PORCH = { azimuth: 13.7, half: 0.6, near: 2.3, far: 3.47, top: 2.22, radius: 3.046 };
/** How much of each triangle the porch covers in the photos, 0 to 1. The far side of the dome counts as 0. */
export function porchCover(pieces: PieceData[]) {
  const camera = refCamera();
  const az = MathUtils.degToRad(PORCH.azimuth);
  const out = new Vector3(Math.sin(az), 0, Math.cos(az));
  const side = new Vector3(Math.cos(az), 0, -Math.sin(az));
  const [lo, hi] = [new Vector3(1, 1, 1), new Vector3(-1, -1, -1)];
  for (const r of [PORCH.near, PORCH.far])
    for (const x of [-PORCH.half, PORCH.half])
      for (const y of [0, PORCH.top]) {
        const p = new Vector3().addScaledVector(out, r).addScaledVector(side, x).setY(y).divideScalar(PORCH.radius).project(camera);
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
/** How squarely a triangle in place faces the camera: 1 straight on, 0 edge on, negative on the far side. */
export function facing(piece: PieceData, camera: PerspectiveCamera) {
  const to = camera.position.clone().sub(new Vector3(...piece.centroid)).normalize();
  return to.dot(new Vector3(...piece.normal));
}

/** Where the low sun stands in the photos, seen from the dome. */
export const SUN = (() => {
  const az = MathUtils.degToRad(-68);
  const el = MathUtils.degToRad(11);
  return new Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
})();
