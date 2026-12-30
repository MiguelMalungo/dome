// "Como funciona": the drawing beside the pages, on the same number that turns them (home.ts).
import { onFrame } from '../lib/clock';
import { ManualAct } from '../lib/dome/ManualAct';
import type { Stage } from '../lib/dome/stage';

export async function startManual(section: HTMLElement, stage: Stage, at: { step: number }) {
  const host = section.querySelector<HTMLElement>('[data-manual-stage]')!;
  const size = section.querySelector<HTMLElement>('[data-size]')!;
  const tally = section.querySelector<HTMLElement>('[data-tally]')!;
  const ringEl = section.querySelector<HTMLElement>('[data-ring]')!;
  const placedEl = section.querySelector<HTMLElement>('[data-placed]')!;

  const act = new ManualAct(host, {
    size: (d) => (size.textContent = `${d} m`),
    count: (ring, placed) => {
      tally.classList.toggle('is-on', placed >= 0);
      if (placed < 0) return;
      ringEl.textContent = String(ring);
      placedEl.textContent = String(placed);
    },
    label: (x, y, show) => {
      size.style.translate = `calc(${x.toFixed(1)}px - 50%) ${y.toFixed(1)}px`;
      size.style.opacity = String(show);
    },
  });

  onFrame(() => (act.target = at.step));

  let x: number | null = null;
  host.addEventListener('pointerdown', (e) => {
    x = e.clientX;
    host.setPointerCapture(e.pointerId);
  });
  host.addEventListener('pointermove', (e) => {
    if (x === null) return;
    act.drag(e.clientX - x);
    x = e.clientX;
  });
  for (const end of ['pointerup', 'pointercancel']) host.addEventListener(end, () => (x = null));
  stage.add(act);
}
