// The photos: renders of the real dome geometry (scripts/photos/blender), cut and compressed by
// scripts/photos/plates.mjs. Files are named <photo>-<crop>-<width>.<format>.
const files = import.meta.glob<string>('/src/assets/plates/*.{avif,webp}', { eager: true, query: '?url', import: 'default' });

export const FORMATS = ['avif', 'webp'] as const;
export type Format = (typeof FORMATS)[number];

export function plate(name: string, format: Format) {
  const url = files[`/src/assets/plates/${name}.${format}`];
  if (!url) throw new Error(`Missing photo ${name}.${format}. See docs/images.md.`);
  return url;
}
export const srcset = (name: string, widths: readonly number[], format: Format) =>
  widths.map((w) => `${plate(`${name}-${w}`, format)} ${w}w`).join(', ');
