// The drawing of the dome somebody is asking about (YourDome.astro): in the quote form, and on the thank-you page.
export interface YourDome {
  /** Diameter in metres: '4', '6', '8', or '' while undecided. */
  size?: string;
  /** A cover, 'mixed', or '' for the bare structure. */
  cover?: string;
  /** The triangles that were turned into windows in “Revestimentos”. */
  windows?: number[];
}

export function drawYours(drawing: HTMLElement, { size = '', cover = '', windows = [] }: YourDome) {
  drawing.dataset.size = size;
  drawing.dataset.cover = cover;
  const label = drawing.querySelector<HTMLElement>('[data-size-label]')!;
  label.textContent = size ? `${size} m` : label.dataset.any!;
  const glass = new Set(windows);
  drawing.querySelectorAll<SVGPathElement>('[data-i]').forEach((path) => path.classList.toggle('is-glass', glass.has(Number(path.dataset.i))));
}
