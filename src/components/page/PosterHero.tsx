import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import ResponsiveImage from '../ResponsiveImage';
import Breadcrumbs from '../Breadcrumbs';
import DirectAnswerSummary from '../aeo/DirectAnswerSummary';
import { useLauncherClearance } from '../chat/launcherClearance';
import { useMotionDisabled } from '../../hooks/useReducedMotion';
import { staggerStyle } from '../../utils/motion';
import { peekScrollKit, type ScrollKit } from '../../utils/scrollKit';
import { PAGE_CONTAINER } from './pageContainer';
import { POSTER_FRAMES, posterLines, type PosterArt } from './posterLayout';

export interface PosterHeroProps {
  breadcrumbs: { name: string; url: string }[];
  eyebrow: string;
  title: string;
  titlePrefix?: string;
  titleSuffix?: string;
  summary: string;
  actions?: ReactNode;
  footnote?: ReactNode;
  below?: ReactNode;
  poster: PosterArt;
}

/** One display line: a mask the word rises inside, sized from its length (src/index.css). */
const PosterLine = ({ text, line, order }: { text: string; line: 'back' | 'front'; order: number }) => (
  <span data-poster-line={line} className="block whitespace-nowrap">
    <span className="block overflow-hidden">
      <span data-poster-word className="block" style={staggerStyle(order)}>
        {text}
      </span>
    </span>
  </span>
);

/**
 * PageHero's `poster` variant, for the flagship pages: a red band the height of
 * the viewport on wide screens, with the title set at poster scale in two
 * lines. The first runs behind the page's picture and the second crosses in
 * front of it, as "Christian" and "Perez" do on the homepage. The eyebrow,
 * the direct-answer summary and the actions sit on black: a block under the
 * composition on phones and tablets, a column down the band's right edge from
 * lg. The summary starts inside the first screen on portrait phones down to
 * 360x640 and is whole inside it on a 390x844 phone and from lg.
 *
 * The h1 is real text: the two lines are the title's own words, with any
 * screen-reader-only prefix and suffix around them. Its entrance is CSS (the
 * "Poster hero" block in src/index.css): each line rises inside its mask, then
 * the summary and every `data-intro` slot rise in turn, from the first paint
 * of the prerendered HTML. The picture is in place from the first paint: it is
 * the page's largest paint. GSAP adds only the scroll drift, and only on the
 * wrappers ([data-poster-back], [data-poster-front], [data-poster-figure]),
 * never on an element that runs a CSS entrance. It loads GSAP itself, after
 * hydration, because this component shares a chunk with every inner page: the
 * drift starts from rest, so its late arrival does not show. With motion
 * disabled, in the prerender crawl and during hydration, the composition is
 * still and GSAP is not fetched.
 *
 * Every size is CSS, so nothing is measured and nothing shifts: the band is
 * at least svh (between a floor and a ceiling from lg) and grows rather than
 * clip its content; the lines are sized from the stage's width and their
 * lengths, capped by svh; the picture is drawn at its frame's width
 * (POSTER_FRAMES, which `sizes` states) or narrower, down to the room the
 * first screen has left once the summary's start is reserved, never under
 * 40svh nor under the floor that keeps the two lines apart. The "Poster hero"
 * block in src/index.css derives each of these.
 */
export function PosterHero({
  breadcrumbs,
  eyebrow,
  title,
  titlePrefix,
  titleSuffix,
  summary,
  actions,
  footnote,
  below,
  poster,
}: PosterHeroProps) {
  const bandRef = useRef<HTMLDivElement>(null);
  // The summary and actions sit at the foot of the black column on wide
  // screens, in the bottom-right corner where the chat launcher is fixed, and
  // across the bottom of the first screen on narrow ones; the launcher steps
  // aside while they are under it, so it never covers the summary or an action.
  const introRef = useRef<HTMLDivElement>(null);
  useLauncherClearance(introRef);
  const motionDisabled = useMotionDisabled();

  const frame = POSTER_FRAMES[poster.frame ?? 'photo'];
  const [back, front] = posterLines(title, poster.breakAfter);
  const { image } = poster;

  useEffect(() => {
    const band = bandRef.current;
    if (!band || motionDisabled) return;
    // HomeHero's drift: the back line lags, the front line leads, the picture
    // sinks a little, while the band scrolls away.
    const startDrift = ({ gsap }: Pick<ScrollKit, 'gsap'>) =>
      gsap.context(() => {
        const drift = { trigger: band, start: 'top top', end: 'bottom top', scrub: 0.6 };
        // yPercent 28 is in --poster-floor (index.css): change both together.
        gsap.to('[data-poster-back]', { yPercent: 28, ease: 'none', scrollTrigger: drift });
        gsap.to('[data-poster-front]', { xPercent: -9, ease: 'none', scrollTrigger: drift });
        gsap.to('[data-poster-figure]', { yPercent: 7, ease: 'none', scrollTrigger: drift });
      }, band);

    const kit = peekScrollKit();
    if (kit) {
      const context = startDrift(kit);
      return () => context.revert();
    }

    let cancelled = false;
    let context: ReturnType<typeof startDrift> | undefined;
    import('../../utils/gsap')
      .then((loaded) => {
        if (!cancelled) context = startDrift(loaded);
      })
      .catch(() => {
        // A failed chunk load leaves the composition still, which is a whole page.
      });
    return () => {
      cancelled = true;
      context?.revert();
    };
  }, [motionDisabled]);

  return (
    <section data-hero-intro data-hero-variant="poster">
      <div
        ref={bandRef}
        className="band-signal relative isolate flex min-h-svh flex-col overflow-hidden lg:grid lg:min-h-[max(38rem,min(100svh,62rem))] lg:grid-cols-[minmax(0,1fr)_26rem] lg:grid-rows-[auto_minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_30rem]"
      >
        <div className="relative z-40 px-5 pb-3 pt-[calc(var(--nav-height)+1rem)] sm:px-8 lg:col-start-1 lg:row-start-1 lg:px-12 lg:pb-0">
          {/* Visible breadcrumb trail, mirroring the BreadcrumbList JSON-LD from <SEO>. */}
          <Breadcrumbs items={breadcrumbs} />
        </div>

        {/* The stage is a size container; the composition inside it (the two
            lines and the picture) is sized from the stage's width and the
            lines' lengths, all in CSS (src/index.css). */}
        <div data-poster-stage className="relative z-10 lg:col-start-1 lg:row-start-2">
          <div
            data-poster-comp
            data-poster-frame={poster.frame ?? 'photo'}
            style={{ '--poster-back-chars': back.length, '--poster-front-chars': front.length } as CSSProperties}
          >
            <h1
              data-poster-title
              className="type-display absolute inset-0 text-ink"
              style={{ fontStretch: '70%', fontWeight: 900, lineHeight: 0.8 }}
            >
              {/* The spaces between the parts are text nodes of the h1 itself, not
                  inside a span, so every accessible-name algorithm keeps them. */}
              {titlePrefix && (
                <>
                  <span className="sr-only">{titlePrefix}</span>{' '}
                </>
              )}
              {/* Back line: behind the picture. Each line is a positioned layer
                  holding the drift wrapper GSAP moves, so the space between the
                  lines (the h1 reads "Christian Perez") is never a sibling of an
                  element GSAP handles. */}
              <span className="absolute inset-x-0 top-0 block px-5 sm:px-8 lg:px-12">
                <span data-poster-back className="block">
                  <PosterLine text={back} line="back" order={0} />
                </span>
              </span>{' '}
              {/* Front line: crosses in front of the picture's lower edge. */}
              <span className="absolute bottom-0 left-0 z-30 block px-5 sm:px-8 lg:px-12">
                <span data-poster-front className="block">
                  <PosterLine text={front} line="front" order={1} />
                </span>
              </span>
              {titleSuffix && (
                <>
                  {' '}
                  <span className="sr-only">{titleSuffix}</span>
                </>
              )}
            </h1>

            <div data-poster-figure className="absolute z-20">
              {/* A black block offset behind the picture (the red band's accent is black). */}
              <div
                aria-hidden="true"
                data-intro
                style={staggerStyle(1)}
                className="absolute -left-3 -top-3 size-16 bg-accent md:-left-4 md:-top-4 md:size-24 lg:-left-6 lg:-top-6 lg:size-32"
              />
              <figure className="relative aspect-square overflow-hidden bg-surface">
                <ResponsiveImage
                  src={image.src}
                  alt={image.alt}
                  sizes={frame.sizes}
                  priority
                  className={`h-full w-full object-cover ${image.color ? '' : 'grayscale contrast-[1.08]'}`}
                  style={image.position ? { objectPosition: image.position } : undefined}
                />
              </figure>
            </div>
          </div>
        </div>

        {/* Introduction: a black block under the picture, full width, on phones
            and tablets, growing to fill the first screen when the composition
            and the summary are shorter than it (the band is at least the
            viewport's height); from lg, a black column down the band's right
            edge, the eyebrow at its top and the summary and actions at its
            foot. */}
        <div className="band-ink relative z-40 flex-1 px-5 pb-7 pt-6 sm:px-8 sm:pt-7 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:flex lg:flex-col lg:justify-between lg:gap-8 lg:px-9 lg:pb-9 lg:pt-[calc(var(--nav-height)+1rem)]">
          <p className="label-mono mb-3 flex min-h-[28px] items-center gap-3 text-accent sm:mb-4 lg:mb-0">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            {eyebrow}
          </p>
          <div ref={introRef} data-launcher-clearance="">
            {/* Direct-answer summary: first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
            <DirectAnswerSummary text={summary} className="max-w-[40em]" />
            {actions && (
              <div data-intro style={staggerStyle(1)} className="mt-6 flex flex-wrap gap-2.5">
                {actions}
              </div>
            )}
            {footnote && (
              <div data-intro style={staggerStyle(2)} className="mt-5">
                {footnote}
              </div>
            )}
          </div>
        </div>
      </div>

      {below && (
        <div className="border-b border-ink/15">
          <div className={PAGE_CONTAINER}>
            <div data-intro style={staggerStyle(3)}>
              {below}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
