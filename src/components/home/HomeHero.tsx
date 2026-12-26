import { useEffect, useRef, useState } from 'react';
import { gsap } from '../../utils/gsap';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import { SOCIAL_LINKS } from '../../constants/links';
import { typography } from '../../utils/typography';
import { isMotionDisabled, staggerStyle } from '../../utils/motion';
import { useLauncherClearance } from '../chat/launcherClearance';
import { IMAGERY } from '../../data/imagery';
import { contactHref } from '../../data/contactIntents';

// The black-and-white cutout of the studio portrait, transparent around the
// figure (AVIF and WebP, with a PNG that keeps the transparency).
const cutout = IMAGERY.home.src;

const srcSet = (variants: readonly { src: string; width: number }[]) =>
  variants.map((variant) => `${variant.src} ${variant.width}w`).join(', ');
// The portrait fills the figure: half the width beside the edge column on
// desktop, the full width below it.
const PORTRAIT_SIZES = '(min-width: 1024px) 50vw, 100vw';

const FIRST_NAME = 'Christian';
const LAST_NAME = 'Perez';

/**
 * One word of the name, split into letters so each can rise on its own.
 * `start` continues the stagger from the previous word.
 */
const Letters = ({ word, start = 0 }: { word: string; start?: number }) => (
  <>
    {word.split('').map((letter, index) => (
      <span key={index} className="inline-block overflow-hidden align-bottom">
        <span data-hero-letter className="inline-block" style={staggerStyle(start + index)}>
          {letter}
        </span>
      </span>
    ))}
  </>
);

/**
 * Homepage opening. The name is the layout: "Christian" runs the full width of
 * a red field BEHIND a black-and-white cutout portrait, and "Perez" crosses in
 * FRONT of it, so the figure stands inside his own name. The introduction and
 * the two actions sit on a black block anchored to the bottom-right corner.
 *
 * Everything is real DOM text and one <img>. The entrance (letters rise, the
 * portrait settles, the copy fades up) is CSS in src/index.css, keyed to the
 * `data-hero-*` attributes and each element's `--i`, so it starts with the
 * first paint of the prerendered HTML and hydration never replays it. GSAP
 * only adds the motion that needs JavaScript: the layers drift apart on scroll
 * and lean toward the pointer. With motion disabled the composition is still.
 *
 * GSAP never touches an element that runs one of those CSS entrances. On its
 * first tween of an element, GSAP's CSSPlugin folds the computed `translate`
 * and `scale` into the inline `transform` it writes, so a tween begun
 * mid-entrance froze the entrance's offset there for good: the pointer
 * parallax on the portrait left it shifted and enlarged. Motion goes on the
 * wrappers instead (`[data-hero-figure]` around the portrait, the word spans
 * around the letters).
 */
export default function HomeHero() {
  const rootRef = useRef<HTMLElement>(null);
  // The two actions and the story link sit in the bottom-right corner, where
  // the chat launcher is fixed; it steps aside while they are under it.
  const actionsRef = useRef<HTMLDivElement>(null);
  const storyRef = useRef<HTMLAnchorElement>(null);
  useLauncherClearance(actionsRef);
  useLauncherClearance(storyRef);
  // A portrait source that failed to load (a dropped request) falls back to the
  // PNG cutout, as ResponsiveImage does: the <source>s go and the <img>'s own
  // src is used.
  const portraitRef = useRef<HTMLImageElement>(null);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const markPortraitFailed = () => setPortraitFailed(true);

  // The portrait is in the prerendered HTML with a high fetch priority, so a
  // failed source usually settles before hydration attaches onError, which then
  // never fires. Look at it once on mount; a failure after that reports
  // through onError.
  useEffect(() => {
    const portrait = portraitRef.current;
    if (portrait?.complete && portrait.currentSrc && portrait.naturalWidth === 0) markPortraitFailed();
    // Mount only: once the sources are gone, the PNG reports through onError.
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || isMotionDisabled()) return;

    const context = gsap.context(() => {
      // The three depths separate as the page scrolls: back word lags, front word leads.
      const drift = { trigger: root, start: 'top top', end: 'bottom top', scrub: 0.6 };
      gsap.to('[data-hero-back]', { yPercent: 28, ease: 'none', scrollTrigger: drift });
      gsap.to('[data-hero-front]', { xPercent: -9, ease: 'none', scrollTrigger: drift });
      gsap.to('[data-hero-figure]', { yPercent: 7, ease: 'none', scrollTrigger: drift });

      // Pointer parallax, fine pointers only.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const layers = [
          { target: '[data-hero-back]', depth: -14 },
          { target: '[data-hero-figure]', depth: 10 },
          { target: '[data-hero-front]', depth: 24 },
        ].map(({ target, depth }) => ({
          depth,
          x: gsap.quickTo(target, 'x', { duration: 0.9, ease: 'power3.out' }),
        }));
        const onMove = (event: PointerEvent) => {
          const offset = event.clientX / window.innerWidth - 0.5;
          layers.forEach((layer) => layer.x(offset * layer.depth));
        };
        root.addEventListener('pointermove', onMove);
        return () => root.removeEventListener('pointermove', onMove);
      }
    }, root);

    return () => context.revert();
  }, []);

  return (
    <section
      ref={rootRef}
      data-hero-root
      className="band-signal relative isolate flex flex-col overflow-hidden lg:h-svh lg:max-h-[62rem] lg:min-h-[46rem]"
    >
      {/* Charcoal column: holds the edge labels on desktop. */}
      <div
        aria-hidden="true"
        data-print="hide"
        className="absolute inset-y-0 left-0 hidden w-[21%] bg-[#161616] lg:block"
      />

      {/* Edge labels */}
      <div
        data-print="hide"
        className="pointer-events-none absolute bottom-10 left-6 z-30 hidden flex-col items-center gap-6 text-white lg:flex xl:left-9"
      >
        <p data-hero-fade style={staggerStyle(0)} className="vertical-label label-mono">
          Founder · Green Beret · Builder
        </p>
        <span aria-hidden="true" className="h-16 w-px bg-white/40" />
        <span
          aria-hidden="true"
          data-hero-fade
          style={staggerStyle(1)}
          className="vertical-label label-mono text-white/60"
        >
          01 — 08
        </span>
      </div>

      <div data-hero-stage className="relative z-10 min-h-[118vw] flex-1 sm:min-h-[90vw] lg:min-h-0">
        <div
          className="type-display pointer-events-none absolute inset-0 select-none text-white"
          style={{ fontStretch: '70%', fontWeight: 900 }}
        >
          {/* The heading is the name once, as plain text: its text, its
              accessible name and every extraction of the page read "Christian
              Perez". The two letter-split words beside it are the same name
              drawn as artwork, outside the heading and hidden from assistive
              technology. */}
          <h1 className="sr-only">Christian Perez</h1>
          {/* Back word: behind the portrait. */}
          <span
            aria-hidden="true"
            data-hero-back
            className="absolute inset-x-0 top-[7.25rem] block whitespace-nowrap text-center text-[21.2vw] leading-[0.8] lg:top-[12vh]"
          >
            <Letters word={FIRST_NAME} />
          </span>
          {/* Front word: crosses in front of the portrait. */}
          <span
            aria-hidden="true"
            data-hero-front
            className="absolute bottom-[4%] left-[4%] z-30 block whitespace-nowrap text-[27vw] leading-[0.8] lg:bottom-[7%] lg:left-[23.5%] lg:text-[15.5vw]"
          >
            <Letters word={LAST_NAME} start={FIRST_NAME.length} />
          </span>
        </div>

        <div
          data-hero-figure
          className="absolute inset-x-0 bottom-0 z-20 mx-auto h-[80%] w-full max-w-none lg:left-[17%] lg:right-auto lg:mx-0 lg:h-[89%] lg:w-[50%]"
        >
          <picture className="block h-full w-full">
            {!portraitFailed && <source type="image/avif" srcSet={srcSet(cutout.avif)} sizes={PORTRAIT_SIZES} />}
            {!portraitFailed && <source type="image/webp" srcSet={srcSet(cutout.webp)} sizes={PORTRAIT_SIZES} />}
            <img
              ref={portraitRef}
              data-hero-portrait
              src={cutout.fallback.src}
              onError={markPortraitFailed}
              width={cutout.width}
              height={cutout.height}
              alt={IMAGERY.home.alt}
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="h-full w-full origin-bottom object-contain object-bottom"
            />
          </picture>
        </div>

        <p
          data-hero-fade
          style={staggerStyle(2)}
          className="label-mono absolute left-5 top-[5.5rem] z-30 text-white lg:hidden"
        >
          Founder · Green Beret · Builder
        </p>
      </div>

      {/* Introduction: a black block on the bottom-right corner (full width on phones).
          Its bottom padding grows by the consent strip's height while the strip is
          up, so the strip never covers "The story" or the CTAs above it. */}
      <div
        data-hero-introduction
        className="band-ink relative z-40 px-5 pb-[calc(2rem+var(--consent-bottom,0px))] pt-8 sm:px-8 lg:absolute lg:bottom-0 lg:right-0 lg:w-[27rem] lg:px-9 lg:pb-[calc(2.25rem+var(--consent-bottom,0px))] lg:pt-9 xl:w-[30rem]"
      >
        <p
          data-hero-fade
          style={staggerStyle(3)}
          className="font-serif text-[1.75rem] italic leading-[1.1] text-ink sm:text-[2rem]"
        >
          A life in service, applied to systems.
        </p>
        <p
          data-hero-fade
          className="mt-4 text-muted"
          style={{ ...typography.bodyText, fontSize: '1rem', ...staggerStyle(4) }}
        >
          Founder &amp; CEO of QDEV INC, building software for quantum computing developers. Former Green Beret. Host of
          The Vector Podcast.
        </p>
        <div
          ref={actionsRef}
          data-launcher-clearance=""
          data-hero-actions
          data-hero-fade
          style={staggerStyle(5)}
          className="mt-6 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row"
        >
          <a
            href={SOCIAL_LINKS.qdev}
            target="_blank"
            rel="noopener noreferrer"
            className="group label-mono inline-flex min-h-12 items-center justify-between gap-4 bg-accent px-5 text-canvas transition-colors duration-300 hover:bg-ink active:scale-[0.98] touch-manipulation"
          >
            See what QDEV is building
            <Icon
              name="north_east"
              className="text-base transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </a>
          <ViewTransitionLink
            to={contactHref('project')}
            className="label-mono inline-flex min-h-12 items-center justify-center border border-ink/30 px-5 text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation"
          >
            Discuss a project
          </ViewTransitionLink>
        </div>
        <ViewTransitionLink
          ref={storyRef}
          data-launcher-clearance=""
          to="/about"
          data-hero-fade
          style={staggerStyle(6)}
          className="group label-mono mt-6 inline-flex min-h-11 items-center gap-3 text-muted transition-colors hover:text-ink touch-manipulation"
        >
          The story
          <span aria-hidden="true" className="h-px w-10 bg-current transition-all duration-300 group-hover:w-16" />
        </ViewTransitionLink>
      </div>
    </section>
  );
}
