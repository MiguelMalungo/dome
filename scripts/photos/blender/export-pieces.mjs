// Writes the 105 pieces (frames with their bolts, panels) that scene.py builds the photos from.
//   node scripts/photos/blender/export-pieces.mjs pieces.json        (Node ≥ 22.18 reads the .ts files as they are)
import fs from 'node:fs';
import { register } from 'node:module';

// The site's TypeScript imports leave the extension out; plain Node needs it.
register(
  'data:text/javascript,' +
    encodeURIComponent(`export async function resolve(s, c, next) {
      try { return await next(s, c); } catch (e) { if (s.startsWith('.')) return next(s + '.ts', c); throw e; }
    }`),
  import.meta.url,
);
const { buildPieces } = await import('../../../src/lib/dome/pieces.ts');
const out = process.argv[2];
if (!out) throw new Error('Usage: node scripts/photos/blender/export-pieces.mjs <pieces.json>');
fs.writeFileSync(out, JSON.stringify(buildPieces({ bolts: true })));
console.log(`${out}: ${buildPieces().length} pieces`);
