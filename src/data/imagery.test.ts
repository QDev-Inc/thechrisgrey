import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { IMAGERY, SUPPORTING_IMAGERY, type Imagery, type SiteImage } from './imagery';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = resolve(HERE, '..');
const IMAGERY_FILE = resolve(HERE, 'imagery.ts');

/** imagery.ts's own ?responsive imports: file name -> absolute path. */
const IMPORTED = new Map(
  [...readFileSync(IMAGERY_FILE, 'utf8').matchAll(/from '(\.\.\/assets\/[^']+)\?responsive'/g)].map(([, path]) => [
    basename(path),
    resolve(HERE, path),
  ]),
);

/**
 * The master file behind an entry. Under Vitest every ?responsive import
 * resolves to a stub whose src is `/stub/<file name>` (vitest.config.ts).
 */
const masterOf = (image: SiteImage) => {
  const path = IMPORTED.get(image.src.fallback.src.replace(/^\/stub\//, ''));
  if (!path) throw new Error(`imagery.ts does not import ${image.src.fallback.src}`);
  return path;
};

const primaries = Object.entries(IMAGERY).filter((entry): entry is [keyof Imagery, SiteImage] => entry[1] !== null);
const everyImage: [string, SiteImage][] = [...primaries, ...Object.entries(SUPPORTING_IMAGERY)];

/**
 * Pages that still import their photographs directly. Each one is wired to
 * imagery.ts by its own change and then removed from this list; the last test
 * fails while a listed file no longer needs the exemption.
 */
const PENDING_WIRING = ['pages/About.tsx', 'pages/BeyondTheAssessment.tsx'];

/** Every non-test module under src that imports an asset, with the absolute paths it imports. */
const assetImports = (() => {
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) files.push(path);
    }
  };
  walk(SRC);
  return files.map((file) => ({
    file: relative(SRC, file),
    imports: [...readFileSync(file, 'utf8').matchAll(/^import [^;]*? from '(\.{1,2}\/[^']*assets\/[^']+)'/gm)].map(
      ([, path]) => resolve(dirname(file), path.replace(/\?responsive$/, '')),
    ),
  }));
})();

describe('imagery', () => {
  it('names each master file once, so the stub src identifies it', () => {
    const imports = [...readFileSync(IMAGERY_FILE, 'utf8').matchAll(/from '\.\.\/assets\/[^']+\?responsive'/g)];
    expect(IMPORTED.size).toBe(imports.length);
  });

  it.each(everyImage)('%s has alt text', (_, image) => {
    expect(image.alt.trim().length).toBeGreaterThan(10);
  });

  it('leads no two destinations with the same photograph', () => {
    const byPhotograph = new Map<string, string[]>();
    for (const [slot, image] of primaries) {
      if (image.photograph === null) continue;
      byPhotograph.set(image.photograph, [...(byPhotograph.get(image.photograph) ?? []), slot]);
    }
    const repeated = [...byPhotograph].filter(([, slots]) => slots.length > 1);
    expect(repeated, 'a photograph leads more than one destination').toEqual([]);
  });

  it('leads no two destinations with the same file', () => {
    const masters = primaries.map(([, image]) => masterOf(image));
    expect(new Set(masters).size).toBe(masters.length);
  });

  it('is the only module that imports a photograph it lists', () => {
    const photographs = new Set(everyImage.filter(([, image]) => image.photograph).map(([, image]) => masterOf(image)));
    const importers = assetImports
      .filter(({ file, imports }) => file !== 'data/imagery.ts' && imports.some((path) => photographs.has(path)))
      .map(({ file }) => file);
    expect(importers.filter((file) => !PENDING_WIRING.includes(file))).toEqual([]);
    // A file that has been wired to imagery.ts leaves the pending list.
    expect(importers.sort()).toEqual([...PENDING_WIRING].sort());
  });

  /**
   * The widest frame each slot is shown in (CSS px, and width / height), so
   * its master holds up at device pixel ratio 2. `object-cover` draws a master
   * wider than its frame when the master is the wider shape. PageHero's media
   * column is 515px in the 90rem container (PAGE_HERO_MEDIA_SIZES), framed
   * 4:5 on /contact, square on /altivum and 5:5.2 on /claude; the /podcast host
   * frame is three of twelve columns (300px, 4:5); the blog author portrait is
   * size-44 (176px, square).
   */
  const FRAMES: Partial<Record<keyof Imagery, { width: number; aspect: number }>> = {
    contact: { width: 515, aspect: 4 / 5 },
    altivum: { width: 515, aspect: 1 },
    claude: { width: 515, aspect: 5 / 5.2 },
    podcastHost: { width: 300, aspect: 4 / 5 },
    blogAuthor: { width: 176, aspect: 1 },
  };

  it.each(Object.entries(FRAMES))('%s master is at least twice the width it is drawn at', async (slot, frame) => {
    const image = IMAGERY[slot as keyof Imagery];
    // An empty stock slot has nothing to draw yet.
    if (!image) return;
    const { width = 0, height = 1 } = await sharp(masterOf(image)).metadata();
    const drawn = frame.width * Math.max(1, width / height / frame.aspect);
    expect(width).toBeGreaterThanOrEqual(2 * drawn);
  });
});
