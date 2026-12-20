/**
 * Open Graph card routing (frontend side of the build-time OG generator).
 *
 * `scripts/generate-og-images.mjs` writes a 1200x630 card per route into
 * `dist/og/` (rendered `<slug>.png` cards and committed poster JPEGs). This module is the FRONTEND counterpart: it tells `SEO.tsx`
 * which routes have a generated card and what URL to point `og:image` / `twitter:image`
 * at. The two must agree on the route set and the file names — a drift test
 * (`ogCards.test.ts`) parses the generator and asserts they stay in sync, so a card
 * can't be generated without a reference (orphan) or referenced without being
 * generated (broken image).
 *
 * Routes WITHOUT a card (e.g. dynamic blog posts, which supply their own image)
 * fall back to the shared `/og.png`.
 */

const SITE_URL = 'https://thechrisgrey.com';

/**
 * The file each route's card is served as under /og/. MUST match `fileForPath`
 * over `OG_CARDS` in `scripts/generate-og-images.mjs` (enforced by the drift
 * test). A committed card keeps its asset's name, and that name changes with
 * the card, because X caches a card per image URL and only a new URL makes it
 * scrape again (home and /podcast are on their poster cards, which replaced the
 * retired brand's home-hero.png and podcast-hero.png). A rendered card is
 * `<slug>.png`. Currently the full indexable static route set.
 */
export const OG_CARD_FILES: Readonly<Record<string, string>> = {
  '/': 'home-poster.jpg',
  '/about': 'about.png',
  '/altivum': 'altivum.png',
  '/foundation': 'foundation.png',
  '/podcast': 'podcast-poster.jpg',
  '/beyond-the-assessment': 'beyond-the-assessment-hero.png',
  '/aws': 'aws.png',
  '/claude': 'claude.png',
  '/blog': 'blog.png',
  '/links': 'links.png',
  '/contact': 'contact.png',
  '/privacy': 'privacy.png',
};

/** Routes that have a generated OG card. */
export const OG_CARD_PATHS: readonly string[] = Object.keys(OG_CARD_FILES);

/**
 * Resolve the og:image URL for a page given its canonical `url`. Returns the
 * per-route card when the route has one, else the shared `/og.png` fallback.
 * Trailing slashes are normalized (Amplify serves routes as `/aws/`).
 */
export function ogImageForUrl(url: string | undefined): string {
  const fallback = `${SITE_URL}/og.png`;
  if (!url) return fallback;
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return fallback;
  }
  pathname = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const file = Object.prototype.hasOwnProperty.call(OG_CARD_FILES, pathname) ? OG_CARD_FILES[pathname] : undefined;
  if (file) return `${SITE_URL}/og/${file}`;
  return fallback;
}
