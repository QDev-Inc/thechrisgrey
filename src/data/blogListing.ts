/**
 * The /blog index as of the last build: every post's listing card, written by
 * scripts/generate-blog-previews.js from the same query the page revalidates
 * with (BLOG_LISTING_QUERY).
 *
 * Blog.tsx renders its first render from this, so the server render, the
 * prerendered HTML and the hydrating client render all show the same real
 * cards, links included, and the CollectionPage JSON-LD lists every post. The
 * page then asks Sanity for anything newer in the background.
 *
 * Checked with the same guard as a live response, so a card the page could not
 * render never reaches it; ordered the way the page shows it (orderBlogListing).
 */
import generatedBlogPreviews from './generatedBlogPreviews.json';
// Imported from their modules rather than the `../sanity` barrel, which pulls
// in the configured client and the Portable Text components.
import { filterValidPostPreviews } from '../sanity/guards';
import { orderBlogListing } from '../sanity/listingOrder';
import type { SanityPostPreview } from '../sanity/types';

export const BLOG_LISTING_SEED: readonly SanityPostPreview[] = orderBlogListing(
  filterValidPostPreviews(generatedBlogPreviews as unknown[]),
);
