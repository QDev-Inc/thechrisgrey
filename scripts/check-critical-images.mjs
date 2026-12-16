import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const assets = await readdir('dist/assets');
// The hero's black-and-white cutout portrait: WebP with alpha, two widths.
for (const width of [720, 1200]) {
  const file = assets.find((name) => new RegExp(`^portrait-cutout-${width}-.*\\.webp$`).test(name));
  if (!file) throw new Error(`Missing ${width}px portrait in production output`);
  const bytes = await readFile(`dist/assets/${file}`);
  const metadata = await sharp(bytes).metadata();
  if (metadata.format !== 'webp' || metadata.width !== width || !metadata.hasAlpha || bytes.length > 110000) {
    throw new Error(`Invalid or oversized portrait: ${file}`);
  }
  console.log(`[images] ${file}: ${bytes.length} bytes, decoded ${metadata.width}×${metadata.height}`);
}
const fallback = await sharp('dist/press-kit/headshots/Professional Headshot.png').metadata();
if (fallback.format !== 'png' || !fallback.width) throw new Error('Original portrait fallback is missing or invalid');
console.log('[images] Original PNG fallback verified');
