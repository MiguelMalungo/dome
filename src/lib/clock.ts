// One animation loop for the whole page: smooth scroll, scroll-driven scenes and 3D all advance together.
type Tick = (time: number, dt: number) => void;
const ticks = new Set<Tick>();
let last = 0;

function loop(ms: number) {
  requestAnimationFrame(loop); // first, so a scene that fails can't stop the page from scrolling
  const time = ms / 1000;
  const dt = Math.min(Math.max(time - last, 0), 0.1);
  last = time;
  for (const tick of ticks) tick(time, dt);
}

/** Calls `tick` before every frame with the time and the step, in seconds. */
export function onFrame(tick: Tick) {
  if (!ticks.size) {
    last = performance.now() / 1000;
    requestAnimationFrame(loop);
  }
  ticks.add(tick);
}
