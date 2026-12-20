/**
 * Build-time blog listing generator (VAL-SD-004, PAS-03).
 *
 * Fetches every published post's listing card from Sanity and writes
 * `src/data/generatedBlogPreviews.json`. /blog renders its index from this file
 * (src/data/blogListing.ts), so the server render, the prerendered HTML and the
 * first client render all carry the real post links, titles and excerpts, and
 * the CollectionPage JSON-LD `hasPart` lists every post. The page then
 * revalidates against Sanity in the background. Before this file carried whole
 * cards, the prerendered /blog said "Loading articles" and linked no post.
 *
 * The query is BLOG_LISTING_QUERY from src/sanity/queries.ts, copied here
 * because a Node build script cannot import the TypeScript module; the test
 * asserts the two are identical, so the seeded cards and the revalidated ones
 * have the same fields. Images are stored as Sanity asset references with
 * their dimensions and LQIP, never downloaded: the visitor's browser fetches
 * them from the Sanity CDN as before.
 *
 * Runs before `vite build` so the JSON is bundled, and degrades to a NO-OP
 * rather than a wipe: when the fetch fails or comes back empty, the COMMITTED
 * file is left exactly as it is (scripts/lib/generated-data.js).
 *
 * Usage: node scripts/generate-blog-previews.js
 */
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createBuildClient } from './lib/sanity-build-client.js';
import { isEntryModule, writeGeneratedList } from './lib/generated-data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// BLOG_LISTING_QUERY (src/sanity/queries.ts) with its fragments expanded.
// generate-blog-previews.test.mjs fails if the two differ by more than whitespace.
export const QUERY = `{
  "posts": *[
    _type == "post"
    && defined(slug.current)
    && !(_id in path("drafts.**"))
    && !(defined(publishedAt) && publishedAt > now())
  ] | order(publishedAt desc) {
    _id,
    title,
    slug,
    excerpt,
    "category": coalesce(category->title, category),
    publishedAt,
    image {
      "asset": asset->{ _id, url, metadata { lqip, dimensions } },
      alt
    },
    "readingTime": coalesce(readingTime, math::max([1, round(length(pt::text(body)) / 5 / 220)])),
    isFeatured,
    "tags": tags[]->{ _id, title, slug },
    "series": series->{ _id, title, slug, description },
    seriesOrder
  }
}`;

export const PREVIEWS_PATH = resolve(__dirname, '../src/data/generatedBlogPreviews.json');

/**
 * The card shape the listing renders: the same rules as isSanityPostPreview in
 * src/sanity/guards.ts, which the page applies to this file at runtime (a drift
 * test in generate-blog-previews.test.mjs holds the two together). A row that
 * fails is dropped with a warning rather than shipped to a page that would
 * discard it, so every slug in the file is a card on the prerendered /blog,
 * which scripts/validate-prerender-seo.mjs asserts.
 */
const REQUIRED_STRINGS = ['_id', 'title', 'excerpt', 'category', 'publishedAt'];

const isObject = (value) => typeof value === 'object' && value !== null;
const isAbsent = (value) => value === undefined || value === null;
const hasSlug = (value) => isObject(value.slug) && typeof value.slug.current === 'string';
/** A tag or series reference: the listing reads its title and slug. */
const isNamedRef = (value) =>
  isObject(value) && typeof value._id === 'string' && typeof value.title === 'string' && hasSlug(value);

export function isListingCard(post) {
  return (
    isObject(post) &&
    REQUIRED_STRINGS.every((key) => typeof post[key] === 'string') &&
    hasSlug(post) &&
    (isAbsent(post.tags) || (Array.isArray(post.tags) && post.tags.every(isNamedRef))) &&
    (isAbsent(post.series) || isNamedRef(post.series))
  );
}

/** Keeps the renderable cards, in the order Sanity returned them. */
export function prepareListing(posts) {
  const cards = posts.filter(isListingCard);
  if (cards.length < posts.length) {
    console.warn(`[blog-previews] WARN dropped ${posts.length - cards.length} post(s) missing a required card field`);
  }
  return cards;
}

/**
 * Returns { status: 'written' | 'unchanged' | 'kept' | 'bootstrapped', count }
 * so the caller (and the test) can assert which path ran. `fetchPosts` /
 * `outputPath` are injectable so the failure path can be exercised without a
 * network call.
 */
export async function generateBlogPreviews({
  fetchPosts = () =>
    createBuildClient()
      .fetch(QUERY)
      .then((result) => result?.posts),
  outputPath = PREVIEWS_PATH,
} = {}) {
  return writeGeneratedList({ label: 'blog-previews', fetchItems: fetchPosts, outputPath, prepare: prepareListing });
}

if (isEntryModule(import.meta.url)) {
  generateBlogPreviews().catch((err) => {
    // Only a write failure reaches here (the fetch is handled inside). Non-fatal
    // so the "&&"-chained build continues; nothing was written on this path, so
    // the committed listing survives.
    console.warn('[blog-previews] WARN write failed (non-fatal):', err?.message ?? err);
  });
}
