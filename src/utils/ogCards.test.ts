import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import { OG_CARD_FILES, OG_CARD_PATHS, ogImageForUrl } from './ogCards';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * OG-card drift detector. Three files must agree on the route set:
 *   - scripts/generate-og-images.mjs  (OG_CARDS: renders /og/<slug>.png)
 *   - src/utils/ogCards.ts            (OG_CARD_PATHS: what SEO.tsx points og:image at)
 *   - scripts/generate-sitemap.js     (STATIC_ROUTES: the indexable routes)
 * If they drift, SEO references a card that was never generated (broken image) or
 * a card is generated but never referenced (orphan). We parse the build scripts as
 * TEXT — same idiom as routes.test.ts / the Lambda validation-drift test — to avoid
 * importing build-only ESM (and its satori/sharp deps) into a jsdom test.
 */
/**
 * The file the generator writes for each route: a committed card keeps its
 * asset's name, a rendered one is `<path, slashes folded to hyphens>.png`
 * (`fileForPath` in generate-og-images.mjs).
 */
function readGeneratorCardFiles(): Record<string, string> {
  const src = readFileSync(resolve(HERE, '../../scripts/generate-og-images.mjs'), 'utf-8');
  const block = src.match(/export const OG_CARDS = \{([\s\S]*?)\n\};/);
  if (!block) throw new Error('Could not locate the OG_CARDS map in scripts/generate-og-images.mjs');
  const files: Record<string, string> = {};
  // Match only keys that introduce a card object. Two shapes exist: rendered
  // cards ('<path>': { eyebrow: ... }) and committed assets ('<path>': { asset: '<file>' }).
  const re = /'([^']+)':\s*\{\s*(?:eyebrow:|asset:\s*'([^']+)')/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(block[1]))) {
    files[m[1]] = m[2] ?? `${m[1].replace(/^\//, '').replace(/\//g, '-')}.png`;
  }
  return files;
}

function readCommittedAssets(): string[] {
  return readdirSync(resolve(HERE, '../../scripts/og-assets'));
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

describe('OG cards — drift detector', () => {
  it('the generator writes exactly the files the frontend points og:image at', () => {
    expect(readGeneratorCardFiles()).toEqual(OG_CARD_FILES);
  });

  it('every committed card the generator copies exists in og-assets/', () => {
    const committed = new Set(readCommittedAssets());
    const src = readFileSync(resolve(HERE, '../../scripts/generate-og-images.mjs'), 'utf-8');
    const assets = [...src.matchAll(/\basset:\s*'([^']+)'/g)].map(([, file]) => file);
    expect(assets.length).toBeGreaterThan(0);
    for (const file of assets) expect(committed.has(file), `og-assets/${file} is missing`).toBe(true);
  });

  it('the poster cards are 1200x630 JPEGs small enough for every crawler', () => {
    for (const file of ['home-poster.jpg', 'podcast-poster.jpg']) {
      const bytes = readFileSync(resolve(HERE, '../../scripts/og-assets', file));
      expect(bytes.readUInt16BE(0), `${file} is not a JPEG`).toBe(0xffd8);
      // Walk the markers to the frame header (SOF0 baseline or SOF2 progressive).
      let at = 2;
      while (at < bytes.length && ![0xc0, 0xc2].includes(bytes[at + 1])) at += 2 + bytes.readUInt16BE(at + 2);
      expect({ width: bytes.readUInt16BE(at + 7), height: bytes.readUInt16BE(at + 5) }).toEqual({
        width: 1200,
        height: 630,
      });
      expect(bytes.length).toBeLessThan(200 * 1024);
    }
  });

  it('the retired brand cards are gone, so no route can point at them again', () => {
    expect(readCommittedAssets()).not.toContain('home-hero.png');
    expect(readCommittedAssets()).not.toContain('podcast-hero.png');
    expect(Object.values(OG_CARD_FILES)).not.toContain('home-hero.png');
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

  it('returns the per-route card for a known route', () => {
    expect(ogImageForUrl(`${SITE}/aws`)).toBe(`${SITE}/og/aws.png`);
  });
  it('normalizes a trailing slash (Amplify serves /aws/)', () => {
    expect(ogImageForUrl(`${SITE}/aws/`)).toBe(`${SITE}/og/aws.png`);
  });
  it('maps the root url (no path) to the home card', () => {
    expect(ogImageForUrl(SITE)).toBe(`${SITE}/og/home-poster.jpg`);
    expect(ogImageForUrl(`${SITE}/`)).toBe(`${SITE}/og/home-poster.jpg`);
  });
  it('maps /podcast to its poster card', () => {
    expect(ogImageForUrl(`${SITE}/podcast`)).toBe(`${SITE}/og/podcast-poster.jpg`);
  });
  it('falls back to /og.png for routes without a card (e.g. a blog post)', () => {
    expect(ogImageForUrl(`${SITE}/blog/some-post`)).toBe(`${SITE}/og.png`);
  });
  it('falls back to /og.png for undefined or invalid urls', () => {
    expect(ogImageForUrl(undefined)).toBe(`${SITE}/og.png`);
    expect(ogImageForUrl('not a url')).toBe(`${SITE}/og.png`);
  });
});
