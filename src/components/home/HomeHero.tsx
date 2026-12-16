import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import { SOCIAL_LINKS } from '../../constants/links';
import { typography } from '../../utils/typography';
import portraitSmall from '../../assets/hero-portrait-480.jpg';
import portraitMedium from '../../assets/hero-portrait-960.jpg';
import portraitLarge from '../../assets/hero-portrait-1280.jpg';

const CREDENTIALS = ['Green Beret · 18D', 'Bronze Star', 'AWS Community Builder', 'Author'] as const;

/**
 * Homepage opening: a large serif name over a full-bleed portrait, then (in
 * `QdevBand`, rendered right after it) QDEV INC. QDEV is the primary company, so it gets its own
 * accent-coloured band; Altivum and the rest live in the index that follows
 * on the page.
 *
 * The caption sits on the photograph, so it uses literal white/black rather
 * than the theme's ink/canvas roles and reads the same in both themes.
 */
export default function HomeHero() {
  return (
    <section className="relative overflow-hidden bg-canvas pt-24 sm:pt-28">
      {/* Faint survey grid: texture, not content. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(color-mix(in_oklab,var(--color-ink)_5%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklab,var(--color-ink)_5%,transparent)_1px,transparent_1px)] [background-size:3.5rem_3.5rem] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
      />

      <div className="relative mx-auto grid max-w-7xl gap-8 px-5 pb-10 sm:px-6 lg:grid-cols-12 lg:items-end lg:gap-12 lg:px-12 lg:pb-16">
        <div className="lg:col-span-7 lg:pb-6">
          <p className="mb-5 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Founder · Operator · Builder
          </p>
          <h1
            className="text-balance text-ink"
            style={{ ...typography.heroHeader, fontSize: 'clamp(3.5rem, 2rem + 7.5vw, 7rem)', lineHeight: 0.95 }}
          >
            Christian <em className="font-normal italic text-accent">Perez</em>
          </h1>
          <p className="mt-6 max-w-xl text-muted" style={typography.leadText}>
            Founder &amp; CEO of QDEV INC, building software for quantum computing developers. Former Green Beret. Host
            of The Vector Podcast.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a
              href={SOCIAL_LINKS.qdev}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-accent px-6 text-sm font-semibold text-canvas transition duration-300 hover:shadow-[0_0_24px_color-mix(in_oklab,var(--color-accent)_35%,transparent)] active:scale-[0.98] touch-manipulation"
            >
              See what QDEV is building
              <Icon name="north_east" className="text-base transition-transform group-hover:translate-x-0.5" />
            </a>
            <ViewTransitionLink
              to="/contact"
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-ink/25 px-6 text-sm font-semibold text-ink transition-colors duration-300 hover:border-accent hover:text-accent active:scale-[0.98] touch-manipulation"
            >
              Discuss a project
            </ViewTransitionLink>
          </div>
        </div>

        <figure className="relative lg:col-span-5">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-surface sm:aspect-[5/4] lg:aspect-[4/5]">
            <img
              src={portraitMedium}
              srcSet={`${portraitSmall} 480w, ${portraitMedium} 960w, ${portraitLarge} 1280w`}
              sizes="(min-width: 1024px) 520px, 100vw"
              onError={(event) => {
                const image = event.currentTarget;
                if (image.dataset.fallback) return;
                image.dataset.fallback = 'true';
                image.removeAttribute('srcset');
                image.src = '/press-kit/headshots/Professional%20Headshot.png';
              }}
              width={960}
              height={960}
              alt="Christian Perez"
              loading="eager"
              decoding="async"
              fetchPriority="high"
              className="h-full w-full object-cover object-[50%_30%]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 to-transparent"
            />
            <figcaption className="absolute inset-x-5 bottom-5 flex items-end justify-between gap-4">
              <span className="max-w-[14rem] text-sm font-medium leading-snug text-white">
                A life in service, applied to systems.
              </span>
              <ViewTransitionLink
                to="/about"
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/15 px-4 text-xs font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md transition-colors hover:bg-white/25 touch-manipulation"
              >
                The story <Icon name="arrow_forward" className="text-sm" />
              </ViewTransitionLink>
            </figcaption>
          </div>
        </figure>
      </div>

      <ul className="relative mx-auto flex max-w-7xl flex-wrap gap-x-6 gap-y-2 border-t border-ink/10 px-5 py-5 text-xs font-medium uppercase tracking-[0.16em] text-muted sm:px-6 lg:px-12">
        {CREDENTIALS.map((item) => (
          <li key={item} className="flex items-center gap-2">
            <span aria-hidden="true" className="size-1 rounded-full bg-accent" />
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** QDEV INC: the primary company, directly under the introduction. */
export function QdevBand() {
  return (
    <section aria-labelledby="qdev-inc" className="bg-canvas px-3 pb-3 sm:px-6 lg:px-12">
      <a
        href={SOCIAL_LINKS.qdev}
        target="_blank"
        rel="noopener noreferrer"
        className="group relative mx-auto block max-w-7xl overflow-hidden rounded-[1.75rem] bg-accent p-7 text-canvas transition duration-300 hover:shadow-[0_24px_80px_color-mix(in_oklab,var(--color-accent)_30%,transparent)] sm:p-10 lg:p-14 touch-manipulation"
      >
        {/* Interference rings, a nod to the quantum work. Decorative. */}
        <svg
          aria-hidden="true"
          viewBox="0 0 400 400"
          className="pointer-events-none absolute -right-24 -top-24 size-[26rem] opacity-25 transition-transform duration-700 group-hover:scale-110 sm:size-[34rem]"
          fill="none"
          stroke="currentColor"
        >
          {[40, 75, 110, 145, 180].map((r) => (
            <circle key={r} cx="200" cy="200" r={r} strokeWidth="1" />
          ))}
          <circle cx="290" cy="200" r="90" strokeWidth="1" />
          <circle cx="290" cy="200" r="55" strokeWidth="1" />
        </svg>

        <div className="relative">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em]">
            <span aria-hidden="true" className="relative flex size-2">
              <span className="absolute inline-flex size-full rounded-full bg-canvas opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-canvas" />
            </span>
            What I&apos;m building now
          </p>
          <h2
            id="qdev-inc"
            className="mt-10 text-canvas sm:mt-14"
            style={{ ...typography.heroHeader, fontSize: 'clamp(3.25rem, 2rem + 6.5vw, 6.5rem)', lineHeight: 0.92 }}
          >
            QDEV INC
          </h2>
          <div className="mt-5 flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
            <p className="max-w-lg text-canvas/85" style={typography.leadText}>
              Software for quantum computing developers. I&apos;m the founder and CEO, and it is where most of my work
              goes today.
            </p>
            <span className="inline-flex min-h-12 shrink-0 items-center gap-2 self-start rounded-full bg-canvas px-6 text-sm font-semibold text-ink transition-transform duration-300 group-hover:translate-x-1 sm:self-auto">
              quantumdev.io <Icon name="north_east" className="text-base" />
            </span>
          </div>
        </div>
      </a>
    </section>
  );
}
