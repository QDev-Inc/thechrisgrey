import type { ReactNode } from 'react';
import ResponsiveImage, { type ResponsiveImageSource } from '../ResponsiveImage';
import Breadcrumbs from '../Breadcrumbs';
import DirectAnswerSummary from '../aeo/DirectAnswerSummary';
import { slugify } from '../../utils/slugify';
import { PAGE_CONTAINER } from './pageContainer';

/**
 * Building blocks for inner pages, in the homepage's visual language
 * (HeroBento): tight semibold display type, rounded bordered panels, one left
 * edge for every section. They replace the full-height wordmark heroes, which
 * opened each page on an empty screen in a second, unrelated type style.
 */

const EYEBROW = 'text-xs font-medium uppercase tracking-[0.2em] text-altivum-gold';

const BAND_TONES = {
  dark: 'bg-altivum-dark',
  navy: 'bg-linear-to-b from-[#111827] to-[#141d2c] border-y border-white/[0.07]',
  blue: 'bg-linear-to-b from-[#16263a] to-[#223a55]',
} as const;

interface SectionBandProps {
  children: ReactNode;
  /** Alternate `dark` and `navy` down a page so sections read as separate. */
  tone?: keyof typeof BAND_TONES;
  className?: string;
  /** Skip the page container, for sections that manage their own width. */
  bare?: boolean;
}

export const SectionBand = ({ children, tone = 'dark', className = '', bare = false }: SectionBandProps) => (
  <section className={`py-14 md:py-24 ${BAND_TONES[tone]} ${className}`}>
    {bare ? children : <div className={PAGE_CONTAINER}>{children}</div>}
  </section>
);

interface SectionHeadingProps {
  /** Small gold label above the heading: a date, a category, a place. */
  eyebrow?: string;
  children: string;
  as?: 'h2' | 'h3';
  id?: string;
  className?: string;
}

/** Short section heading with an optional eyebrow. The id is the slug of the text. */
export const SectionHeading = ({ eyebrow, children, as: Tag = 'h2', id, className = '' }: SectionHeadingProps) => (
  <div className={className}>
    {eyebrow && <p className={`${EYEBROW} mb-3`}>{eyebrow}</p>}
    <Tag
      id={id ?? slugify(children)}
      className="text-balance text-3xl font-semibold leading-[1.1] tracking-[-0.035em] text-white md:text-[2.5rem]"
    >
      {children}
    </Tag>
  </div>
);

interface PhotoFrameProps {
  src: ResponsiveImageSource;
  alt: string;
  sizes: string;
  /** Tailwind aspect-ratio and any sizing classes, e.g. `aspect-[4/5]`. */
  className?: string;
  /** Short uppercase caption over the bottom edge. */
  caption?: string;
  priority?: boolean;
  /** CSS object-position for the crop, e.g. `50% 20%`. */
  position?: string;
}

/** Rounded, bordered photo with the same muted grade as the homepage portrait. */
export const PhotoFrame = ({ src, alt, sizes, className = '', caption, priority, position }: PhotoFrameProps) => (
  <figure className={`relative overflow-hidden rounded-[1.5rem] border border-white/10 bg-altivum-navy ${className}`}>
    <ResponsiveImage
      src={src}
      alt={alt}
      sizes={sizes}
      priority={priority}
      className="h-full w-full object-cover saturate-[0.8] contrast-105 brightness-90"
      style={position ? { objectPosition: position } : undefined}
    />
    {caption && (
      <figcaption className="absolute inset-x-0 bottom-0 bg-linear-to-t from-altivum-dark/95 to-transparent px-5 pb-4 pt-10 text-xs font-semibold uppercase leading-relaxed tracking-[0.18em] text-white">
        {caption}
      </figcaption>
    )}
  </figure>
);

interface PageHeroProps {
  breadcrumbs: { name: string; url: string }[];
  eyebrow: string;
  /** The visible page title. */
  title: string;
  /** Screen-reader-only text placed before / after the title inside the h1. */
  titlePrefix?: string;
  titleSuffix?: string;
  /** Direct-answer summary text (rendered with the `data-aio-summary` contract). */
  summary: string;
  /** Buttons or links under the summary. */
  actions?: ReactNode;
  /** Anything else under the actions in the copy column, e.g. stats. */
  footnote?: ReactNode;
  /** Right-hand column on desktop, below the copy on phones. */
  media: ReactNode;
  /** Full-width row under the two columns. */
  below?: ReactNode;
}

/**
 * Inner-page hero: name, summary, action and a picture in the first screen.
 * Sized to its content, not to the viewport.
 */
export const PageHero = ({
  breadcrumbs,
  eyebrow,
  title,
  titlePrefix,
  titleSuffix,
  summary,
  actions,
  footnote,
  media,
  below,
}: PageHeroProps) => (
  <section className="relative overflow-hidden bg-[radial-gradient(900px_420px_at_85%_0%,rgba(46,74,107,0.5),transparent_70%)] pt-24 pb-10 md:pb-16">
    <div className={PAGE_CONTAINER}>
      {/* Visible breadcrumb trail, mirroring the BreadcrumbList JSON-LD from <SEO>. */}
      <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />
      <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:gap-12">
        <div className="flex min-w-0 flex-col items-start gap-5">
          <p className={EYEBROW}>{eyebrow}</p>
          <h1 className="text-balance text-4xl font-semibold leading-[1.02] tracking-[-0.045em] text-white sm:text-5xl xl:text-6xl">
            {titlePrefix && <span className="sr-only">{titlePrefix} </span>}
            {title}
            {titleSuffix && <span className="sr-only"> {titleSuffix}</span>}
          </h1>
          {/* Direct-answer summary: first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
          <DirectAnswerSummary text={summary} className="max-w-[34em]" />
          {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
          {footnote}
        </div>
        <div className="min-w-0">{media}</div>
      </div>
      {below}
    </div>
  </section>
);

/** Class strings for the two button styles used in heroes and cards. */
export const BUTTON_OUTLINE =
  'inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-altivum-gold/60 px-5 text-sm font-medium text-altivum-gold transition-colors hover:bg-altivum-gold hover:text-altivum-dark active:scale-[0.98] touch-manipulation';
export const BUTTON_QUIET =
  'inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-white/15 px-5 text-sm font-medium text-altivum-silver transition-colors hover:border-altivum-gold/50 hover:text-white active:scale-[0.98] touch-manipulation';
export const BUTTON_SOLID =
  'inline-flex min-h-12 items-center gap-2.5 rounded-lg border border-altivum-gold bg-altivum-gold px-5 text-sm font-medium text-altivum-dark transition-shadow hover:shadow-[0_0_20px_rgba(197,165,114,0.3)] active:scale-[0.98] touch-manipulation';
export const PANEL = 'rounded-[1.5rem] border border-white/10 bg-altivum-navy/70';
export const EYEBROW_CLASS = EYEBROW;
