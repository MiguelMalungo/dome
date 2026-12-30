// One WebGL canvas for the whole page. It lives in whichever act (section) is in view and moves on with
// the visitor; the act's own photo or drawing sits underneath, so a section is never empty.
// It only draws when an act says something changed.
import { LinearSRGBColorSpace, WebGLRenderer } from 'three';
import { onFrame } from '../clock';

export interface Act {
  host: HTMLElement;
  /** Has everything it needs for a first frame. */
  ready: boolean;
  /** The canvas arrived, or the host changed size (CSS pixels). */
  resize(w: number, h: number, dpr: number): void;
  /** Advance by `dt` seconds. Return true when a new frame has to be drawn. */
  update(time: number, dt: number): boolean;
  draw(renderer: WebGLRenderer): void;
}

const SHARP = 2; // device pixel ratio ceiling
const SLOW = 0.026; // seconds per frame

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  private acts: Act[] = [];
  private active: Act | null = null;
  private w = 0;
  private h = 0;
  private limit = SHARP;
  private pacing = { frames: 0, sum: 0, first: 0, helps: false, done: false };

  constructor() {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false, stencil: true, powerPreference: 'high-performance' });
    // Photos and drawing colours go to the screen exactly as written.
    this.renderer.outputColorSpace = LinearSRGBColorSpace;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'stage-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    // If the browser takes the GPU away, uncover the photo underneath until it comes back.
    this.canvas.addEventListener('webglcontextlost', () => (this.canvas.style.visibility = 'hidden'));
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.canvas.style.visibility = '';
      this.w = 0;
    });
    onFrame((time, dt) => this.tick(time, dt));
  }

  add(act: Act) {
    this.acts.push(act);
  }

  private visible(act: Act) {
    if (!act.ready) return 0;
    const r = act.host.getBoundingClientRect();
    return Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
  }

  private tick(time: number, dt: number) {
    if (document.hidden || !this.acts.length) return;
    const seen = this.acts.map((a) => this.visible(a));
    let best = seen.indexOf(Math.max(...seen));
    const now = this.active ? this.acts.indexOf(this.active) : -1;
    // Stay until this act has left the screen, or another one fills half of it.
    if (now >= 0 && seen[now] > 0 && seen[best] < innerHeight * 0.5) best = now;
    if (seen[best] <= 0) return;
    const act = this.acts[best];
    let dirty = false;
    if (act !== this.active) {
      this.active?.host.classList.remove('has-canvas');
      this.active = act;
      act.host.append(this.canvas);
      act.host.classList.add('has-canvas');
      this.w = 0;
    }
    const w = act.host.clientWidth;
    const h = act.host.clientHeight;
    const dpr = Math.min(devicePixelRatio, this.limit, Math.max(1, 3000 / Math.max(w, h)));
    if (w !== this.w || h !== this.h || dpr !== this.renderer.getPixelRatio()) {
      this.w = w;
      this.h = h;
      this.renderer.setPixelRatio(dpr);
      this.renderer.setSize(w, h, false);
      act.resize(w, h, dpr);
      dirty = true;
    }
    if (act.update(time, dt) || dirty) {
      act.draw(this.renderer);
      this.pace(dt);
    }
  }

  /**
   * Trades sharpness for smoothness when the device can't keep up. If fewer pixels change nothing, the browser
   * itself is holding the page back (a phone in low power mode), so the sharp picture comes back for good.
   */
  private pace(dt: number) {
    const p = this.pacing;
    if (p.done) return;
    p.sum += dt;
    if (++p.frames < 50) return;
    const mean = p.sum / p.frames;
    p.frames = p.sum = 0;
    if (mean < SLOW) p.helps ||= this.limit < SHARP;
    else if (this.limit > 1) {
      p.first ||= mean;
      this.limit -= 0.5;
    } else if (!p.helps) {
      p.helps = mean < p.first * 0.85;
      if (!p.helps) {
        p.done = true;
        this.limit = SHARP;
      }
    }
  }
}
