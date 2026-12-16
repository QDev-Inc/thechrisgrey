import ViewTransitionLink from './ViewTransitionLink';
import { typography } from '../utils/typography';
import { slugify } from '../utils/slugify';
import Icon from './icons/Icon';
import { PAGE_CONTAINER } from './page/pageContainer';

interface CrossLink {
  /** Internal site path (must match a route in src/routes.ts). */
  to: string;
  /** Short label shown on the card. */
  label: string;
  /** One-sentence description of what the visitor will find at the destination. */
  description: string;
}

interface CrossLinkBandProps {
  /**
   * Page-specific heading copy. Defaults to "Explore more".
   */
  heading?: string;
  /**
   * Eyebrow chip text. Defaults to "Keep exploring".
   */
  eyebrow?: string;
  /**
   * At least two internal links to related pages. The band renders one card
   * per link; each card is a ViewTransitionLink so navigation is an SPA
   * transition (no full reload).
   */
  links: CrossLink[];
}

/**
 * "Explore more" cross-link band: surfaces two or more related internal pages
 * on isolated funnel sub-pages so visitors (and search crawlers) have a clear
 * next step instead of a dead-end. Every anchor is a ViewTransitionLink, so
 * navigation stays inside the SPA and preserves chat / scroll state.
 */
const CrossLinkBand = ({ heading = 'Explore more', eyebrow = 'Keep exploring', links }: CrossLinkBandProps) => {
  if (!links || links.length === 0) return null;

  return (
    <section className="border-t border-ink/15 bg-canvas py-16 sm:py-24" aria-labelledby="cross-link-band-heading">
      <div className={PAGE_CONTAINER}>
        <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
          <h2
            id="cross-link-band-heading"
            className="type-display text-[clamp(2.5rem,6vw,5.5rem)] leading-[0.88] text-ink"
          >
            {heading}
          </h2>
          <p className="label-mono text-accent">{eyebrow}</p>
        </div>
        <nav aria-label={heading} className="border-t border-ink/20">
          {links.map((link, index) => (
            <ViewTransitionLink
              key={link.to}
              to={link.to}
              className="group grid min-h-[48px] touch-manipulation grid-cols-[2.5rem_1fr_auto] items-baseline gap-x-4 border-b border-ink/20 py-5 transition-colors duration-200 hover:bg-accent hover:text-on-accent focus-visible:bg-accent focus-visible:text-on-accent focus-visible:outline-none sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:gap-x-8 sm:px-3"
            >
              <span
                aria-hidden="true"
                className="label-mono text-accent group-hover:text-on-accent group-focus-visible:text-on-accent"
              >
                {String(index + 1).padStart(2, '0')}
              </span>
              <h3
                id={slugify(link.label)}
                className="type-display text-[clamp(1.5rem,3vw,2.5rem)] leading-none text-ink group-hover:text-on-accent group-focus-visible:text-on-accent"
              >
                {link.label}
              </h3>
              <p
                className="col-start-2 text-muted group-hover:text-on-accent group-focus-visible:text-on-accent sm:col-start-3"
                style={typography.smallText}
              >
                {link.description}
              </p>
              <Icon
                name="arrow_forward"
                className="col-start-3 row-start-1 self-center transition-transform group-hover:translate-x-1 sm:col-start-4"
                aria-hidden="true"
              />
            </ViewTransitionLink>
          ))}
        </nav>
      </div>
    </section>
  );
};

export default CrossLinkBand;
