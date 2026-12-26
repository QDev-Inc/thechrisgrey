import { useRef, type ReactNode } from 'react';
import ResponsiveImage, { type ResponsiveImageSource } from '../ResponsiveImage';
import Breadcrumbs from '../Breadcrumbs';
import DirectAnswerSummary from '../aeo/DirectAnswerSummary';
import { slugify } from '../../utils/slugify';
import { staggerStyle } from '../../utils/motion';
import { typography } from '../../utils/typography';
import { PAGE_CONTAINER } from './pageContainer';
import { PosterKeyword } from './PosterKeyword';
import { KEYWORD_TARGET, keywordScope } from './keywordScope';
import { RuleDraw } from './ScrollMotion';
import { useMotionScope, useScrollReveal } from './scrollReveal';
import { PosterHero } from './PosterHero';
import type { PosterArt } from './posterLayout';

/**
 * Building blocks for inner pages, in the homepage's visual language:
 * condensed uppercase display type, mono captions, square hairline panels,
 * black-and-white photographs, one left edge for every section.
 *
 * Their motion is built in, so every page that uses them moves the same way:
 * PageHero plays the CSS hero entrance from the first paint, PhotoFrame wipes
 * in the first time it is scrolled to, and SectionHeading draws a hairline
 * beside its eyebrow. All of it renders the finished state as markup.
 */

const EYEBROW = 'label-mono text-accent';

/** Section grounds: the page's own canvas, its opposite, or the red field. */
const BAND_TONES = {
  dark: 'bg-canvas',
  inverse: 'band-inverse',
  signal: 'band-signal',
} as const;

interface SectionBandProps {
  children: ReactNode;
  /** Alternate `dark` and `inverse` down a page so sections read as separate. */
  tone?: keyof typeof BAND_TONES;
  className?: string;
  /** Skip the page container, for sections that manage their own width. */
  bare?: boolean;
  /** Leave the band off paper: one that only holds a player, a form or a control. */
  screenOnly?: boolean;
}

export const SectionBand = ({
  children,
  tone = 'dark',
  className = '',
  bare = false,
  screenOnly = false,
}: SectionBandProps) => (
  <section data-print={screenOnly ? 'hide' : undefined} className={`py-14 md:py-24 ${BAND_TONES[tone]} ${className}`}>
    {bare ? children : <div className={PAGE_CONTAINER}>{children}</div>}
  </section>
);

interface SectionHeadingProps {
  /** Small accent label above the heading: a date, a category, a place. */
  eyebrow?: string;
  children: string;
  as?: 'h2' | 'h3';
  id?: string;
  className?: string;
  /**
   * A short poster word set at display scale above the heading, which then
   * drops to sectionHeader size. For a band whose heading is a question, so
   * it reads as a poster rather than an FAQ. Decoration only: aria-hidden,
   * and the heading's text, level and id are unchanged (see PosterKeyword).
   */
  keyword?: string;
}

/** The eyebrow row above every SectionHeading: h-4 + mb-3, which its scroll margin matches. */
const EYEBROW_ROW_HEIGHT = '1.75rem';

/**
 * Short section heading with an optional eyebrow. The id is the slug of the
 * text. A hairline runs out from the eyebrow (or sits above the heading when
 * there is none) and draws itself once as the heading scrolls into view.
 *
 * The heading is the fragment target, and its scroll margin is exactly the
 * eyebrow row above it (h-4 + mb-3 = scroll-mt-7), so an in-page link lands
 * the eyebrow on the anchor line under the nav instead of hiding it there.
 * With a `keyword`, the margin also covers the word (src/index.css, "Poster
 * keywords").
 */
export const SectionHeading = ({
  eyebrow,
  children,
  as: Tag = 'h2',
  id,
  className = '',
  keyword,
}: SectionHeadingProps) => {
  const eyebrowRow = (
    <div className="mb-3 flex h-4 max-w-xl items-center gap-4">
      {eyebrow && <p className={`${EYEBROW} shrink-0`}>{eyebrow}</p>}
      <RuleDraw className="min-w-8 flex-1" />
    </div>
  );

  if (keyword) {
    return (
      <div {...keywordScope(keyword, 'band', EYEBROW_ROW_HEIGHT)} className={className}>
        {eyebrowRow}
        <PosterKeyword>{keyword}</PosterKeyword>
        <Tag
          {...KEYWORD_TARGET}
          id={id ?? slugify(children)}
          className="text-balance text-ink"
          style={typography.sectionHeader}
        >
          {children}
        </Tag>
      </div>
    );
  }

  return (
    <div className={className}>
      {eyebrowRow}
      <Tag
        id={id ?? slugify(children)}
        className="scroll-mt-7 type-display text-balance text-[2.5rem] leading-[0.92] text-ink md:text-[3.5rem]"
      >
        {children}
      </Tag>
    </div>
  );
};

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
  /** Keep the image in its own colours. For badges and certificates, whose colours are the issuer's brand. */
  color?: boolean;
  /**
   * Wipe the frame in, once, the first time it is scrolled to (a frame on
   * screen at load never moves). On by default for photographs; badges and
   * certificates (`color`) sit still unless this is set.
   */
  reveal?: boolean;
}

/**
 * Square photo in the site's black-and-white grade, unless `color` keeps the
 * original. Its scroll reveal opens the frame downwards from its top edge
 * while the picture settles from slightly enlarged; inside a Parallax, which
 * already moves the picture, only the frame opens, and inside a Reveal, which
 * already plays an entrance, nothing is added.
 */
export const PhotoFrame = ({
  src,
  alt,
  sizes,
  className = '',
  caption,
  priority,
  position,
  color,
  reveal = !color,
}: PhotoFrameProps) => {
  const ref = useRef<HTMLElement>(null);
  const scope = useMotionScope();
  const revealed = reveal && !scope.entrance;
  useScrollReveal(ref, revealed);

  return (
    <figure
      ref={ref}
      data-frame-reveal={revealed ? (scope.parallax ? 'clip' : 'wipe') : undefined}
      className={`relative overflow-hidden bg-surface ${className}`}
    >
      <ResponsiveImage
        src={src}
        alt={alt}
        sizes={sizes}
        priority={priority}
        className={`h-full w-full object-cover ${color ? '' : 'grayscale contrast-[1.08]'}`}
        style={position ? { objectPosition: position } : undefined}
      />
      {caption && (
        <figcaption className="absolute inset-x-0 bottom-0 label-mono bg-linear-to-t from-black/85 to-transparent px-5 pb-4 pt-12 text-white">
          {caption}
        </figcaption>
      )}
    </figure>
  );
};

interface PageHeroSlots {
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
  /** Full-width row under the two columns (under the band, for a poster). */
  below?: ReactNode;
}

interface CompactHeroProps extends PageHeroSlots {
  /** The default: sized to its content, for every page but the flagships. */
  variant?: 'compact';
  /** Right-hand column on desktop, below the copy on phones. Omit for a full-width title. */
  media?: ReactNode;
  /** Rotated caption down the hero's left edge on wide screens (defaults to the eyebrow). */
  edgeLabel?: string;
}

interface PosterVariantProps extends PageHeroSlots {
  /**
   * The flagship pages' viewport-scale red band (PosterHero.tsx): the title at
   * poster scale around the page's picture, the summary on a black block.
   */
  variant: 'poster';
  poster: PosterArt;
}

export type PageHeroProps = CompactHeroProps | PosterVariantProps;

/**
 * Inner-page hero: name, summary, action and a picture in the first screen.
 *
 * The default (`compact`) is sized to its content, not to the viewport. The
 * `poster` variant (PosterHero.tsx) is a red band the height of the viewport
 * on wide screens, for the flagship pages only (/about, /podcast, /altivum);
 * a route that opens on it sets `heroTone: 'signal'` in src/routes.ts.
 *
 * Either is a HeroIntro of its own (`data-hero-intro`): from the first paint
 * the h1 wipes up (a poster's two lines rise), then the summary, actions,
 * footnote, the block behind the picture and the `below` row rise in turn (the
 * CSS in src/index.css). The picture itself is in place from the first paint:
 * it is usually the page's largest paint, and fading it in would only delay
 * that. Do not mark anything passed in as `data-intro`: PageHero already wraps
 * each slot, and a nested one would rise twice.
 */
export const PageHero = (props: PageHeroProps) =>
  props.variant === 'poster' ? <PosterHero {...props} /> : <CompactHero {...props} />;

const CompactHero = ({
  breadcrumbs,
  eyebrow,
  title,
  titlePrefix,
  titleSuffix,
  summary,
  actions,
  footnote,
  media,
  edgeLabel,
  below,
}: CompactHeroProps) => (
  <section
    data-hero-intro
    data-nav-clear
    className="relative overflow-hidden border-b border-ink/15 pt-24 pb-10 md:pt-28 md:pb-16"
  >
    <span
      aria-hidden="true"
      className="vertical-label label-mono absolute bottom-16 left-4 hidden text-muted min-[100rem]:block"
    >
      {edgeLabel ?? eyebrow}
    </span>
    <div className={PAGE_CONTAINER}>
      {/* Visible breadcrumb trail, mirroring the BreadcrumbList JSON-LD from <SEO>. */}
      <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />
      <div
        className={`grid items-end gap-10 ${media ? 'md:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] md:gap-14' : ''}`}
      >
        <div className="flex min-w-0 flex-col items-start gap-6">
          <p className={`${EYEBROW} flex items-center gap-3`}>
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            {eyebrow}
          </p>
          <h1
            className={`type-display text-balance text-ink ${
              media ? 'text-[clamp(3.25rem,1.5rem+6.2vw,7.5rem)]' : 'text-display-2xl'
            }`}
          >
            {titlePrefix && <span className="sr-only">{titlePrefix} </span>}
            {title}
            {titleSuffix && <span className="sr-only"> {titleSuffix}</span>}
          </h1>
          {/* Direct-answer summary: first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
          <DirectAnswerSummary text={summary} className="max-w-[34em]" />
          {actions && (
            <div data-intro style={staggerStyle(1)} className="flex flex-wrap gap-2.5">
              {actions}
            </div>
          )}
          {footnote && (
            <div data-intro style={staggerStyle(2)}>
              {footnote}
            </div>
          )}
        </div>
        {media && (
          <div className="relative min-w-0">
            {/* Red corner block and a field of plus marks behind the picture. */}
            <div
              aria-hidden="true"
              data-intro
              style={staggerStyle(1)}
              className="absolute -left-3 -top-3 size-20 bg-accent md:-left-4 md:-top-4 md:size-28"
            />
            <div
              aria-hidden="true"
              data-intro
              style={staggerStyle(2)}
              className="plus-grid absolute -bottom-8 -right-8 left-1/3 top-1/2 hidden md:block"
            />
            <div className="relative">{media}</div>
          </div>
        )}
      </div>
      {below && (
        <div data-intro style={staggerStyle(3)}>
          {below}
        </div>
      )}
    </div>
  </section>
);

/** Class strings for the two button styles used in heroes and cards. */
export const BUTTON_OUTLINE =
  'label-mono inline-flex min-h-12 items-center gap-2.5 border border-ink px-5 text-ink transition-colors hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation';
export const BUTTON_QUIET =
  'label-mono inline-flex min-h-12 items-center gap-2.5 border border-ink/25 px-5 text-muted transition-colors hover:border-ink hover:text-ink active:scale-[0.98] touch-manipulation';
export const BUTTON_SOLID =
  'label-mono inline-flex min-h-12 items-center gap-2.5 border border-accent bg-accent px-5 text-canvas transition-colors hover:border-ink hover:bg-ink active:scale-[0.98] touch-manipulation';
export const PANEL = 'border border-ink/15 bg-surface';
export const EYEBROW_CLASS = EYEBROW;
