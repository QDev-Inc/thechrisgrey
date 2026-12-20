import type { PodcastEpisode } from '../types/podcast';
import { PODCAST_EPISODES } from './podcastEpisodes';
import generatedHomeLatest from './generatedHomeLatest.json';

/**
 * The newest episode and essay, from the data the build bundles, so a page can
 * point at them without a network request.
 *
 * The essay is the one `scripts/generate-home-latest.js` picked for the
 * homepage Latest band (the post with the latest publish date in
 * `generatedBlogPreviews.json`), so the homepage and the /contact success
 * dialog always name the same essay. Reading that small file rather than the
 * whole listing keeps every listing card (and its LQIP) out of the page's chunk.
 */

/** The essay link a page needs: its title, slug and ISO publish date. */
export interface EssayLink {
  title: string;
  slug: string;
  publishedAt: string;
}

/** The episode with the latest publish date, by date rather than array order. */
export function latestEpisode(episodes: readonly PodcastEpisode[]): PodcastEpisode | null {
  return episodes.reduce<PodcastEpisode | null>(
    (latest, episode) => (!latest || episode.publishedAt > latest.publishedAt ? episode : latest),
    null,
  );
}

/** The essay's link fields, or null when the build found no essay. */
export function essayLink(essay: Partial<EssayLink> | null | undefined): EssayLink | null {
  if (!essay || !essay.title || !essay.slug || !essay.publishedAt) return null;
  return { title: essay.title, slug: essay.slug, publishedAt: essay.publishedAt };
}

export const LATEST_EPISODE = latestEpisode(PODCAST_EPISODES);
export const LATEST_ESSAY = essayLink((generatedHomeLatest as { essay?: Partial<EssayLink> | null }).essay);
