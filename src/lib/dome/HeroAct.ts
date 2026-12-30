// The hero photo comes apart into its real triangles. At rest it is the photo of the timber structure;
// scrolling locks 105 cover pieces onto it, each carrying its part of the photo of the finished house; the porch
// with the front door docks onto the closed wall; then night falls and the windows light up one by one.
import { DoubleSide, Euler, Matrix4, Quaternion, Scene, Vector3, type Texture, type WebGLRenderer } from 'three';
import { mergePieces, Pose } from './batch';
import { Backdrop, hash, loadPhoto, openings, PhotoPieces, pickPiece, ramp, smooth } from './photo';
import { buildPieces, type PieceData } from './pieces';
import { CROPS, facing, fitToPhoto, photoBox, photoMatrix, refCamera, SUN } from './plate';
import { OUT, porchCover, porchGeometry, PorchShadow, SIDE } from './porch';
import type { Act } from './stage';

export interface HeroPhotos {
  frame: string;
  ghost: string;
  house: string;
  night: string;
  /** The front wall before the porch goes on (left half) and the porch by itself (right half). */
  door: string;
}
/** The scroll through the scene, 0 to 1: when the cover goes on and when night falls. */
export const CLADDING = [0.12, 0.62] as const;
export const NIGHTFALL = [0.7, 0.96] as const;
/** Within the cladding: how long one panel is in the air, when the last one lands, when the porch sets off. */
const FLIGHT = 0.21;
const LAST = 0.86;
const PORCH = 0.8;
/** Where the panels find their photo. */
const [HOUSE, WALL, DOOR] = [0, 2, 3];
const CEILING = 2; // height that no flying panel passes, in sphere radii
const ONE = new Vector3(1, 1, 1);

export class HeroAct implements Act {
  /** Scroll position through the scene, 0 to 1. Set by the page. */
  target = 0;
  ready = false;
  private p = 0;
  private scene = new Scene();
  private camera = refCamera();
  private pieces: PieceData[] = buildPieces();
  private poseFrames = new Pose(105);
  private posePanels = new Pose(105);
  private poseHoles = new Pose(105);
  private posePorch = new Pose(1);
  private frames: PhotoPieces;
  private panels: PhotoPieces;
  private holes: PhotoPieces;
  private porch: PhotoPieces;
  private shadow = new PorchShadow();
  private backdrop = new Backdrop();
  private rest: Matrix4[];
  private order: number[]; // place in the building order, 0 to 1
  private wall: boolean[]; // the porch ends up in front of it
  private glass: boolean[];
  private front: boolean[]; // faces the camera
  private slim: boolean[]; // faces the camera, but so nearly edge on that its part of the photo is a smear
  private loose: Quaternion[]; // how each panel hangs in the air: outside towards the camera
  private sunny: number[]; // sunlight on each panel's part of the photo
  private pop = new Float32Array(105);
  private popTo = new Float32Array(105);
  private hovered = -1;
  private ripple = -1; // seconds since the ripple started, or -1
  private strength = 1;
  private quiet = 0;
  private dirty = true;
  private photos: Partial<Record<keyof HeroPhotos, Texture>> = {};
  private w = 1;
  private h = 1;

  constructor(
    readonly host: HTMLElement,
    private image: HTMLImageElement,
    private tall: () => boolean,
    private onCount: (locked: number) => void,
  ) {
    const g = this.pieces;
    const photo = photoMatrix(CROPS.wide);
    this.rest = g.map((p) => new Matrix4().fromArray(p.rest));
    const towards = g.map((p) => facing(p, this.camera));
    this.front = towards.map((c) => c > 0);
    this.slim = towards.map((c) => c > 0 && c < 0.42);
    this.glass = g.map((p) => p.corners.some((c) => Math.abs(c[1] - 0.63) < 0.02 && Math.hypot(c[0], c[2]) > 0.8 && isPentagon(c)));
    const cover = porchCover(g);
    this.wall = cover.map((share) => share > 0);
    // A panel whose own part of the photo can't be read from where it flies wears that of one that can.
    const clear = g.filter((_, i) => towards[i] > 0.8 && cover[i] < 0.02);
    const standIn = g.map((_, i) => {
      const like = clear.filter((q) => this.glass[q.index] === this.glass[i]);
      return like[Math.floor(hash(i, 8) * like.length)].index;
    });
    this.sunny = g.map((p, i) => new Vector3(...(this.front[i] && !this.slim[i] ? p : g[standIn[i]]).normal).dot(SUN));
    this.loose = g.map((_, i) => new Quaternion().setFromEuler(new Euler((hash(i, 1) - 0.5) * 1.1, (hash(i, 2) - 0.5) * 1.3, (hash(i, 3) - 0.5) * 2.6)));
    this.frames = new PhotoPieces(mergePieces(g, (p) => p.frame), this.poseFrames, photo, DoubleSide);
    this.panels = new PhotoPieces(mergePieces(g, (p) => p.panel, standIn, this.glass), this.posePanels, photo.clone());
    this.panels.material.transparent = true; // the panes, while they are in the air
    this.holes = openings(g, this.poseHoles, photo.clone());
    this.porch = new PhotoPieces(porchGeometry(), this.posePorch, photo.clone());
    this.scene.add(this.backdrop, this.holes, this.shadow, this.frames, this.porch, this.panels);
    // Ring by ring from the deck, sweeping round each ring towards the viewer.
    this.order = g.map((p) => {
      const ring = g.filter((q) => q.ring === p.ring);
      const back = Math.abs(Math.atan2(p.centroid[0], p.centroid[2]));
      const rank = ring.filter((q) => Math.abs(Math.atan2(q.centroid[0], q.centroid[2])) > back).length;
      const before = g.filter((q) => q.ring < p.ring).length;
      return (before + rank) / 105;
    });
    for (let i = 0; i < 105; i++) this.poseHoles.setMatrix(i, this.rest[i]);
    this.posePorch.setState(0, 0, DOOR, DOOR, 1, 0);
  }

  /** The two photos needed at rest come first; the rest can follow later. */
  async load(urls: HeroPhotos) {
    const crop = this.tall() ? CROPS.tall : CROPS.wide;
    const m = photoMatrix(crop);
    for (const layer of [this.frames, this.panels, this.holes, this.porch]) {
      layer.setPhoto(m);
      layer.setPart(WALL, crop, CROPS.door, 0);
      layer.setPart(DOOR, crop, CROPS.door, 1);
    }
    const get = async (k: keyof HeroPhotos) => (this.photos[k] = await loadPhoto(urls[k]));
    const [frame, ghost] = await Promise.all([get('frame'), get('ghost')]);
    this.frames.setSource(0, frame);
    this.holes.setSource(0, ghost);
    this.panels.setSource(1, ghost); // what the windows on the far side look out on
    this.backdrop.set('A', ghost);
    this.ready = true;
    this.dirty = true;
    const [house, night, door] = await Promise.all([get('house'), get('night'), get('door')]);
    for (const layer of [this.panels, this.porch]) {
      layer.setSource(HOUSE, house, night);
      layer.setSource(WALL, door);
      layer.setSource(DOOR, door);
    }
    this.holes.setSource(1, house, night);
    this.holes.setSource(WALL, door);
    this.backdrop.set('B', house, night);
    this.dirty = true;
  }

  /** A wave of triangles loosening and locking again. */
  shiver(strength = 1) {
    if (this.ripple < 0) {
      this.ripple = 0;
      this.strength = strength;
    }
  }

  hover(x: number, y: number) {
    const i = this.p < 0.03 ? pickPiece(this.pieces, this.camera, x, y, this.w, this.h) : -1;
    if (i !== this.hovered) {
      if (this.hovered >= 0) this.popTo[this.hovered] = 0;
      if (i >= 0) this.popTo[i] = 0.085;
      this.hovered = i;
      this.dirty = true;
    }
    return i >= 0 ? this.pieces[i] : null;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const crop = this.tall() ? CROPS.tall : CROPS.wide;
    const box = photoBox(this.image, crop, w, h);
    fitToPhoto(this.camera, crop, box, w, h);
    this.backdrop.fit(crop, box, w, h);
    this.dirty = true;
  }

  update(_time: number, dt: number) {
    if (!this.ready) return false;
    // Follow the scroll with a little inertia.
    const before = this.p;
    this.p += (this.target - this.p) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.target - this.p) < 0.0004) this.p = this.target;
    let moving = this.dirty || this.p !== before;
    this.dirty = false;

    // At rest something small still happens: every few seconds a ripple runs over the structure.
    this.quiet = this.p < 0.01 && this.hovered < 0 ? this.quiet + dt : 0;
    if (this.quiet > 6.5) {
      this.shiver(0.45);
      this.quiet = 0;
    }
    if (this.ripple >= 0) {
      this.ripple += dt;
      if (this.ripple > 2.2) this.ripple = -1;
      moving = true;
    }
    for (let i = 0; i < 105; i++) {
      const d = this.popTo[i] - this.pop[i];
      if (Math.abs(d) > 1e-4) {
        this.pop[i] += d * (1 - Math.exp(-dt * 14));
        moving = true;
      } else this.pop[i] = this.popTo[i];
    }
    if (!moving) return false;
    this.pose();
    return true;
  }

  private pose() {
    const clad = ramp(...CLADDING, this.p);
    const night = ramp(...NIGHTFALL, this.p);
    const dusk = smooth(0, 0.62, night);
    const m = new Matrix4();
    const q = new Quaternion();
    const pos = new Vector3();
    const scale = new Vector3();
    const n = new Vector3();
    const eye = new Vector3();
    const seated = clad >= 1;
    let locked = 0;
    for (let i = 0; i < 105; i++) {
      const piece = this.pieces[i];
      n.fromArray(piece.normal);
      const rest = this.rest[i];

      // Structure triangle: pushed out along its normal by the pointer or the ripple.
      let out = this.pop[i];
      if (this.ripple >= 0) {
        const t = this.ripple - this.order[i] * 1.15;
        if (t > 0 && t < 0.7) out += Math.sin((t / 0.7) * Math.PI) * 0.05 * this.strength;
      }
      const start = this.order[i] * (LAST - FLIGHT);
      const t = ramp(start, start + FLIGHT, clad);
      const home = t >= 1;
      // Behind a panel that is home the whole triangle shows the finished house, so no joint glints through.
      this.poseHoles.setState(i, 0, home && this.front[i] ? (this.wall[i] ? WALL : 1) : 0, 0, 1, 0);
      m.copy(rest);
      m.elements[12] += n.x * out;
      m.elements[13] += n.y * out;
      m.elements[14] += n.z * out;
      if (seated || (home && this.front[i])) m.makeScale(0, 0, 0);
      this.poseFrames.setMatrix(i, m);
      this.poseFrames.setState(i, 0, 0, 0, 1, i === this.hovered ? Math.min(1, this.pop[i] / 0.05) : 0);
      this.poseFrames.setState(i, 1, 0, 0, 0, 0);

      // Cover panel: flies in with its outside to the camera, turns over into place and clicks into its frame.
      // The far side is seen from inside: in the shade, but for the walls that the low sun reaches.
      let light = this.front[i] ? 1 : 0.8 + 0.3 * Math.max(0, -n.dot(SUN));
      let other = this.front[i] ? 0 : 1;
      let clear = this.front[i] ? 0 : 1; // how far you can see through a pane
      if (t <= 0) {
        this.posePanels.setMatrix(i, m.makeScale(0, 0, 0));
      } else if (home) {
        locked++;
        if (seated && !this.front[i]) m.makeScale(0, 0, 0);
        else m.copy(rest);
        this.posePanels.setMatrix(i, m);
      } else {
        const away = Math.pow(1 - t, 3);
        const press = t > 0.86 ? Math.sin(((t - 0.86) / 0.14) * Math.PI) * 0.012 : 0;
        rest.decompose(pos, q, scale);
        const turned = smooth(0.14, 0.92, t);
        q.slerpQuaternions(this.loose[i], q, turned);
        const height = pos.y;
        pos.addScaledVector(n, away * (1.2 + hash(i, 4) * 1.1) + press);
        pos.x += away * n.y * (hash(i, 9) - 0.5) * 2.4;
        pos.z += away * (this.front[i] ? hash(i, 7) * 1.4 : 0);
        // However far up they come from, they stay below the words in the sky.
        const free = CEILING - height;
        pos.y = height + free * (1 - Math.exp(-(pos.y - height + away * (0.3 + hash(i, 5) * 0.75)) / free));
        scale.copy(ONE).multiplyScalar(smooth(0, 0.3, t));
        m.compose(pos, q, scale);
        this.posePanels.setMatrix(i, m);
        // Sun on whichever side shows, going over to how the photo has it as the panel settles.
        n.set(0, 0, 1).applyQuaternion(q);
        const outside = n.dot(eye.copy(this.camera.position).sub(pos)) > 0;
        const sun = outside ? 1.06 + (n.dot(SUN) - this.sunny[i]) * 0.4 : 0.94 - n.dot(SUN) * 0.3;
        light += (Math.min(1.35, Math.max(0.78, sun)) - light) * (1 - smooth(0.78, 1, t));
        if (this.slim[i]) other = 1 - smooth(0.86, 0.98, t);
        if (this.front[i]) clear = 1 - smooth(0.84, 1, t);
      }
      const lamp = this.glass[i] ? smooth(0.38 + hash(i, 6) * 0.45, 0.46 + hash(i, 6) * 0.45, night) : dusk;
      this.posePanels.setState(i, 0, this.wall[i] ? WALL : HOUSE, this.glass[i] ? 1 : -1, light, this.glass[i] ? -clear : 0);
      this.posePanels.setState(i, 1, lamp, this.glass[i] ? dusk : 0, other, this.glass[i] ? 0.09 : 0);
    }
    this.holes.visible = clad < 1;
    this.frames.visible = clad < 1;
    this.dock(ramp(PORCH, 1, clad));
    const settled = smooth(0.95, 1, clad);
    this.panels.settle(settled);
    this.porch.settle(settled);
    // With the porch in its place, the finished house's shadow fades in on the ground. The hairline of trim
    // around the roof comes as soon as the last panel is on: half faded it would read as a grey outline against the sky.
    this.backdrop.blend(settled, dusk, clad < LAST ? 0 : 1);
    this.onCount(locked);
  }

  /** The porch comes in from the right, lines up with the door's place in the wall, slides home and clicks. */
  private dock(t: number) {
    this.porch.visible = t > 0 && t < 1;
    const aside = Math.pow(1 - ramp(0, 0.74, t), 2.6);
    const ahead = 1 - smooth(0.42, 0.94, t);
    const press = t > 0.92 ? Math.sin(((t - 0.92) / 0.08) * Math.PI) * 0.008 : 0;
    const up = 0.09 * smooth(0, 0.5, ahead) * (0.5 + 0.5 * aside) + 0.12 * aside;
    const by = new Vector3().addScaledVector(SIDE, aside * 2.3).addScaledVector(OUT, ahead * 0.44 - press);
    const m = new Matrix4()
      .makeTranslation(OUT.x + by.x, up, OUT.z + by.z)
      .multiply(new Matrix4().makeRotationY(-aside * 0.16))
      .multiply(new Matrix4().makeTranslation(-OUT.x, 0, -OUT.z));
    this.posePorch.setMatrix(0, m);
    this.shadow.place(by.x, by.z, this.porch.visible ? (1 - smooth(0.02, 0.2, up)) * (1 - smooth(0.96, 1, t)) : 0);
  }

  draw(renderer: WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }
}

/** Vertices where five triangles meet, at window height. */
export function isPentagon(c: readonly number[]) {
  const az = (Math.atan2(c[0], c[2]) * 180) / Math.PI;
  return [-22.3, 49.7, 121.7, -166.3, -94.3].some((a) => Math.abs(((az - a + 540) % 360) - 180) < 2);
}
