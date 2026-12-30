// Everything that moves on the home page. Runs only in stage mode (see Base.astro); if any of it
// fails, the page falls back to its still version.
import { onFrame } from '../lib/clock';
import type { Stage } from '../lib/dome/stage';
import { startSmoothScroll } from './smooth-scroll';

const root = document.documentElement;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

if (root.classList.contains('stage'))
  start().catch((error) => {
    console.warn('3D stage off:', error);
    root.classList.remove('stage');
  });

async function start() {
  startSmoothScroll();
  const header = document.querySelector<HTMLElement>('[data-header]')!;
  const hero = document.querySelector<HTMLElement>('[data-hero]')!;
  const host = hero.querySelector<HTMLElement>('[data-hero-stage]')!;
  const img = host.querySelector('img')!;
  const count = hero.querySelector<HTMLElement>('[data-count]')!;

  // The words of the opening scene follow the scroll from the first moment, with or without the 3D.
  let progress = 0;
  const onScroll = () => {
    const r = hero.getBoundingClientRect();
    progress = clamp(-r.top / (r.height - innerHeight));
    const step = progress < 0.025 ? 0 : progress < 0.27 ? 1 : progress < 0.76 ? 2 : 3;
    if (hero.dataset.step !== String(step)) hero.dataset.step = String(step);
    // While the scene leaves, its headline passes under the header: if that is showing, it needs a ground of its own.
    const bare = r.bottom > innerHeight - 16 || (r.bottom > 72 && header.classList.contains('is-away'));
    const over = bare ? (step === 3 ? 'night' : 'day') : '';
    if ((header.dataset.over ?? '') !== over) {
      if (over) header.dataset.over = over;
      else delete header.dataset.over;
    }
  };
  onScroll();
  onFrame(onScroll);
  const manual = turnPages();

  await img.decode().catch(() => undefined);
  await idle();
  const [{ Stage }, { HeroAct }] = await Promise.all([import('../lib/dome/stage'), import('../lib/dome/HeroAct')]);
  const stage = new Stage();
  const tall = matchMedia('(max-aspect-ratio: 4/5)');
  const act = new HeroAct(host, img, () => tall.matches, (n) => (count.textContent = String(n)));
  onFrame(() => (act.target = progress));
  stage.add(act);
  lazyActs(stage, manual);

  const sets: { frame: string; ghost: string; house: string; night: string }[] = JSON.parse(hero.dataset.sets!);
  const load = () => {
    const src = new URL(img.currentSrc).pathname;
    return act.load(sets.find((s) => new URL(s.frame, location.href).pathname === src) ?? sets[0]);
  };
  await load();
  tall.addEventListener('change', () => img.decode().then(load));
  setTimeout(() => act.shiver(), 250);
  tips(hero, host, act);
}

/** Scrolling turns the pages of the manual, with or without its drawing. Returns where it is: 0 to 4, one unit per step. */
function turnPages() {
  const walk = document.querySelector<HTMLElement>('[data-manual]')!;
  const steps = [...walk.querySelectorAll<HTMLElement>('[data-step]')];
  const links = [...walk.querySelectorAll<HTMLElement>('[data-page]')];
  const at = { step: 0 };
  let open = -1;
  onFrame(() => {
    const r = walk.getBoundingClientRect();
    at.step = clamp(-r.top / (r.height - innerHeight)) * steps.length;
    const now = Math.min(steps.length - 1, Math.floor(at.step));
    if (now === open) return;
    open = now;
    steps.forEach((el, i) => el.classList.toggle('is-now', i === now));
    links.forEach((el, i) => (i === now ? el.setAttribute('aria-current', 'step') : el.removeAttribute('aria-current')));
  });
  return at;
}

const idle = () => new Promise<void>((done) => ('requestIdleCallback' in window ? requestIdleCallback(() => done(), { timeout: 600 }) : setTimeout(done, 200)));

/** Pointing at a structure triangle lifts it out and says which of the two shapes it is. */
function tips(hero: HTMLElement, host: HTMLElement, act: import('../lib/dome/HeroAct').HeroAct) {
  if (!matchMedia('(hover: hover)').matches) return;
  const tip = hero.querySelector<HTMLElement>('[data-tip]')!;
  hero.addEventListener('pointermove', (e) => {
    const r = host.getBoundingClientRect();
    const piece = act.hover(e.clientX - r.left, e.clientY - r.top);
    tip.classList.toggle('is-on', !!piece);
    if (!piece) return;
    tip.textContent = piece.type === 'A' ? tip.dataset.a! : tip.dataset.b!;
    tip.style.translate = `${Math.min(e.clientX + 16, innerWidth - tip.offsetWidth - 12)}px ${e.clientY - r.top + 20}px`;
  });
  hero.addEventListener('pointerleave', () => {
    act.hover(-1e4, -1e4);
    tip.classList.remove('is-on');
  });
}

/** The other two scenes load when the visitor gets near them. */
function lazyActs(stage: Stage, manual: { step: number }) {
  const near = (selector: string, run: (el: HTMLElement) => Promise<void>) => {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) return;
    new IntersectionObserver(
      (entries, io) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        run(el).catch((error) => console.warn(`${selector} stays still:`, error));
      },
      { rootMargin: '150% 0px' },
    ).observe(el);
  };
  near('[data-manual]', async (el) => (await import('./manual')).startManual(el, stage, manual));
  near('[data-covers]', async (el) => (await import('./covers')).startCovers(el, stage));
}
