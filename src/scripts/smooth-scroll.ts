// Smooth wheel scrolling (Lenis) on the shared clock, plus smooth in-page links.
import Lenis from 'lenis';
import { onFrame } from '../lib/clock';

export function startSmoothScroll() {
  const lenis = new Lenis({ lerp: 0.12 });
  onFrame((time) => lenis.raf(time * 1000));

  document.addEventListener('click', (e) => {
    const a = (e.target as Element | null)?.closest<HTMLAnchorElement>('a[href*="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
    const url = new URL(a.href);
    if (url.pathname !== location.pathname || !url.hash) return;
    const el = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!el) return;
    e.preventDefault();
    // Measured here: straight after a jump of the browser's own (focus, find in page) Lenis still remembers the old place.
    const way = el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).scrollMarginTop);
    // Long jumps skip across the scenes in between instead of dragging the visitor through them.
    const far = Math.abs(way) > innerHeight * 3;
    lenis.scrollTo(scrollY + way, far ? { immediate: true, force: true } : { duration: 1.2, force: true });
    history.pushState(null, '', url.hash);
    // Keyboard and screen-reader users continue from the section, not from the link.
    if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  });
  return lenis;
}
