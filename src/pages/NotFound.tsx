import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { gsap } from '../utils/gsap';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import Icon from '../components/icons/Icon';
import { typography } from '../utils/typography';
import { isMotionDisabled } from '../utils/motion';
import { isPrerender } from '../utils/prerender';
import { useHydrated } from '../hooks/useHydrated';

const CTA_BASE =
  'label-mono inline-flex min-h-[48px] items-center justify-between gap-6 border px-5 transition-colors duration-300 active:scale-[0.98] touch-manipulation';

const QUICK_LINKS = [
  { to: '/about', label: 'About' },
  { to: '/altivum', label: 'Altivum Inc.' },
  { to: '/podcast', label: 'Podcast' },
  { to: '/beyond-the-assessment', label: 'Book' },
  { to: '/chat', label: 'AI Chat' },
];

const number = (index: number) => String(index + 1).padStart(2, '0');

/**
 * The 404 as a poster: a red field, the numerals in black running off the
 * sheet, the message set over them in white. For visitors with a mouse the
 * numerals drift a little against the pointer (GSAP `quickTo`); with reduced
 * motion, on touch, and in the prerender they simply sit still.
 *
 * The build prerenders this page into dist/404.html, which the host serves for
 * every dead link, so the markup must not name the path it was rendered at
 * (the crawl's own). The dead link's path is added by the visitor's first
 * client render: useHydrated is false in a server render and true in a client
 * one, and the crawl's client render leaves it out too.
 */
const NotFound = () => {
  const { pathname } = useLocation();
  const showPath = useHydrated() && !isPrerender();
  const posterRef = useRef<HTMLElement>(null);
  const numeralRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const poster = posterRef.current;
    const numeral = numeralRef.current;
    if (!poster || !numeral || isMotionDisabled()) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

    const moveX = gsap.quickTo(numeral, 'x', { duration: 0.9, ease: 'power3.out' });
    const moveY = gsap.quickTo(numeral, 'y', { duration: 0.9, ease: 'power3.out' });
    const onMove = (event: PointerEvent) => {
      const bounds = poster.getBoundingClientRect();
      moveX(((event.clientX - bounds.left) / bounds.width - 0.5) * -48);
      moveY(((event.clientY - bounds.top) / bounds.height - 0.5) * -28);
    };
    poster.addEventListener('pointermove', onMove);
    return () => {
      poster.removeEventListener('pointermove', onMove);
      gsap.killTweensOf(numeral);
    };
  }, []);

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Page Not Found"
        description="The page you're looking for doesn't exist."
        url="https://thechrisgrey.com/404"
        noindex={true}
      />

      <section
        ref={posterRef}
        className="band-signal relative isolate flex min-h-[86svh] flex-col justify-end overflow-hidden px-5 pb-12 pt-28 sm:px-8 md:pb-16 lg:px-12"
      >
        {/* 404 Number */}
        <span
          ref={numeralRef}
          aria-hidden="true"
          className="type-display pointer-events-none absolute -right-[3vw] top-14 -z-10 select-none text-[clamp(15rem,54vw,52rem)] text-accent md:top-6"
          style={{ lineHeight: 0.78 }}
        >
          404
        </span>
        <span
          aria-hidden="true"
          className="vertical-label label-mono absolute right-4 top-28 hidden text-ink min-[100rem]:block"
        >
          Off the grid
        </span>

        <p className="label-mono mb-5 flex max-w-full items-center gap-3 text-ink md:mb-7">
          <span aria-hidden="true" className="h-px w-8 shrink-0 bg-ink" />
          <span aria-hidden="true">Error</span>
          <span className="truncate normal-case tracking-[0.04em]">{showPath ? pathname : null}</span>
        </p>

        {/* Message */}
        <h1 className="type-display text-[clamp(4rem,1rem+13vw,14rem)] text-ink" style={{ lineHeight: 0.8 }}>
          Page Not Found
        </h1>

        <div className="mt-8 grid gap-8 md:mt-10 lg:grid-cols-12 lg:items-end">
          <p className="max-w-md text-ink lg:col-span-5" style={typography.leadText}>
            Looks like this page went off the grid. Let's get you back on track.
          </p>

          {/* Navigation Links */}
          <div className="flex flex-col gap-2.5 sm:flex-row lg:col-span-7 lg:justify-end">
            <ViewTransitionLink
              to="/"
              className={`${CTA_BASE} group border-ink bg-ink text-accent hover:border-accent hover:bg-accent hover:text-on-accent`}
            >
              Go Home
              <Icon
                name="arrow_forward"
                className="text-base transition-transform duration-300 group-hover:translate-x-1"
              />
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/blog"
              className={`${CTA_BASE} border-ink bg-canvas text-ink hover:bg-ink hover:text-accent`}
            >
              Read the Blog
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/contact"
              className={`${CTA_BASE} border-ink bg-canvas text-ink hover:bg-ink hover:text-accent`}
            >
              Get in Touch
            </ViewTransitionLink>
          </div>
        </div>
      </section>

      {/* Quick Links */}
      <section className="bg-canvas pt-12 md:pt-16">
        <p className="label-mono mb-6 flex items-center gap-3 px-5 text-muted sm:px-8 lg:px-12">
          <span aria-hidden="true" className="h-px w-8 bg-accent" />
          Or check out these pages:
        </p>
        <ol className="border-t border-ink/20">
          {QUICK_LINKS.map((link, index) => (
            <li key={link.to} className="border-b border-ink/20">
              <ViewTransitionLink
                to={link.to}
                className="group relative grid min-h-[44px] grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-5 py-4 touch-manipulation sm:px-8 md:grid-cols-[3.5rem_minmax(0,1fr)_auto] md:gap-x-6 md:py-5 lg:px-12"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
                />
                <span
                  aria-hidden="true"
                  className="label-mono relative text-accent transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent"
                >
                  {number(index)}
                </span>
                <span
                  className="type-display relative text-[clamp(1.9rem,1rem+4.5vw,4.75rem)] text-ink transition-[color,transform] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:text-on-accent group-focus-visible:text-on-accent md:group-hover:translate-x-4"
                  style={{ lineHeight: 0.9 }}
                >
                  {link.label}
                </span>
                <Icon
                  name="north_east"
                  className="relative text-2xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-focus-visible:text-on-accent md:text-3xl"
                />
              </ViewTransitionLink>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
};

export default NotFound;
