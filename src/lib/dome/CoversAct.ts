// One structure, four skins, on a photo you can click: every triangle turns over on its own axis,
// the old photo on one side and the new one on the other. Any triangle can become a window.
import { Matrix4, Scene, Vector3, type WebGLRenderer } from 'three';
import { mergePieces, Pose } from './batch';
import { hash, smooth } from './curves';
import { inPentagon } from './geometry';
import { Backdrop, loadPhoto, openings, PhotoPieces, pickPiece } from './photo';
import { buildPieces, FLIP_Z, type PieceData } from './pieces';
import { CROPS, facing, fitToPhoto, photoBox, photoMatrix, refCamera, SUN } from './plate';
import { porchCover } from './porch';
import type { Act } from './stage';

export const COVERS = ['osb', 'cork', 'fabric', 'glass'] as const;
export type Cover = (typeof COVERS)[number];
export type Preset = 'none' | 'pentagons' | 'sky';
type Key = Cover | 'panes';
const SLOT: Record<Key, number> = { osb: 0, cork: 1, fabric: 2, glass: 3, panes: 4 };
const TURN = 0.85; // seconds per triangle

interface Turn {
  from: Key;
  to: Key;
  start: number;
}

export class CoversAct implements Act {
  cover: Cover = 'osb';
  ready = false;
  private night = false;
  private nightWanted = false;
  private scene = new Scene();
  private camera = refCamera();
  readonly pieces: PieceData[] = buildPieces();
  private pose = new Pose(105);
  private poseHoles = new Pose(105);
  private panels: PhotoPieces;
  private holes: PhotoPieces;
  private backdrop = new Backdrop();
  private rest: Matrix4[];
  private windows = new Array<boolean>(105).fill(false);
  private shown: Key[] = new Array(105).fill('osb');
  private turns: (Turn | null)[] = new Array(105).fill(null);
  private lift = new Float32Array(105);
  private front: boolean[];
  /** Triangles behind the porch: they blend instead of turning, so the door stays put. */
  private behindDoor: boolean[];
  private hovered = -1;
  /** Until somebody picks one, a triangle lifts by itself every few seconds, to show that they can be picked. */
  private inviting = { on: true, i: -1, wait: 1.2, turn: 0 };
  private guests: number[];
  private time = 0;
  private dusk = 0; // 0 day, 1 night; in seconds-like units while the lamps come on
  private from: Cover = 'osb';
  private fade = 1;
  private dirty = true;
  private urls: Record<string, string> = {};
  private loaded = new Map<string, Promise<void>>();
  private textures: Record<string, Awaited<ReturnType<typeof loadPhoto>>> = {};
  private w = 1;
  private h = 1;

  constructor(readonly host: HTMLElement, private image: HTMLImageElement) {
    const g = this.pieces;
    const photo = photoMatrix(CROPS.cover);
    this.rest = g.map((p) => new Matrix4().fromArray(p.rest));
    this.panels = new PhotoPieces(mergePieces(g, (p) => p.panel), this.pose, photo);
    this.holes = openings(g, this.poseHoles, photo.clone());
    this.scene.add(this.backdrop, this.holes, this.panels);
    this.front = g.map((p) => facing(p, this.camera) > 0);
    this.behindDoor = porchCover(g).map((share) => share > 0.15);
    this.guests = g.map((_, i) => i).filter((i) => facing(g[i], this.camera) > 0.6 && !this.behindDoor[i]);
    this.guests.sort((a, b) => hash(a, 4) - hash(b, 4));
    this.usePreset('pentagons', false);
  }

  /** `urls` maps "osb", "osb-night", "panes", "frame"… to photos. Night photos load when first needed. */
  async load(urls: Record<string, string>) {
    this.urls = urls;
    await Promise.all([this.need('osb'), this.need('panes'), this.need('frame')]);
    this.ready = true;
    this.dirty = true;
  }
  /** Loads the photo for a cover (and its night version if it is night) and hands it to the GPU. */
  private need(key: string): Promise<void> {
    const one = (name: string) => {
      if (!this.loaded.has(name))
        this.loaded.set(
          name,
          loadPhoto(this.urls[name]).then((t) => {
            this.textures[name] = t;
            this.wire();
          }),
        );
      return this.loaded.get(name)!;
    };
    const jobs = [one(key)];
    if (this.nightWanted && this.urls[`${key}-night`]) jobs.push(one(`${key}-night`));
    return Promise.all(jobs).then(() => undefined);
  }
  private wire() {
    const { textures: t } = this;
    for (const key of Object.keys(SLOT) as Key[]) this.panels.setSource(SLOT[key], t[key] ?? null, t[`${key}-night`] ?? null);
    this.holes.setSource(0, t.frame ?? null);
    this.backdrop.set('A', t[this.from] ?? null, t[`${this.from}-night`] ?? null);
    this.backdrop.set('B', t[this.cover] ?? null, t[`${this.cover}-night`] ?? null);
    this.dirty = true;
  }
  /** Fetch the other covers quietly so choosing one is instant. */
  prefetch() {
    for (const c of COVERS) void this.need(c);
  }

  private keyOf(i: number): Key {
    return this.cover === 'glass' ? 'glass' : this.windows[i] ? 'panes' : this.cover;
  }
  get windowCount() {
    return this.cover === 'glass' ? 105 : this.windowList.length;
  }
  /** The triangles turned into windows, by their number in the kit. */
  get windowList() {
    return this.windows.flatMap((on, i) => (on ? [i] : []));
  }

  async setCover(cover: Cover) {
    if (cover === this.cover) return;
    const was = this.cover;
    this.cover = cover;
    await this.need(cover);
    if (this.cover !== cover) return; // changed again while loading
    this.from = was;
    this.fade = 0;
    this.wire();
    this.sweep(null);
  }

  usePreset(preset: Preset, animate = true) {
    this.windows = this.pieces.map((p) => (preset === 'pentagons' ? inPentagon(p.corners) : preset === 'sky' ? p.ring >= 4 : false));
    if (animate) this.sweep(null);
    else this.shown = this.pieces.map((_, i) => this.keyOf(i));
    this.dirty = true;
  }

  /** Turns one triangle into a window, or back. */
  toggle(i: number) {
    if (this.cover === 'glass' || this.behindDoor[i]) return false;
    this.windows[i] = !this.windows[i];
    this.inviting.on = false;
    this.turn(i, 0);
    this.dirty = true;
    return true;
  }

  /** The light only changes once the night photos are here. */
  async setNight(night: boolean) {
    this.nightWanted = night;
    for (let cover: Cover | null = null; night && cover !== this.cover; ) {
      cover = this.cover;
      await Promise.all([this.need(cover), this.need('panes'), this.fade < 1 ? this.need(this.from) : null]);
    }
    if (this.nightWanted !== night) return; // changed again while loading
    this.night = night;
    this.dirty = true;
  }

  private turn(i: number, delay: number) {
    const to = this.keyOf(i);
    const current = this.turns[i];
    const from = current ? (this.time - current.start > TURN / 2 ? current.to : current.from) : this.shown[i];
    if (from === to && !current) return;
    this.turns[i] = { from, to, start: this.time + delay };
  }
  /** Every triangle that has to change turns over in a wave from the sunny side. */
  private sweep(from: number | null) {
    this.pieces.forEach((p, i) => {
      if (!this.front[i]) {
        this.shown[i] = this.keyOf(i);
        return;
      }
      const d = from === null ? (p.centroid[0] * 0.8 - p.centroid[1] * 0.45 + 1.2) / 2.2 : 0;
      this.turn(i, Math.max(0, d) * 0.85 + hash(i, 1) * 0.08);
    });
    this.dirty = true;
  }

  /** The triangle at a point of the photo that can become a window, or -1. */
  pick(x: number, y: number) {
    const i = pickPiece(this.pieces, this.camera, x, y, this.w, this.h);
    return i >= 0 && !this.behindDoor[i] && this.cover !== 'glass' ? i : -1;
  }
  hover(x: number, y: number) {
    const i = this.pick(x, y);
    if (i !== this.hovered) this.dirty = true;
    this.hovered = i;
    return i;
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    const box = photoBox(this.image, CROPS.cover, w, h);
    fitToPhoto(this.camera, CROPS.cover, box, w, h);
    this.backdrop.fit(CROPS.cover, box, w, h);
    this.dirty = true;
  }

  /** Lifts one triangle for a moment, then waits. Quiet while anything else is going on. */
  private invite(dt: number) {
    const v = this.inviting;
    if (!v.on || this.cover === 'glass' || this.hovered >= 0 || this.turns.some(Boolean)) {
      v.i = -1;
      v.wait = 2.4;
      return;
    }
    v.wait -= dt;
    if (v.wait > 0) return;
    const c = new Vector3();
    const next = () => this.guests[v.turn++ % this.guests.length];
    const good = (i: number) => {
      c.fromArray(this.pieces[i].centroid).project(this.camera);
      return !this.windows[i] && Math.abs(c.x) < 0.8 && Math.abs(c.y) < 0.8;
    };
    let i = -1;
    if (v.i < 0) for (let k = 0; k < this.guests.length && i < 0; k++) if (!good((i = next()))) i = -1;
    v.i = i;
    v.wait = i < 0 ? 2.4 : 0.8;
  }

  update(_time: number, dt: number) {
    if (!this.ready) return false;
    this.time += dt;
    let moving = this.dirty;
    this.dirty = false;
    this.invite(dt);
    const goal = this.night ? 1 : 0;
    if (this.dusk !== goal) {
      this.dusk = this.night ? Math.min(1, this.dusk + dt / 2.2) : Math.max(0, this.dusk - dt / 1.1);
      moving = true;
    }
    if (this.fade < 1) {
      this.fade = Math.min(1, this.fade + dt / 1.5);
      moving = true;
    }
    for (let i = 0; i < 105; i++) {
      const to = i === this.hovered || i === this.inviting.i ? 1 : 0;
      if (this.lift[i] !== to) {
        this.lift[i] += (to - this.lift[i]) * (1 - Math.exp(-dt * 16));
        if (Math.abs(to - this.lift[i]) < 0.01) this.lift[i] = to;
        moving = true;
      }
      if (this.turns[i]) moving = true;
    }
    if (moving) this.place();
    return moving;
  }

  private place() {
    const m = new Matrix4();
    const r = new Matrix4();
    const n = new Vector3();
    const zero = new Matrix4().makeScale(0, 0, 0);
    const dusk = smooth(0, 0.7, this.dusk);
    for (let i = 0; i < 105; i++) {
      if (!this.front[i]) {
        this.pose.setMatrix(i, zero);
        this.poseHoles.setMatrix(i, zero);
        continue;
      }
      let out = this.lift[i] * 0.035;
      let front: Key = this.shown[i];
      let back: Key = front;
      let angle = 0;
      let light = 1;
      let open = this.lift[i] > 0.02;
      const turn = this.turns[i];
      if (turn) {
        const t = (this.time - turn.start) / TURN;
        if (t >= 1) {
          this.shown[i] = front = back = turn.to;
          this.turns[i] = null;
        } else if (t <= 0 || this.behindDoor[i]) {
          front = back = t > 0.5 ? turn.to : turn.from;
        } else {
          const e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
          angle = Math.PI * (1 - e);
          front = turn.to;
          back = turn.from;
          out += Math.sin(Math.PI * t) * 0.17 - (t > 0.9 ? Math.sin(((t - 0.9) / 0.1) * Math.PI) * 0.008 : 0);
          open = true;
        }
      }
      m.copy(this.rest[i]);
      n.set(m.elements[8], m.elements[9], m.elements[10]);
      m.elements[12] += n.x * out;
      m.elements[13] += n.y * out;
      m.elements[14] += n.z * out;
      if (angle) {
        const c = Math.cos(angle);
        r.makeRotationY(angle);
        r.elements[14] = ((1 - c) / 2) * FLIP_Z;
        m.multiply(r);
        const sun = new Vector3(m.elements[8], m.elements[9], m.elements[10]).multiplyScalar(c < 0 ? -1 : 1).dot(SUN) - n.dot(SUN);
        light = Math.min(1.45, Math.max(0.45, 1 + sun * 0.6));
      }
      this.pose.setMatrix(i, m);
      this.poseHoles.setMatrix(i, open ? this.rest[i] : zero);
      const visible = angle > Math.PI / 2 ? back : front;
      const bright = visible === 'panes' || visible === 'glass';
      const lamp = bright ? smooth(0.35 + hash(i, 6) * 0.5, 0.42 + hash(i, 6) * 0.5, this.dusk) : dusk;
      this.pose.setState(i, 0, SLOT[front], SLOT[back], light, this.lift[i]);
      this.pose.setState(i, 1, lamp, bright ? dusk : 0, 0, 0);
      this.poseHoles.setState(i, 0, 0, 0, 1 - dusk * 0.8, 0);
    }
    this.backdrop.blend(smooth(0, 1, this.fade), dusk);
  }

  draw(renderer: WebGLRenderer) {
    renderer.render(this.scene, this.camera);
  }
}
