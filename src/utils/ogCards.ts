/**
 * Open Graph card routing (frontend side of the share-card generator).
 *
 * `scripts/generate-og-images.mjs` draws a 1200x630 JPEG per route into
 * `scripts/og-assets/` (committed) and copies them into `dist/og/` at build
 * time. This module is the FRONTEND counterpart: it tells `SEO.tsx` which
 * routes have a card and what URL to point `og:image` / `twitter:image` at. The
 * two must agree on the route set and the file names — a drift test
 * (`ogCards.test.ts`) parses the generator and asserts they stay in sync, so a
 * card can't be drawn without a reference (orphan) or referenced without being
 * drawn (broken image).
 *
 * Pages WITHOUT a card of their own (a blog post without a cover image, any
 * page whose url is missing or invalid) fall back to the site card, the
 * homepage's brand poster: OG_FALLBACK_IMAGE.
 */

const SITE_URL = 'https://thechrisgrey.com';

/**
 * The file each route's card is served as under /og/. MUST match `fileForPath`
 * over `OG_CARDS` in `scripts/generate-og-images.mjs` (enforced by the drift
 * test). A card's file name changes with the card, because X, LinkedIn and
 * Slack cache a card per image URL and only a new URL makes them scrape again.
 * Currently the full indexable static route set.
 */
export const OG_CARD_FILES: Readonly<Record<string, string>> = {
  '/': 'christian-perez-poster.jpg',
  '/about': 'about-poster.jpg',
  '/altivum': 'altivum-poster.jpg',
  '/foundation': 'foundation-card.jpg',
  '/podcast': 'the-vector-podcast-color.jpg',
  '/beyond-the-assessment': 'beyond-the-assessment-card.jpg',
  '/aws': 'aws-card.jpg',
  '/claude': 'claude-poster.jpg',
  '/blog': 'blog-poster.jpg',
  '/links': 'links-poster.jpg',
  '/contact': 'contact-poster.jpg',
  '/privacy': 'privacy-poster.jpg',
};

/** Routes that have a generated OG card. */
export const OG_CARD_PATHS: readonly string[] = Object.keys(OG_CARD_FILES);

/**
 * The site card: the homepage's brand poster (the name, the black-and-white
 * cutout, "Founder · Green Beret · Builder", QDEV INC). Every page without a
 * card of its own shares it, and it is the image of the Person JSON-LD
 * (`buildPersonSchema`) on every page.
 */
export const OG_FALLBACK_IMAGE = `${SITE_URL}/og/${OG_CARD_FILES['/']}`;

/**
 * The og:image:alt of the site card, for every page that shows it: what the
 * card shows, not the page that shares it (an essay without a cover shares
 * this card, so "Cover image for ..." would describe a picture that is not there).
 */
export const OG_FALLBACK_IMAGE_ALT =
  'Christian Perez on a red poster: his name and a black-and-white portrait, Founder, Green Beret, Builder; Founder & CEO of QDEV INC';

/**
 * Resolve the og:image URL for a page given its canonical `url`. Returns the
 * per-route card when the route has one, else the site card. Trailing slashes
 * are normalized (a host may serve routes as `/aws/`).
 */
export function ogImageForUrl(url: string | undefined): string {
  if (!url) return OG_FALLBACK_IMAGE;
  let pathname: string;
  try {
    pathname = new URL(url).pathname;
  } catch {
    return OG_FALLBACK_IMAGE;
  }
  pathname = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const file = Object.prototype.hasOwnProperty.call(OG_CARD_FILES, pathname) ? OG_CARD_FILES[pathname] : undefined;
  return file ? `${SITE_URL}/og/${file}` : OG_FALLBACK_IMAGE;
}

/**
 * The MIME type of a share image the site hosts, for `og:image:type`: every
 * card under /og/ is a JPEG. Undefined for an image hosted elsewhere (a blog
 * cover from the Sanity CDN, whose format follows the requesting client's
 * Accept header), where a fixed type could be wrong.
 */
export function ogImageType(imageUrl: string): string | undefined {
  return imageUrl.startsWith(`${SITE_URL}/og/`) && /\.jpe?g$/i.test(imageUrl) ? 'image/jpeg' : undefined;
}
