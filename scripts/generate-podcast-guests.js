/**
 * Build-time podcast guest generator (ARCH-04).
 *
 * Fetches The Vector Podcast's guests from their Sanity project (`uaxzdsfa`,
 * separate from the blog's) and writes `src/data/generatedPodcastGuests.json`.
 * /podcast renders its "Featured veterans" section from this file
 * (src/data/podcastGuests.ts), so the section is in the server render and the
 * prerendered HTML instead of appearing after a runtime fetch, and the page
 * revalidates against Sanity in the background.
 *
 * The query is PODCAST_GUESTS_QUERY from src/sanity/queries.ts, copied because a
 * Node build script cannot import the TypeScript module; the test asserts the
 * two match. Headshots are stored as Sanity asset references with dimensions and
 * LQIP, never downloaded.
 *
 * Same keep-on-failure rule as the blog listing (scripts/lib/generated-data.js):
 * a failed or empty fetch leaves the committed file as it is.
 *
 * Usage: node scripts/generate-podcast-guests.js
 */
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createBuildClient } from './lib/sanity-build-client.js';
import { isEntryModule, writeGeneratedList } from './lib/generated-data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

/** The podcast's own Sanity project; mirrors `podcastClient` in src/sanity/client.ts. */
export const PODCAST_PROJECT_ID = 'uaxzdsfa';

// PODCAST_GUESTS_QUERY (src/sanity/queries.ts) with its fragments expanded.
// generate-podcast-guests.test.mjs fails if the two differ by more than whitespace.
export const QUERY = `*[_type == "podcastGuest"] | order(order asc) {
  _id,
  name,
  role,
  branch,
  episodeUrl,
  image {
    "asset": asset->{ _id, url, metadata { lqip, dimensions } },
    alt
  },
  linkedinUrl,
  instagramUrl,
  websiteUrl,
  websiteLabel,
  order
}`;

export const GUESTS_PATH = resolve(__dirname, '../src/data/generatedPodcastGuests.json');

/** The fields GuestCard cannot render without (isPodcastGuest checks them again at runtime). */
export function isGuestCard(guest) {
  return (
    typeof guest === 'object' &&
    guest !== null &&
    typeof guest._id === 'string' &&
    typeof guest.name === 'string' &&
    typeof guest.role === 'string' &&
    typeof guest.order === 'number'
  );
}

export function prepareGuests(guests) {
  const cards = guests.filter(isGuestCard);
  if (cards.length < guests.length) {
    console.warn(`[podcast-guests] WARN dropped ${guests.length - cards.length} guest(s) missing a required field`);
  }
  return cards;
}

export async function generatePodcastGuests({
  fetchGuests = () => createBuildClient({ projectId: PODCAST_PROJECT_ID }).fetch(QUERY),
  outputPath = GUESTS_PATH,
} = {}) {
  return writeGeneratedList({ label: 'podcast-guests', fetchItems: fetchGuests, outputPath, prepare: prepareGuests });
}

if (isEntryModule(import.meta.url)) {
  generatePodcastGuests().catch((err) => {
    // Only a write failure reaches here; non-fatal so the build continues with
    // the committed guests.
    console.warn('[podcast-guests] WARN write failed (non-fatal):', err?.message ?? err);
  });
}
