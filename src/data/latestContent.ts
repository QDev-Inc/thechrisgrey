import generatedHomeLatest from './generatedHomeLatest.json';

/**
 * The newest episode and essay, from the data the build bundles, so a page can
 * point at them without a network request.
 *
 * Both are the ones `scripts/generate-home-latest.js` picked for the homepage
 * Latest band (the essay and the episode with the latest publish date no later
 * than the build, from `generatedBlogPreviews.json` and
 * `generatedEpisodes.json`), so the homepage and the /contact success dialog
 * always name the same two, and leave out the same one when its list is empty.
 * Reading that small file rather than either whole list keeps every listing
 * card (and its LQIP) and the static episode list out of the page's chunk.
 */

/** The essay link a page needs: its title, slug and ISO publish date. */
export interface EssayLink {
  title: string;
  slug: string;
  publishedAt: string;
}

/** The episode a page names: its title and publish date (it links to /podcast). */
export interface EpisodeLink {
  title: string;
  publishedAt: string;
}

/** The essay's link fields, or null when the build found no essay. */
export function essayLink(essay: Partial<EssayLink> | null | undefined): EssayLink | null {
  if (!essay || !essay.title || !essay.slug || !essay.publishedAt) return null;
  return { title: essay.title, slug: essay.slug, publishedAt: essay.publishedAt };
}

/** The episode's link fields, or null when the build found no episode. */
export function episodeLink(episode: Partial<EpisodeLink> | null | undefined): EpisodeLink | null {
  if (!episode || !episode.title || !episode.publishedAt) return null;
  return { title: episode.title, publishedAt: episode.publishedAt };
}

const latest = generatedHomeLatest as { essay?: Partial<EssayLink> | null; episode?: Partial<EpisodeLink> | null };

export const LATEST_EPISODE = episodeLink(latest.episode);
export const LATEST_ESSAY = essayLink(latest.essay);
