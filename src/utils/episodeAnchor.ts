import { slugify } from './slugify';

/** The fields an episode's anchor is made from. Every episode shape on the site has them. */
export interface EpisodeAnchorSource {
  title: string;
  episodeNumber?: number | null;
  seasonNumber?: number | null;
}

/** The "All episodes" heading on /podcast, the landing place when an episode gives nothing to name it by. */
const EPISODES_SECTION_ID = 'all-episodes';

const isCount = (value: number | null | undefined): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0;

/**
 * The fragment id of an episode's row in the "All episodes" list on /podcast,
 * which every link to an episode on the site points at.
 *
 * Built from the episode's number, not its title: a YouTube title can be
 * edited after release, and a link that was shared must keep landing. Season 1
 * (the only season so far) is `episode-9`; a later season adds its number,
 * `season-2-episode-1`, so it never takes a season 1 id. An episode without a
 * number falls back to its title's slug.
 */
export function episodeAnchorId({ title, episodeNumber, seasonNumber }: EpisodeAnchorSource): string {
  if (isCount(episodeNumber)) {
    return isCount(seasonNumber) && seasonNumber > 1
      ? `season-${seasonNumber}-episode-${episodeNumber}`
      : `episode-${episodeNumber}`;
  }
  const slug = slugify(title);
  return slug ? `episode-${slug}` : EPISODES_SECTION_ID;
}

/** The site link that lands on an episode's row on /podcast. */
export const episodeHref = (episode: EpisodeAnchorSource): string => `/podcast#${episodeAnchorId(episode)}`;
