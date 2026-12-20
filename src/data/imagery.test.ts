import { readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { IMAGERY, SUPPORTING_IMAGERY, type Imagery, type SiteImage } from './imagery';
import { BACKDROP_MAX_WIDTH, CHAPTER_IMAGERY, backdropFor, coverScale } from '../components/page/nextChapterTarget';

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
const supporting = Object.entries(SUPPORTING_IMAGERY) as [keyof typeof SUPPORTING_IMAGERY, SiteImage][];
const everyImage: [string, SiteImage][] = [...primaries, ...supporting];

/**
 * Photographs that lead more than one destination today, waiting on the
 * owner's choice of which page gives one up. The test fails on a repeat that
 * is not listed here, and on a listed one that has been resolved until it is
 * removed, so this list is exactly the repeats the site shows.
 *
 * - studio: the homepage hero's cutout and the /contact hero. Every other owner
 *   photograph already leads a page, so one of the two needs a different
 *   photograph (or /contact a type-only hero).
 */
const AWAITING_OWNER: Partial<Record<string, (keyof Imagery)[]>> = { studio: ['home', 'contact'] };

/**
 * Files under src/assets that are not photographs, and so may be imported
 * where they are used: certificates, badges, logos, slides and QR codes.
 * Anything else under src/assets is a photograph (or a cut of one) and belongs
 * in imagery.ts.
 */
const NOT_PHOTOGRAPHS = [
  /^aws-certs\//,
  /^talks\//,
  /^aws-partner-dark\.png$/,
  /^builder-qr\.png$/,
  /^claude-bedrock-cert\.png$/,
];
const ASSETS = resolve(SRC, 'assets');
const isPhotograph = (path: string) => !NOT_PHOTOGRAPHS.some((pattern) => pattern.test(relative(ASSETS, path)));

/** Every file under a directory, recursively. */
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
  );

/** Every non-test module under src, with its source. */
const modules = filesUnder(SRC)
  .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
  .map((path) => ({ file: relative(SRC, path), path, source: readFileSync(path, 'utf8') }));

/** The absolute paths of the src/assets files each module imports. */
const assetImports = modules.map(({ file, path, source }) => ({
  file,
  imports: [...source.matchAll(/^import [^;]*? from '(\.{1,2}\/[^']*assets\/[^'?]+)(\?[^']*)?'/gm)].map(([, asset]) =>
    resolve(dirname(path), asset),
  ),
}));

describe('imagery', () => {
  it('names each master file once, so the stub src identifies it', () => {
    const imports = [...readFileSync(IMAGERY_FILE, 'utf8').matchAll(/from '\.\.\/assets\/[^']+\?responsive'/g)];
    expect(IMPORTED.size).toBe(imports.length);
  });

  it('uses every file it imports', () => {
    const used = new Set(everyImage.map(([, image]) => masterOf(image)));
    expect([...IMPORTED.values()].filter((path) => !used.has(path)).map((path) => basename(path))).toEqual([]);
  });

  it.each(everyImage)('%s has alt text', (_, image) => {
    expect(image.alt.trim().length).toBeGreaterThan(10);
  });

  it('exempts only issuer art shown in its own colours, and says why', () => {
    for (const [, image] of everyImage.filter(([, entry]) => entry.exempt !== undefined)) {
      expect(image.color).toBe(true);
      expect(image.photograph).not.toBeNull();
      expect(image.exempt?.trim().length).toBeGreaterThan(20);
    }
  });

  it('leads no two destinations with the same photograph', () => {
    const byPhotograph = new Map<string, string[]>();
    for (const [slot, image] of primaries) {
      if (image.photograph === null || image.exempt) continue;
      byPhotograph.set(image.photograph, [...(byPhotograph.get(image.photograph) ?? []), slot]);
    }
    const repeated = Object.fromEntries([...byPhotograph].filter(([, slots]) => slots.length > 1));
    expect(repeated, 'a photograph leads more than one destination').toEqual(AWAITING_OWNER);
  });

  it('leads no two destinations with the same file', () => {
    const masters = primaries.map(([, image]) => masterOf(image));
    expect(new Set(masters).size).toBe(masters.length);
  });

  it('is the only module that imports a photograph', () => {
    const importers = assetImports
      .filter(({ file, imports }) => file !== 'data/imagery.ts' && imports.some(isPhotograph))
      .map(({ file, imports }) => `${file}: ${imports.filter(isPhotograph).map((path) => relative(ASSETS, path))}`);
    expect(importers).toEqual([]);
  });

  it('imports every photograph under src/assets, so none is left unlisted', () => {
    const imported = new Set(IMPORTED.values());
    const unlisted = filesUnder(ASSETS).filter((path) => isPhotograph(path) && !imported.has(path));
    expect(unlisted.map((path) => relative(ASSETS, path))).toEqual([]);
  });

  it.each(everyImage.map(([slot]) => slot))('%s is shown by a page', (slot) => {
    const table = slot in SUPPORTING_IMAGERY ? 'SUPPORTING_IMAGERY' : 'IMAGERY';
    const reference = new RegExp(`\\b${table}\\.${slot}\\b`);
    const users = modules.filter(({ file, source }) => file !== 'data/imagery.ts' && reference.test(source));
    expect(users.map(({ file }) => file)).not.toEqual([]);
  });

  /**
   * The widest frame each slot is shown in (CSS px, and width / height), so
   * its master holds up at device pixel ratio 2. `object-cover` draws a master
   * wider than its frame when the master is the wider shape. PageHero's media
   * column is 515px in the 90rem container (PAGE_HERO_MEDIA_SIZES), framed
   * 4:5 on /contact and 5:5.2 on /claude. The poster hero's square windows
   * (POSTER_FRAMES in src/components/page/posterLayout.ts) are at most 544px
   * (`photo`: /about, /altivum) and 240px (`artwork`: the /podcast cover). The
   * /podcast host frame is three of twelve columns (300px, 4:5); the blog
   * author portrait is size-44 (176px, square).
   */
  const FRAMES: Partial<Record<keyof Imagery, { width: number; aspect: number }>> = {
    contact: { width: 515, aspect: 4 / 5 },
    about: { width: 544, aspect: 1 },
    altivum: { width: 544, aspect: 1 },
    podcast: { width: 240, aspect: 1 },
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

  /**
   * NextChapter (src/components/page/NextChapter.tsx) sets the next page's
   * photograph behind its title in a square of at most BACKDROP_MAX_WIDTH, so
   * a landscape master is drawn wider than that square; its `sizes` states
   * the drawn width (backdropSizes), and the master must hold up at twice it.
   */
  const backdrops = Object.entries(CHAPTER_IMAGERY).flatMap(([path, image]) => {
    const picture = backdropFor(image);
    return picture ? [[path, picture] as const] : [];
  });

  it('has a NextChapter backdrop to check', () => {
    expect(backdrops.length).toBeGreaterThan(0);
  });

  it.each(backdrops)('%s master holds up as the NextChapter backdrop', async (_path, picture) => {
    const { width = 0, height = 1 } = await sharp(masterOf(picture)).metadata();
    const drawn = BACKDROP_MAX_WIDTH * coverScale({ width, height });
    expect(width).toBeGreaterThanOrEqual(2 * drawn);
  });
});
