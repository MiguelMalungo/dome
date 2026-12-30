// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// Live at https://domehome.pt (Vercel, on every push to main). The GitHub Pages copy is built with its own
// --site and --base (scripts/deploy-gh-pages.sh).
const SITE = 'https://domehome.pt';
const BASE = '/';

export default defineConfig({
  site: SITE,
  base: BASE,
  integrations: [
    sitemap({
      i18n: { defaultLocale: 'pt', locales: { pt: 'pt-PT', en: 'en' } },
      // Thank-you pages are noindex.
      filter: (page) => !/\/(obrigado|thanks)\/?$/.test(page),
    }),
  ],
  // three.js (~145 KB gzipped) is its own chunk, loaded on demand only for the 3D dome.
  vite: { build: { chunkSizeWarningLimit: 700 } },
  i18n: {
    defaultLocale: 'pt',
    locales: ['pt', 'en'],
    routing: { prefixDefaultLocale: false },
  },
});
