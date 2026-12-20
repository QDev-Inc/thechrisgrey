import { readdir, readFile } from 'node:fs/promises';
import sharp from 'sharp';

const assets = await readdir('dist/assets');
// The hero's black-and-white cutout portrait (HomeHero, through ?responsive):
// AVIF and WebP sources up to 1200px and a PNG fallback, each transparent
// around the figure. The limits are for the 1200px files, the largest sent.
const LIMITS = { avif: 80000, webp: 110000, png: 260000 };
for (const [format, limit] of Object.entries(LIMITS)) {
  const file = assets.find((name) => new RegExp(`^portrait-cutout-1200-[0-9a-f]+-1200w\\.${format}$`).test(name));
  if (!file) throw new Error(`Missing 1200px ${format} portrait in production output`);
  const bytes = await readFile(`dist/assets/${file}`);
  const metadata = await sharp(bytes).metadata();
  // sharp reports AVIF as its container format, HEIF.
  const expected = format === 'avif' ? 'heif' : format;
  if (metadata.format !== expected || metadata.width !== 1200 || !metadata.hasAlpha || bytes.length > limit) {
    throw new Error(`Invalid or oversized portrait: ${file} (${bytes.length} bytes)`);
  }
  // Every visible pixel is grey. (Fully transparent pixels can carry any
  // colour, and the PNG's palette gives them one, so they are skipped.)
  const pixels = await sharp(bytes).ensureAlpha().raw().toBuffer();
  for (let i = 0; i < pixels.length; i += 4) {
    const [red, green, blue, alpha] = pixels.subarray(i, i + 4);
    if (alpha > 0 && Math.max(red, green, blue) - Math.min(red, green, blue) > 2) {
      throw new Error(`Portrait is not black and white: ${file}`);
    }
  }
  console.log(`[images] ${file}: ${bytes.length} bytes, decoded ${metadata.width}×${metadata.height}`);
}
