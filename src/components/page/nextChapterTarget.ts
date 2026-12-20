import { CHAPTERS, chapterAfter, type Chapter } from '../../routes';
import { IMAGERY, type SiteImage } from '../../data/imagery';

/**
 * The primary picture of each chapter's page (IMAGERY), by path: the one its
 * hero and its homepage work-index row show. null while the page has none
 * (a stock slot still to be filled). routes and imagery stay separate, so
 * nextChapter.test.ts checks that every chapter is listed here.
 */
export const CHAPTER_IMAGERY: Readonly<Record<string, SiteImage | null>> = {
  '/about': IMAGERY.about,
  '/altivum': IMAGERY.altivum,
  '/foundation': IMAGERY.foundation,
  '/beyond-the-assessment': IMAGERY.book,
  '/aws': IMAGERY.aws,
  '/claude': IMAGERY.claude,
  '/podcast': IMAGERY.podcast,
};

/**
 * The picture NextChapter may set behind the next page's title: that page's
 * primary picture, when it is a photograph shown in the site's black and
 * white. Issuer art in its own colours (the AWS badge art) keeps its colours
 * on its own page and stays out of a black-and-white band, and cover art (the
 * podcast's) carries lettering that would fight the title over it.
 */
export function backdropFor(image: SiteImage | null | undefined): SiteImage | undefined {
  return image && image.photograph !== null && !image.color ? image : undefined;
}

/**
 * The backdrop's frame in NextChapter: a square 62% of the page container's
 * content box (its gutters are 20px a side, 32px from 40rem), at most 30rem
 * (480px), which it reaches from about 52.5rem.
 */
export const BACKDROP_MAX_WIDTH = 480;

/**
 * How much wider than a frame of `frameAspect` (width / height) `object-cover`
 * draws a picture: the picture fills the frame's height, so a picture wider
 * than the frame overflows its sides. 1 for a picture as tall as the frame's
 * shape or taller.
 */
export function coverScale(picture: { width: number; height: number }, frameAspect = 1): number {
  if (picture.width <= 0 || picture.height <= 0) return 1;
  return Math.max(1, picture.width / picture.height / frameAspect);
}

/**
 * `sizes` for the backdrop: the width the picture is drawn at, not the
 * frame's. A 4:3 master in the square frame is drawn a third wider than the
 * frame, so stating the frame's width would load a file a third too small and
 * stretch it.
 */
export function backdropSizes(picture: SiteImage): string {
  const scale = Math.round(coverScale(picture.src) * 1000) / 1000;
  const drawn = (length: string) => (scale === 1 ? `calc(${length})` : `calc(${scale} * (${length}))`);
  return [
    `(min-width: 52.5rem) ${Math.ceil(BACKDROP_MAX_WIDTH * scale)}px`,
    `(min-width: 40rem) ${drawn('62vw - 40px')}`,
    drawn('62vw - 25px'),
  ].join(', ');
}

export interface NextChapterTarget {
  chapter: Chapter;
  /** The chapter's 1-based place in the reading order. */
  position: number;
  total: number;
  picture?: SiteImage;
}

/** Where the page at `path` leads next, or undefined when it is not a chapter. */
export function nextChapterFor(path: string): NextChapterTarget | undefined {
  const next = chapterAfter(path);
  if (!next) return undefined;
  return {
    ...next,
    total: CHAPTERS.length,
    picture: backdropFor(CHAPTER_IMAGERY[next.chapter.path]),
  };
}
