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
