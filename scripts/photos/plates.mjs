// Turns the Blender renders into the photos the site ships: crops, a light grade, AVIF + WebP.
//   node scripts/photos/plates.mjs <folder with the renders> [name … | door | og]
// "og" is the picture shown when someone shares a link (public/og.jpg).
// The crops must match CROPS in src/lib/dome/plate.ts, or the live triangles won't line up.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const OUT = new URL('../../src/assets/plates/', import.meta.url).pathname;
const CROPS = { wide: [0, 0.06, 1, 0.69], tall: [0.43, 0, 0.5, 1] };
// The front wall before the porch goes on, and the porch by itself: rendered with --crop 0.585,0.385,0.855,0.63 and
// delivered side by side in one file (CROPS.door in plate.ts).
const DOOR = { widths: [1296, 972], q: [54, 76] };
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
  // Pictures from cameras of their own (blender/interior.py). Phones get the middle: door, table and lamp, or the window.
  inside: [
    { id: 'wide', widths: [1600, 2400], q: [50, 72] },
    { id: 'tall', crop: [0.342, 0, 0.4444, 1], widths: [900], q: [50, 72] },
  ],
  evening: [
    { id: 'wide', widths: [1600, 2400], q: [50, 72] },
    { id: 'tall', crop: [0.282, 0, 0.5, 1], widths: [900], q: [50, 72] },
  ],
  joint: [{ id: 'near', widths: [640, 1080], q: [52, 74] }],
  ...Object.fromEntries(['frame', 'osb', 'panes', 'cork', 'fabric', 'glass'].flatMap((c) => [[`cover-${c}`, COVER], [`cover-${c}-night`, COVER]])),
};

// Night photos: the shadows come up, so that wood and cork keep their grain. The same curve for all of
// them, because the live dome mixes triangles from several photos.
const atNight = (name) => name.endsWith('-night') || name === 'evening';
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
  if (atNight(name)) for (let i = 0; i < data.length; i++) data[i] = LIFT[data[i]];
  return { data, raw: { width: info.width, height: info.height, channels: info.channels } };
}

// A gentle print grade, the same for every photo so they stay interchangeable.
// Indoors the wood already warms everything, so there the colour comes down a little instead.
const grade = (img, name) =>
  name === 'inside' ? img.modulate({ saturation: 0.9 }).linear(1.1, -12) : img.modulate({ saturation: 1.08 }).linear(1.06, atNight(name) ? 0 : -4);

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

/** Fills what lies around a cutout with its own edge colours, so that no pale rim shows when it moves. */
async function bleed(img, reach = 26) {
  const { data, info } = await sharp(img).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const solid = Uint8Array.from({ length: w * h }, (_, i) => (data[i * 4 + 3] > 96 ? 1 : 0));
  let rim = [...solid.keys()].filter((i) => !solid[i]);
  for (let pass = 0; pass < reach; pass++) {
    const next = [];
    const done = [];
    for (const i of rim) {
      const [x, y] = [i % w, Math.floor(i / w)];
      const sum = [0, 0, 0, 0];
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const [u, v] = [x + dx, y + dy];
          if (u < 0 || v < 0 || u >= w || v >= h || !solid[v * w + u]) continue;
          for (let k = 0; k < 3; k++) sum[k] += data[(v * w + u) * 4 + k];
          sum[3]++;
        }
      if (sum[3]) done.push([i, sum.map((s) => s / sum[3])]);
      else next.push(i);
    }
    for (const [i, c] of done) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(c[k]);
      solid[i] = 1;
    }
    rim = next;
  }
  for (const i of rim) [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]] = [92, 66, 44];
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).removeAlpha().png().toBuffer();
}

async function door(dir) {
  const wall = sharp(path.join(dir, 'hero-osb-shut.png')).removeAlpha();
  const { width, height } = await wall.metadata();
  // The narrow pane in the door is see-through in the cutout: it takes what the finished photo shows there.
  const house = sharp(path.join(dir, 'hero-osb.png')).removeAlpha();
  const { width: W } = await house.metadata();
  const pane = { left: Math.round(0.7404 * W), top: Math.round(0.4779 * W), width: Math.round(0.0112 * W), height: Math.round(0.1134 * W) };
  const porch = await sharp(path.join(dir, 'hero-porch.png'))
    .composite([{ input: await house.extract(pane).png().toBuffer(), left: pane.left - Math.round(0.585 * W), top: pane.top - Math.round(0.385 * W), blend: 'dest-over' }])
    .png()
    .toBuffer();
  const pair = await sharp({ create: { width: width * 2, height, channels: 3, background: '#5c422c' } })
    .composite([
      { input: await wall.png().toBuffer(), left: 0, top: 0 },
      { input: await bleed(porch), left: width, top: 0 },
    ])
    .png()
    .toBuffer();
  for (const w of DOOR.widths) {
    const img = grade(sharp(pair).resize({ width: w, kernel: 'lanczos3' }), 'hero-door');
    const base = path.join(OUT, `hero-door-${w}`);
    const a = await img.clone().avif({ quality: DOOR.q[0], effort: 6, chromaSubsampling: '4:2:0' }).toFile(`${base}.avif`);
    const b = await img.clone().webp({ quality: DOOR.q[1], effort: 6, smartSubsample: true }).toFile(`${base}.webp`);
    console.log(`hero-door-${w}`.padEnd(34), `${a.width}×${a.height}`, `avif ${Math.round(a.size / 1024)} KB`, `webp ${Math.round(b.size / 1024)} KB`);
  }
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
if ((!only.length || only.includes('door')) && fs.existsSync(path.join(dir, 'hero-porch.png'))) await door(dir);
if ((!only.length || only.includes('og')) && fs.existsSync(path.join(dir, 'hero-osb-night.png'))) await share(dir);
