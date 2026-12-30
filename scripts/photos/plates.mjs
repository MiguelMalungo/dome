// Turns the Blender renders into the photos the site ships: crops, a light grade, AVIF + WebP.
//   node scripts/photos/plates.mjs <folder with the renders> [name … | og]
// "og" is the picture shown when someone shares a link (public/og.jpg).
// The crops must match CROPS in src/lib/dome/plate.ts, or the live triangles won't line up.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT = new URL('../../src/assets/plates/', import.meta.url).pathname;
const CROPS = { wide: [0, 0.06, 1, 0.69], tall: [0.43, 0, 0.5, 1] };
// quality: [avif, webp]
const HERO = [
  { id: 'wide', crop: CROPS.wide, widths: [1600, 2400], q: [52, 74] },
  { id: 'tall', crop: CROPS.tall, widths: [900], q: [50, 72] },
];
const COVER = [{ id: 'cover', widths: [1000, 1800], q: [52, 74] }];
const PLATES = {
  'hero-frame': HERO,
  'hero-frame-ghost': HERO,
  'hero-osb': HERO,
  'hero-osb-night': HERO,
  ...Object.fromEntries(['frame', 'osb', 'panes', 'cork', 'fabric', 'glass'].flatMap((c) => [[`cover-${c}`, COVER], [`cover-${c}-night`, COVER]])),
};

// Night photos: the shadows come up, so that wood and cork keep their grain. The same curve for all of
// them, because the live dome mixes triangles from several photos.
const LIFT = Uint8Array.from({ length: 256 }, (_, v) => Math.min(255, Math.round(v * (1 + 1.2 * Math.exp(-v / 40)))));
// Two thick cork boards leave a sliver of sky between them on the outline: closed with the cork beside it.
const SLIVER = { area: [[0.6867, 0.2884], [0.6904, 0.2913], [0.6833, 0.3]], like: [0.677, 0.2867] };

async function master(name, file) {
  let img = sharp(file).removeAlpha();
  const { width, height } = await img.metadata();
  if (name.startsWith('cover-cork')) {
    const like = await sharp(file).removeAlpha().extract({ left: Math.round(SLIVER.like[0] * width) - 4, top: Math.round(SLIVER.like[1] * height) - 4, width: 8, height: 8 }).stats();
    const fill = `rgb(${like.channels.map((c) => Math.round(c.mean)).join()})`;
    const points = SLIVER.area.map(([x, y]) => `${x * width},${y * height}`).join(' ');
    img = img.composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><polygon points="${points}" fill="${fill}"/></svg>`) }]).removeAlpha();
  }
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  if (name.endsWith('-night')) for (let i = 0; i < data.length; i++) data[i] = LIFT[data[i]];
  return { data, raw: { width: info.width, height: info.height, channels: info.channels } };
}

// A gentle print grade, the same for every photo so they stay interchangeable.
const grade = (img, name) => img.modulate({ saturation: 1.08 }).linear(1.06, name.endsWith('-night') ? 0 : -4);

// The house at dusk with the logo, 1200 × 630.
async function share(dir) {
  const { data, raw } = await master('hero-osb-night', path.join(dir, 'hero-osb-night.png'));
  const [x, y, w] = [0.12, 0.19, 0.88].map((v) => Math.round(v * raw.width));
  const logo = await sharp(new URL('../../brand/dome-logo-lattice-white.svg', import.meta.url).pathname, { density: 300 }).resize({ width: 540 }).toBuffer();
  const photo = sharp(data, { raw }).extract({ left: x, top: y, width: Math.min(w, raw.width - x), height: Math.round((w * 630) / 1200) }).resize(1200, 630, { kernel: 'lanczos3' });
  const o = await grade(photo, 'hero-osb-night')
    .composite([{ input: logo, left: 56, top: 52 }])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(new URL('../../public/og.jpg', import.meta.url).pathname);
  console.log('public/og.jpg'.padEnd(34), `${o.width}×${o.height}`, `${Math.round(o.size / 1024)} KB`);
}

const [dir, ...only] = process.argv.slice(2);
if (!dir) throw new Error('Usage: node scripts/photos/plates.mjs <folder with the renders> [name …]');
fs.mkdirSync(OUT, { recursive: true });
for (const [name, variants] of Object.entries(PLATES)) {
  if (only.length && !only.includes(name)) continue;
  const file = path.join(dir, `${name}.png`);
  if (!fs.existsSync(file)) continue;
  const { data, raw } = await master(name, file);
  const { width: W, height: H } = raw;
  for (const v of variants) {
    const [x, y, w, h] = v.crop ?? [0, 0, 1, 1];
    for (const width of v.widths) {
      const crop = sharp(data, { raw })
        .extract({ left: Math.round(x * W), top: Math.round(y * H), width: Math.round(w * W), height: Math.round(h * H) })
        .resize({ width, withoutEnlargement: true, kernel: 'lanczos3' });
      const img = grade(crop, name);
      const base = path.join(OUT, `${name}-${v.id}-${width}`);
      const a = await img.clone().avif({ quality: v.q[0], effort: 6, chromaSubsampling: '4:2:0' }).toFile(`${base}.avif`);
      const b = await img.clone().webp({ quality: v.q[1], effort: 6, smartSubsample: true }).toFile(`${base}.webp`);
      console.log(`${name}-${v.id}-${width}`.padEnd(34), `${a.width}×${a.height}`, `avif ${Math.round(a.size / 1024)} KB`, `webp ${Math.round(b.size / 1024)} KB`);
    }
  }
}
if ((!only.length || only.includes('og')) && fs.existsSync(path.join(dir, 'hero-osb-night.png'))) await share(dir);
