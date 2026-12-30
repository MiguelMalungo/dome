// The still versions of the live scenes: what visitors see without 3D, and before it has loaded.
// Photographs the scenes on a running copy of the site, so run it again whenever a photo or scene changes.
//   npm run build && npm run preview          (in another terminal)
//   npm i --no-save playwright && npx playwright install chromium
//   node scripts/photos/stills.mjs http://localhost:4321/ [covers] [manual]
import { createRequire } from 'node:module';
import path from 'node:path';
import sharp from 'sharp';

const { chromium } = createRequire(path.join(process.cwd(), 'x.js'))('playwright');
const [url = 'http://localhost:4321/', ...only] = process.argv.slice(2);
const wants = (name) => !only.length || only.includes(name);
const OUT = new URL('../../src/assets/plates/', import.meta.url).pathname;

const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
/** Opens the page and lets one scene fill a window of exactly w × h. */
async function open(host, w, h) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.goto(url, { waitUntil: 'load' });
  await page.addStyleTag({ content: `${host}{--room:1!important;--head:0!important}` }); // the drawing may use the whole frame
  await page.evaluate((s) => document.querySelector(s).scrollIntoView(), host);
  await page.waitForSelector(`${host}.has-canvas`, { state: 'attached', timeout: 60_000 });
  await page.addStyleTag({
    content: `${host}{position:fixed!important;inset:0!important;width:${w}px!important;height:${h}px!important;z-index:9999}
      ${host} .hint,${host} .drag,${host} .tally,${host} .size{display:none!important}`,
  });
  return page;
}
async function save(png, name, widths, q) {
  for (const width of widths) {
    const img = sharp(png).resize({ width, kernel: 'lanczos3' });
    const a = await img.clone().avif({ quality: q[0], effort: 6 }).toFile(`${OUT}${name}-${width}.avif`);
    const b = await img.clone().webp({ quality: q[1], effort: 6, smartSubsample: true }).toFile(`${OUT}${name}-${width}.webp`);
    console.log(`${name}-${width}`.padEnd(22), `${a.width}×${a.height}`, `avif ${Math.round(a.size / 1024)} KB`, `webp ${Math.round(b.size / 1024)} KB`);
  }
}

if (wants('covers')) {
  const page = await open('[data-covers-stage]', 1800, 1406);
  for (const cover of ['osb', 'cork', 'fabric', 'glass']) {
    await page.locator(`#skin-${cover}`).evaluate((el) => el.click());
    await page.waitForTimeout(4000);
    await save(await page.screenshot(), `still-${cover}`, [1000, 1800], [52, 74]);
  }
  await page.close();
}

if (wants('manual')) {
  const page = await open('[data-manual-stage]', 1200, 1000);
  // Where each step's drawing explains the most: the D’OME 6, the stacks, the finished base, the finished structure.
  for (const [i, at] of [0.45, 1.75, 2.8, 3.95].entries()) {
    await page.evaluate((at) => {
      const r = document.querySelector('[data-manual]').getBoundingClientRect();
      window.scrollTo({ top: scrollY + r.top + (r.height - innerHeight) * (at / 4), behavior: 'instant' });
    }, at);
    await page.waitForTimeout(3500);
    // The size under the first drawing is real text on the page: this is where it goes.
    if (i === 0) console.log('.measure in HowItWorks.astro:', await page.evaluate(() => document.querySelector('[data-size]').style.translate), 'on 1200 × 1000');
    await save(await page.screenshot(), `manual-${i + 1}`, [1200], [58, 82]);
  }
  await page.close();
}
await browser.close();
