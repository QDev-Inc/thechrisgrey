import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import { SOCIAL_LINKS } from '../../constants/links';
import { typography } from '../../utils/typography';
import { isMotionDisabled } from '../../utils/motion';
import cutoutSmall from '../../assets/portrait-cutout-720.webp';
import cutoutLarge from '../../assets/portrait-cutout-1200.webp';

gsap.registerPlugin(ScrollTrigger);

const FALLBACK_PORTRAIT = '/press-kit/headshots/Professional%20Headshot.png';

/** One word of the name, split into letters so each can rise on its own. */
const Letters = ({ word }: { word: string }) => (
  <>
    {word.split('').map((letter, index) => (
      <span key={index} className="inline-block overflow-hidden align-bottom">
        <span data-hero-letter className="inline-block will-change-transform">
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
 * Everything is real DOM text and one <img>; GSAP only moves it (letters rise
 * on load, the layers drift apart on scroll and lean toward the pointer). With
 * motion disabled, or before the script runs, the composition is simply still.
 */
export default function HomeHero() {
  const rootRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || isMotionDisabled()) return;

    const context = gsap.context(() => {
      const letters = gsap.utils.toArray<HTMLElement>('[data-hero-letter]');
      const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
      intro
        .from(letters, { yPercent: 110, duration: 1.1, stagger: 0.035 })
        .from('[data-hero-portrait]', { yPercent: 6, scale: 1.06, duration: 1.4, ease: 'power3.out' }, 0)
        .from('[data-hero-fade]', { y: 24, autoAlpha: 0, duration: 0.8, stagger: 0.08 }, 0.45);

      // The three depths separate as the page scrolls: back word lags, front word leads.
      const drift = { trigger: root, start: 'top top', end: 'bottom top', scrub: 0.6 };
      gsap.to('[data-hero-back]', { yPercent: 28, ease: 'none', scrollTrigger: drift });
      gsap.to('[data-hero-front]', { xPercent: -9, ease: 'none', scrollTrigger: drift });
      gsap.to('[data-hero-figure]', { yPercent: 7, ease: 'none', scrollTrigger: drift });

      // Pointer parallax, fine pointers only.
      if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
        const layers = [
          { target: '[data-hero-back]', depth: -14 },
          { target: '[data-hero-portrait]', depth: 10 },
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
      className="band-signal relative isolate flex flex-col overflow-hidden lg:h-svh lg:max-h-[62rem] lg:min-h-[46rem]"
    >
      {/* Charcoal column: holds the edge labels on desktop. */}
      <div aria-hidden="true" className="absolute inset-y-0 left-0 hidden w-[21%] bg-[#161616] lg:block" />

      {/* Edge labels */}
      <div className="pointer-events-none absolute bottom-10 left-6 z-30 hidden flex-col items-center gap-6 text-white lg:flex xl:left-9">
        <p data-hero-fade className="vertical-label label-mono">
          Founder · Operator · Builder
        </p>
        <span aria-hidden="true" className="h-16 w-px bg-white/40" />
        <span aria-hidden="true" data-hero-fade className="vertical-label label-mono text-white/60">
          01 — 08
        </span>
      </div>

      <div className="relative z-10 min-h-[118vw] flex-1 sm:min-h-[90vw] lg:min-h-0">
        <h1
          className="type-display pointer-events-none absolute inset-0 select-none text-white"
          style={{ fontStretch: '70%', fontWeight: 900 }}
        >
          {/* The name once, as plain text, for assistive technology; the two
              letter-split words below are the same name drawn as artwork. */}
          <span className="sr-only">Christian Perez</span>
          {/* Back word: behind the portrait. */}
          <span
            aria-hidden="true"
            data-hero-back
            className="absolute inset-x-0 top-[7.25rem] block whitespace-nowrap text-center text-[21.2vw] leading-[0.8] lg:top-[12vh]"
          >
            <Letters word="Christian" />
          </span>
          {/* Front word: crosses in front of the portrait. */}
          <span
            aria-hidden="true"
            data-hero-front
            className="absolute bottom-[4%] left-[4%] z-30 block whitespace-nowrap text-[27vw] leading-[0.8] lg:bottom-[7%] lg:left-[23.5%] lg:text-[15.5vw]"
          >
            <Letters word="Perez" />
          </span>
        </h1>

        <div
          data-hero-figure
          className="absolute inset-x-0 bottom-0 z-20 mx-auto h-[80%] w-full max-w-none lg:left-[17%] lg:right-auto lg:mx-0 lg:h-[89%] lg:w-[50%]"
        >
          <img
            data-hero-portrait
            src={cutoutLarge}
            srcSet={`${cutoutSmall} 720w, ${cutoutLarge} 1200w`}
            sizes="(min-width: 1024px) 50vw, 100vw"
            onError={(event) => {
              const image = event.currentTarget;
              if (image.dataset.fallback) return;
              image.dataset.fallback = 'true';
              image.removeAttribute('srcset');
              image.src = FALLBACK_PORTRAIT;
            }}
            width={1200}
            height={1369}
            alt="Christian Perez"
            loading="eager"
            decoding="async"
            fetchPriority="high"
            className="h-full w-full origin-bottom object-contain object-bottom"
          />
        </div>

        <p data-hero-fade className="label-mono absolute left-5 top-[5.5rem] z-30 text-white lg:hidden">
          Founder · Operator · Builder
        </p>
      </div>

      {/* Introduction: a black block on the bottom-right corner (full width on phones). */}
      <div className="band-ink relative z-40 px-5 py-8 sm:px-8 lg:absolute lg:bottom-0 lg:right-0 lg:w-[27rem] lg:px-9 lg:py-9 xl:w-[30rem]">
        <p data-hero-fade className="font-serif text-[1.75rem] italic leading-[1.1] text-ink sm:text-[2rem]">
          A life in service, applied to systems.
        </p>
        <p data-hero-fade className="mt-4 text-muted" style={{ ...typography.bodyText, fontSize: '1rem' }}>
          Founder &amp; CEO of QDEV INC, building software for quantum computing developers. Former Green Beret. Host of
          The Vector Podcast.
        </p>
        <div data-hero-fade className="mt-6 flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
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
            to="/contact"
            className="label-mono inline-flex min-h-12 items-center justify-center border border-ink/30 px-5 text-ink transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation"
          >
            Discuss a project
          </ViewTransitionLink>
        </div>
        <ViewTransitionLink
          to="/about"
          data-hero-fade
          className="group label-mono mt-6 inline-flex min-h-11 items-center gap-3 text-muted transition-colors hover:text-ink touch-manipulation"
        >
          The story
          <span aria-hidden="true" className="h-px w-10 bg-current transition-all duration-300 group-hover:w-16" />
        </ViewTransitionLink>
      </div>
    </section>
  );
}
