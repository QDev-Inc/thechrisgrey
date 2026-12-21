import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { OG_CARD_FILES, OG_CARD_PATHS, OG_FALLBACK_IMAGE, ogImageForUrl, ogImageType } from './ogCards';

const HERE = dirname(fileURLToPath(import.meta.url));
const OG_ASSETS = resolve(HERE, '../../scripts/og-assets');

/**
 * OG-card drift detector. Three files must agree on the route set:
 *   - scripts/generate-og-images.mjs  (OG_CARDS: the committed card each route's /og/<file> serves)
 *   - src/utils/ogCards.ts            (OG_CARD_FILES: what SEO.tsx points og:image at)
 *   - scripts/generate-sitemap.js     (STATIC_ROUTES: the indexable routes)
 * If they drift, SEO references a card that was never drawn (broken image) or
 * a card is drawn but never referenced (orphan). We parse the build scripts as
 * TEXT — same idiom as routes.test.ts / the Lambda validation-drift test — to avoid
 * importing build-only ESM (and its sharp/puppeteer deps) into a jsdom test.
 * scripts/generate-og-images.test.mjs checks the drawing side (copy, pictures).
 */
function readGeneratorCardFiles(): Record<string, string> {
  const src = readFileSync(resolve(HERE, '../../scripts/generate-og-images.mjs'), 'utf-8');
  const block = src.match(/export const OG_CARDS = \{([\s\S]*?)\n\};/);
  if (!block) throw new Error('Could not locate the OG_CARDS map in scripts/generate-og-images.mjs');
  const files: Record<string, string> = {};
  const re = /'([^']+)':\s*\{\s*asset:\s*'([^']+)'\s*\}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block[1]))) files[m[1]] = m[2];
  return files;
}

function readCommittedAssets(): string[] {
  return readdirSync(OG_ASSETS);
}

function readSitemapStaticPaths(): string[] {
  const src = readFileSync(resolve(HERE, '../../scripts/generate-sitemap.js'), 'utf-8');
  const block = src.match(/const staticPages = \[([\s\S]*?)\];/);
  if (!block) throw new Error('Could not locate staticPages in scripts/generate-sitemap.js');
  const paths = new Set<string>();
  const re = /url:\s*'([^']+)'/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block[1]))) paths.add(m[1]);
  return [...paths];
}

/** Width and height from a JPEG's frame header (SOF0 baseline or SOF2 progressive). */
function jpegSize(bytes: Buffer): { width: number; height: number } {
  let at = 2;
  while (at < bytes.length && ![0xc0, 0xc2].includes(bytes[at + 1])) at += 2 + bytes.readUInt16BE(at + 2);
  return { width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) };
}

describe('OG cards — drift detector', () => {
  it('the generator serves exactly the files the frontend points og:image at', () => {
    expect(readGeneratorCardFiles()).toEqual(OG_CARD_FILES);
  });

  it('og-assets/ holds exactly the routes’ cards: none missing, no orphans', () => {
    expect(readCommittedAssets().sort()).toEqual([...new Set(Object.values(OG_CARD_FILES))].sort());
  });

  it('every card is a 1200x630 JPEG small enough for every crawler', () => {
    for (const file of readCommittedAssets()) {
      const bytes = readFileSync(resolve(OG_ASSETS, file));
      expect(bytes.readUInt16BE(0), `${file} is not a JPEG`).toBe(0xffd8);
      expect(jpegSize(bytes), file).toEqual({ width: 1200, height: 630 });
      expect(bytes.length, `${file} is over 250 KB`).toBeLessThanOrEqual(250 * 1024);
    }
  });

  it('every page has a card of its own; only home shares the site card', () => {
    const files = Object.values(OG_CARD_FILES);
    expect(new Set(files).size).toBe(files.length);
    expect(OG_FALLBACK_IMAGE).toBe(`https://thechrisgrey.com/og/${OG_CARD_FILES['/']}`);
  });

  it('the retired brand cards are gone, so no route can point at them again', () => {
    const retired = ['og.png', 'home-hero.png', 'podcast-hero.png', 'home-poster.jpg', 'podcast-poster.jpg'];
    for (const file of retired) {
      expect(readCommittedAssets()).not.toContain(file);
      expect(Object.values(OG_CARD_FILES)).not.toContain(file);
    }
    expect(existsSync(resolve(HERE, '../../public/og.png')), 'public/og.png is the retired fallback').toBe(false);
  });

  it('every OG card route is a real indexable route (no orphan cards)', () => {
    const indexable = new Set(readSitemapStaticPaths());
    for (const path of OG_CARD_PATHS) {
      expect(indexable.has(path), `${path} has an OG card but is not an indexable route`).toBe(true);
    }
  });
});

describe('ogImageForUrl', () => {
  const SITE = 'https://thechrisgrey.com';
  const SITE_CARD = `${SITE}/og/christian-perez-poster.jpg`;

  it('returns the per-route card for a known route', () => {
    expect(ogImageForUrl(`${SITE}/aws`)).toBe(`${SITE}/og/aws-card.jpg`);
  });
  it('normalizes a trailing slash (a host may serve /aws/)', () => {
    expect(ogImageForUrl(`${SITE}/aws/`)).toBe(`${SITE}/og/aws-card.jpg`);
  });
  it('maps the root url (no path) to the site card', () => {
    expect(ogImageForUrl(SITE)).toBe(SITE_CARD);
    expect(ogImageForUrl(`${SITE}/`)).toBe(SITE_CARD);
  });
  it('maps /podcast to its poster card', () => {
    expect(ogImageForUrl(`${SITE}/podcast`)).toBe(`${SITE}/og/the-vector-podcast-poster.jpg`);
  });
  it('falls back to the site card for routes without a card (e.g. a blog post)', () => {
    expect(ogImageForUrl(`${SITE}/blog/some-post`)).toBe(SITE_CARD);
  });
  it('falls back to the site card for undefined or invalid urls', () => {
    expect(ogImageForUrl(undefined)).toBe(SITE_CARD);
    expect(ogImageForUrl('not a url')).toBe(SITE_CARD);
  });
});

describe('ogImageType', () => {
  it('is image/jpeg for every card the site serves', () => {
    for (const path of OG_CARD_PATHS)
      expect(ogImageType(ogImageForUrl(`https://thechrisgrey.com${path}`))).toBe('image/jpeg');
    expect(ogImageType(OG_FALLBACK_IMAGE)).toBe('image/jpeg');
  });
  it('is unknown for an image hosted elsewhere, or outside /og/', () => {
    expect(ogImageType('https://cdn.sanity.io/images/p/d/abc-1200x630.jpg?auto=format')).toBeUndefined();
    expect(ogImageType('https://example.com/og/card.jpg')).toBeUndefined();
    expect(ogImageType('https://thechrisgrey.com/press-kit/photo.jpg')).toBeUndefined();
  });
});
