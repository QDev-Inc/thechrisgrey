/**
 * The podcast's featured guests as of the last build, written by
 * scripts/generate-podcast-guests.js from the same query the page revalidates
 * with (PODCAST_GUESTS_QUERY).
 *
 * Podcast.tsx renders its "Featured veterans" section from this first, so the
 * section is in the server render and the prerendered HTML rather than
 * appearing after a fetch. Each guest passes the same guard as a live response.
 */
import generatedPodcastGuests from './generatedPodcastGuests.json';
// The guard module, not the `../sanity` barrel (which pulls in the client).
import { isPodcastGuest } from '../sanity/guards';
import type { PodcastGuest } from '../sanity/types';

export const PODCAST_GUESTS_SEED: readonly PodcastGuest[] = (generatedPodcastGuests as unknown[]).filter(
  isPodcastGuest,
);
