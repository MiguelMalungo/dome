// "Revestimentos": the controls beside the photo, and the photo itself, act on the same dome.
import { CoversAct, type Cover, type Preset } from '../lib/dome/CoversAct';
import type { Stage } from '../lib/dome/stage';

export async function startCovers(section: HTMLElement, stage: Stage) {
  const host = section.querySelector<HTMLElement>('[data-covers-stage]')!;
  const img = host.querySelector('img')!;
  const summary = section.querySelector<HTMLElement>('[data-summary]')!;
  const words: Record<'none' | 'some' | 'one' | 'all', string> = JSON.parse(summary.dataset.templates!);
  const nameOf = (id: string) => section.querySelector(`label[for="skin-${id}"] .name`)!.textContent!.trim();
  const checked = <T extends string>(name: string) => section.querySelector<HTMLInputElement>(`input[name="${name}"]:checked`)?.value as T | undefined;

  img.loading = 'eager';
  await img.decode().catch(() => undefined);
  const act = new CoversAct(host, img);
  const stills: string[] = JSON.parse(section.dataset.stills!);
  const sets: Record<string, string>[] = JSON.parse(section.dataset.sets!);
  const src = new URL(img.currentSrc).pathname;
  const chosen = stills.findIndex((s) => new URL(s, location.href).pathname === src);
  await act.load(sets[Math.max(0, chosen)]);

  const windowsRow = section.querySelector<HTMLFieldSetElement>('[data-windows]')!;
  /** A ready-made set of windows, or the visitor's own, picked in the photo. */
  type Windows = Preset | 'own';
  let before: Windows | undefined;
  const mark = (value?: Windows) => windowsRow.querySelectorAll('input').forEach((el) => (el.checked = el.value === value));
  const tell = () => {
    const n = act.windowCount;
    // When all of it is glass there are no windows to choose. The choice comes back with the next cover.
    const glass = act.cover === 'glass';
    if (glass !== windowsRow.disabled) {
      if (glass) before = checked<Windows>('windows');
      mark(glass ? undefined : before);
      windowsRow.disabled = glass;
    }
    const text = glass ? words.all : n === 0 ? words.none : n === 1 ? words.one : words.some;
    summary.textContent = text.replace('{cover}', nameOf(act.cover)).replace('{n}', String(n));
  };
  // Start from what the controls say: on a reload, or on the way back, browsers keep earlier choices. Not which
  // triangles somebody had picked, though.
  const windows = checked<Windows>('windows');
  if (windows && windows !== 'own') act.usePreset(windows, false);
  else mark('pentagons');
  if (checked('light') === 'night') void act.setNight(true);
  void act.setCover(checked<Cover>('skin') ?? 'osb');
  tell();
  section.classList.add('is-live');
  stage.add(act);

  section.addEventListener('change', (e) => {
    const input = e.target as HTMLInputElement;
    if (input.name === 'skin') void act.setCover(input.value as Cover);
    if (input.name === 'windows') {
      // "One by one" starts from the windows there are, and says again how it is done.
      if (input.value === 'own') section.classList.remove('has-touched');
      else act.usePreset(input.value as Preset);
    }
    if (input.name === 'light') void act.setNight(input.value === 'night');
    tell();
  });
  // Bring in the other covers once somebody shows interest, so each choice is instant.
  for (const type of ['pointerenter', 'focusin'] as const) section.addEventListener(type, () => act.prefetch(), { once: true });

  const NOWHERE = [-1e4, -1e4] as const;
  const at = (e: PointerEvent | MouseEvent) => {
    if ((e.target as Element).closest('[data-light]')) return NOWHERE; // the switch on the photo, not the photo
    const r = host.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  if (matchMedia('(hover: hover)').matches) {
    host.addEventListener('pointermove', (e) => host.classList.toggle('can-turn', act.hover(...at(e)) >= 0));
    host.addEventListener('pointerleave', () => act.hover(...NOWHERE));
  }
  host.addEventListener('click', (e) => {
    const i = act.pick(...at(e));
    if (i < 0 || !act.toggle(i)) return;
    section.classList.add('has-touched');
    mark('own');
    tell();
  });

  // Hand the choice over to the quote form.
  section.querySelector('[data-use]')!.addEventListener('click', () => {
    const windows = act.cover === 'glass' ? [] : act.windowList;
    document.dispatchEvent(new CustomEvent('dome:choice', { detail: { cover: act.cover, windows, text: summary.textContent } }));
  });
}
