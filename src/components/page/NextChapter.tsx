import ViewTransitionLink from '../ViewTransitionLink';
import NewsletterForm from '../NewsletterForm';
import Icon from '../icons/Icon';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { PAGE_CONTAINER } from './pageContainer';
import { PhotoFrame } from './PagePrimitives';
import { nextChapterFor } from './nextChapterTarget';

/** A page worth visiting from here, listed small under the forward link. */
export interface RelatedPage {
  /** Internal site path (a route in src/routes.ts). */
  to: string;
  label: string;
}

interface NextChapterProps {
  /** The page this band ends: its path in CHAPTERS (src/routes.ts). */
  from: string;
  /** The newsletter row, in this page's words. */
  newsletter: {
    /** Surface name for the Plausible "Newsletter Subscribe" goal. */
    source: string;
    heading: string;
    blurb: string;
  };
  /**
   * Other pages worth reading from here. The next chapter is dropped from the
   * list, since the band already leads there.
   */
  related?: readonly RelatedPage[];
}

const pad = (n: number) => String(n).padStart(2, '0');

/** The forward arrow, in a block of the band's accent (black on the red field). */
const ArrowBlock = ({ className }: { className: string }) => (
  <span
    aria-hidden="true"
    className={`flex size-12 shrink-0 items-center justify-center bg-accent text-on-accent transition-transform duration-300 group-hover:translate-x-1 md:size-16 ${className}`}
  >
    <Icon name="arrow_forward" className="text-2xl md:text-3xl" />
  </span>
);

/**
 * The drawn width of the picture behind the next chapter's title, a square
 * 62% of the page container's content box (its gutters are 20px a side, 32px
 * from 40rem) and at most 30rem, which it reaches from about 52.5rem. Within
 * 30rem every chapter's master stays sharp at twice its drawn width.
 */
const PICTURE_SIZES = '(min-width: 52.5rem) 480px, (min-width: 40rem) calc(62vw - 40px), calc(62vw - 25px)';

/**
 * The end of an inner page, on the red field: a compact newsletter row, then
 * the next page in the site's reading order (CHAPTERS in src/routes.ts) as one
 * full-width link with its name at display scale, then a short list of other
 * related pages. Where the next page leads with a black-and-white photograph,
 * that photograph sits behind the title, darkened, and wipes in the first time
 * it is scrolled to (PhotoFrame's reveal; lazy, never on screen at load).
 *
 * The newsletter heading keeps the slug id the old newsletter band gave it.
 * The forward link is not a heading, so the page's outline (and the AEO
 * checks) see only the newsletter heading here.
 */
const NextChapter = ({ from, newsletter, related = [] }: NextChapterProps) => {
  const next = nextChapterFor(from);
  const others = related.filter((page) => page.to !== next?.chapter.path && page.to !== from);

  return (
    <section className="band-signal relative overflow-hidden">
      <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-6 py-12 md:py-16 lg:grid-cols-12 lg:items-end`}>
        <div className="lg:col-span-5">
          <p className="label-mono mb-4 flex items-center gap-3 text-ink">
            <span aria-hidden="true" className="h-px w-8 bg-ink" />
            Newsletter
          </p>
          <h2
            id={slugify(newsletter.heading)}
            className="type-display text-balance text-[clamp(2rem,1.2rem+2.6vw,3.5rem)] text-ink"
            style={{ lineHeight: 0.9 }}
          >
            {newsletter.heading}
          </h2>
        </div>
        <div className="lg:col-span-6 lg:col-start-7 [&_[role=alert]]:mx-0 [&_[role=alert]]:max-w-none [&_form]:mx-0 [&_form]:max-w-none">
          <p className="mb-5 max-w-xl text-ink" style={typography.bodyText}>
            {newsletter.blurb}
          </p>
          <NewsletterForm variant="compact" source={newsletter.source} />
        </div>
      </div>

      {next && (
        <nav aria-label="Keep reading" className="border-t border-ink/40">
          <ViewTransitionLink
            to={next.chapter.path}
            className="group block touch-manipulation py-12 focus-visible:outline-offset-[-0.5rem] md:py-20"
          >
            <div className={PAGE_CONTAINER}>
              <p className="label-mono flex items-center justify-between gap-4 text-ink">
                <span className="flex items-center gap-3">
                  <span aria-hidden="true" className="h-px w-8 bg-ink" />
                  Next chapter
                </span>
                <span aria-hidden="true">
                  {pad(next.position)} / {pad(next.total)}
                </span>
              </p>
              {next.picture && (
                <div className="relative ml-auto mt-8 aspect-square w-[min(30rem,62%)] md:mr-[16%] md:mt-10">
                  <PhotoFrame
                    src={next.picture.src}
                    alt=""
                    sizes={PICTURE_SIZES}
                    className="h-full"
                    position={next.picture.position}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 bg-black/35 transition-colors duration-500 group-hover:bg-black/15"
                  />
                  {/* The black block on the picture's corner, as on every page hero's picture. */}
                  <ArrowBlock className="absolute -left-3 -top-3 md:-left-4 md:-top-4" />
                </div>
              )}
              <span
                className={`relative flex items-end justify-between gap-6 ${
                  next.picture ? '-mt-[clamp(3rem,1rem+8vw,9rem)]' : 'mt-10 md:mt-16'
                }`}
              >
                <span
                  className="type-display min-w-0 text-balance text-[clamp(3rem,0.5rem+10vw,13rem)] text-white transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:translate-x-2"
                  style={{ lineHeight: 0.84 }}
                >
                  {next.chapter.title}
                </span>
                {!next.picture && <ArrowBlock className="mb-2" />}
              </span>
            </div>
          </ViewTransitionLink>

          {others.length > 0 && (
            <div className={`${PAGE_CONTAINER} pb-10 md:pb-14`}>
              <div className="flex flex-wrap items-center gap-x-8 border-t border-ink/40 pt-2">
                <p className="label-mono text-ink">Also</p>
                <ul className="flex list-none flex-wrap items-center gap-x-8">
                  {others.map((page) => (
                    <li key={page.to}>
                      <ViewTransitionLink
                        to={page.to}
                        className="group label-mono inline-flex min-h-12 items-center gap-2 text-ink decoration-1 underline-offset-4 touch-manipulation hover:underline"
                      >
                        {page.label}
                        <Icon
                          name="arrow_forward"
                          className="text-base transition-transform duration-300 group-hover:translate-x-1"
                        />
                      </ViewTransitionLink>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </nav>
      )}
    </section>
  );
};

export default NextChapter;
