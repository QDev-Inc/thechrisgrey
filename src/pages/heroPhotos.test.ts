import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, it, expect } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The /foundation and /aws hero photos are cover-cropped into frames that are
 * 4:3 on phones and 4:5 / 1:1 on desktop. Their masters are cut to 4:3, the
 * widest of those frames, so no frame ever crops by height on a phone and the
 * narrower desktop frames show a subset of the same pixels. A landscape master
 * (the old 1.9:1 files) made the browser choose a srcset candidate by width
 * while the frame cropped by height, which upscaled the photo 1.2-2x.
 */
const HERO_PHOTOS = [
  // Both take their picture from the imagery map (src/data/imagery.ts).
  { page: 'Foundation.tsx', asset: 'foundation-hero-4x3.webp', importer: '../data/imagery.ts' },
  { page: 'AWS.tsx', asset: 'aws-community-builder-hero-4x3.webp', importer: '../data/imagery.ts' },
];

describe.each(HERO_PHOTOS)('$page hero photo', ({ page, asset, importer }) => {
  const source = readFileSync(resolve(HERE, page), 'utf8');

  it('imports the purpose-cropped master', () => {
    expect(readFileSync(resolve(HERE, importer), 'utf8')).toContain(`../assets/${asset}?responsive`);
  });

  it('frames it at 4:3 on phones, the shape the master is cut to', () => {
    expect(source).toMatch(/className="aspect-\[4\/3\] [^"]*aspect-\[/);
  });

  it('chooses the srcset candidate from the drawn width, not a bare frame width', () => {
    expect(source).toContain('sizes={HERO_PHOTO_SIZES}');
  });

  it('has a 4:3 master at the full height of its source photo', async () => {
    const { width, height } = await sharp(resolve(HERE, '../assets', asset)).metadata();
    expect(width! / height!).toBeCloseTo(4 / 3, 2);
    // Both source photos are about 1000px tall; anything less is a lossy re-cut.
    expect(height).toBeGreaterThanOrEqual(1000);
  });
});
