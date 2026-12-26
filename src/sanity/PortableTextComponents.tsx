import type { PortableTextBlockComponent, PortableTextComponents } from '@portabletext/react';
import type {
  CodeBlock,
  CodeBlockSource,
  Callout,
  YouTube,
  Divider,
  PullQuote,
  BookReference,
  SanityBlock,
} from './types';
import { isRenderableImageSource } from './guards';
// Authored-href policy (scheme allowlist + internal-path resolution) now lives
// in its own module so BlogPost's `pdfUrl` — the third CMS-supplied href — is
// held to the same standard as the link mark and the bookReference card.
import { isAllowedHref, namesItsAddress, resolveInternalPath } from './href';
import { imageAspectRatio } from './imageMeta';
import YouTubeFacade from '../components/YouTubeFacade';
import HighlightedCodeBlock from '../components/HighlightedCodeBlock';
import SanityResponsiveImage from '../components/SanityResponsiveImage';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { getYouTubeId } from '../utils/youtube';
import { typography } from '../utils/typography';
import { slugify, textFromChildren } from '../utils/slugify';
import Icon from '../components/icons/Icon';

// Callout icon, label and frame per type. Every callout is a square hairline
// panel; only the two that ask for attention take the accent rule.
const calloutStyles = {
  note: { frame: 'border-ink/20', icon: 'info', label: 'Note' },
  tip: { frame: 'border-ink/20', icon: 'lightbulb', label: 'Tip' },
  warning: { frame: 'border-accent', icon: 'warning', label: 'Warning' },
  important: { frame: 'border-accent', icon: 'priority_high', label: 'Important' },
};

/** Captions under figures: the mono voice, left aligned under a short rule. */
const FIGCAPTION = 'label-mono mt-3 border-t border-ink/20 pt-3 text-muted';

/** In-article headings take the display voice without uppercase, like the article title. */
const BODY_HEADING = { ...typography.sectionHeader, textTransform: 'none', lineHeight: 1 } as const;

const nonEmptyString = (value: unknown) => (typeof value === 'string' && value ? value : undefined);

/**
 * The source, language and filename of a code block in either stored shape
 * (see `CodeBlock`). Reading only the nested one rendered every block of a
 * flat-shaped essay as an empty frame. `codeBlockSource` in
 * scripts/lib/portable-text.js is the build scripts' copy (they cannot import
 * TypeScript): the two must behave alike, and each side tests both shapes.
 */
export function codeBlockSource(block: CodeBlock): CodeBlockSource {
  const stored = block.code;
  const nested = typeof stored === 'object' && stored !== null ? stored : undefined;
  return {
    code: nonEmptyString(nested ? nested.code : stored) ?? '',
    language: nonEmptyString(nested?.language) ?? nonEmptyString(block.language),
    filename: nonEmptyString(block.filename) ?? nonEmptyString(nested?.filename),
  };
}

type HeadingStyle = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
type HeadingTag = 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
const HEADING_STYLES: readonly HeadingStyle[] = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];

const styleLevel = (style: HeadingStyle) => Number(style.slice(1));

/** Without a body to look at: never a second h1, never deeper than h6. */
const clampedLevel = (style: HeadingStyle) => Math.min(Math.max(styleLevel(style), 2), 6);

/**
 * The level each heading style of a post renders at. The article title is the
 * page's h1, so the shallowest style the author used becomes h2 and each deeper
 * style the next level down, with no gaps: a post written in h3s gets h2s, and
 * one that goes from h2 straight to h4 gets h2 and h3. The author's order is
 * kept; only the levels are closed up, so the outline never skips a level.
 */
export function bodyHeadingLevels(body: readonly SanityBlock[] | null | undefined): Map<HeadingStyle, number> {
  const used = new Set<HeadingStyle>();
  for (const block of body ?? []) {
    if (block?._type !== 'block') continue;
    const style = block.style;
    if (typeof style === 'string' && (HEADING_STYLES as readonly string[]).includes(style)) {
      used.add(style as HeadingStyle);
    }
  }
  const levels = new Map<HeadingStyle, number>();
  HEADING_STYLES.filter((style) => used.has(style)).forEach((style, index) => {
    levels.set(style, Math.min(2 + index, 6));
  });
  return levels;
}

/**
 * Heading renderers that print each style at `levelFor(style)`. The look follows
 * the style the author chose, and every id an essay had stays as it was, so
 * normalising the outline changes neither how an essay reads nor its anchor
 * links; a heading closed up to h3 gains an id like any other h3.
 */
function headingRenderers(levelFor: (style: HeadingStyle) => number): Record<HeadingStyle, PortableTextBlockComponent> {
  const tagFor = (style: HeadingStyle) => `h${levelFor(style)}` as HeadingTag;
  const sectionHeading: (style: HeadingStyle) => PortableTextBlockComponent = (style) => {
    const Tag = tagFor(style);
    return ({ children }) => (
      <Tag
        id={slugify(textFromChildren(children))}
        className="mt-14 mb-5 border-t border-ink/20 pt-8 text-balance text-ink"
        style={{ ...BODY_HEADING, fontSize: 'clamp(1.875rem, 1.3rem + 1.9vw, 2.875rem)' }}
      >
        {children}
      </Tag>
    );
  };
  const minorHeading: (style: HeadingStyle) => PortableTextBlockComponent = (style) => {
    const Tag = tagFor(style);
    // Every h2 and h3 carries an id (VAL-AEO-005), including an h4 closed up to h3.
    const linkable = levelFor(style) <= 3;
    return ({ children }) => (
      <Tag
        id={linkable ? slugify(textFromChildren(children)) : undefined}
        className="text-ink mt-8 mb-2"
        style={typography.cardTitleSmall}
      >
        {children}
      </Tag>
    );
  };
  const SubHeading = tagFor('h3');
  return {
    // Display type under a hairline, like a section break in print.
    h1: sectionHeading('h1'),
    h2: sectionHeading('h2'),
    // The card title styles for the levels below.
    h3: ({ children }) => (
      <SubHeading
        id={slugify(textFromChildren(children))}
        className="text-ink mt-10 mb-3"
        style={typography.cardTitleLarge}
      >
        {children}
      </SubHeading>
    ),
    h4: minorHeading('h4'),
    h5: minorHeading('h5'),
    h6: minorHeading('h6'),
  };
}

export const portableTextComponents: PortableTextComponents = {
  types: {
    // Inline images with CLS fix and responsive srcset
    image: ({ value }) => {
      // Validate the asset is actually renderable before handing it to urlFor —
      // a malformed/un-dereferenced image would otherwise throw in the builder.
      if (!isRenderableImageSource(value)) return null;
      // Reserve a box shaped like the ACTUAL image. The hardcoded 4:3 still
      // protected against CLS, but `object-cover` then cropped everything that
      // did not fit it: a 953x1000 portrait screenshot lost ~28% of its height
      // and a 1708x450 banner ~65% of its width, silently and with no author
      // control. `metadata.dimensions` rides along in the same GROQ response, so
      // the ratio is known before the raster loads and the CLS guarantee holds.
      const ratio = imageAspectRatio(value) ?? 4 / 3;
      return (
        <figure className="my-10">
          <div className="relative w-full bg-surface" style={{ aspectRatio: `${ratio}` }}>
            <SanityResponsiveImage
              source={value}
              alt={value.alt || ''}
              aspectRatio={ratio}
              widths={[480, 640, 800]}
              sizes="(max-width: 768px) 100vw, 800px"
              className="w-full h-full object-cover"
            />
          </div>
          {value.caption && <figcaption className={FIGCAPTION}>{value.caption}</figcaption>}
        </figure>
      );
    },

    // Code blocks with syntax highlighting
    // A block whose source cannot be read still draws its (empty) frame: the
    // build fails on one (validate-prerender-seo.mjs), where leaving it out
    // would hide a stored shape this reader does not know.
    codeBlock: ({ value }: { value: CodeBlock }) => <HighlightedCodeBlock {...codeBlockSource(value)} />,

    // Callout boxes (Note, Tip, Warning, Important)
    callout: ({ value }: { value: Callout }) => {
      const style = calloutStyles[value.type] || calloutStyles.note;
      return (
        <div className={`my-8 border border-l-2 bg-surface p-5 ${style.frame}`}>
          <div className="flex items-start gap-4">
            <Icon name={style.icon} className="mt-0.5 text-xl text-accent" />
            <div>
              <div className="label-mono mb-2 text-ink">{style.label}</div>
              <p className="text-muted" style={typography.bodyText}>
                {value.text}
              </p>
            </div>
          </div>
        </div>
      );
    },

    // YouTube embeds
    youtube: ({ value }: { value: YouTube }) => {
      const videoId = getYouTubeId(value.url);
      if (!videoId) return null;
      return (
        <figure className="my-10">
          <div className="relative aspect-video overflow-hidden bg-surface">
            <YouTubeFacade videoId={videoId} title={value.caption || 'YouTube video'} />
          </div>
          {value.caption && <figcaption className={FIGCAPTION}>{value.caption}</figcaption>}
        </figure>
      );
    },

    // Dividers / horizontal rules
    divider: ({ value }: { value: Divider }) => {
      const style = value.style || 'line';

      if (style === 'space') {
        return <div className="my-12" aria-hidden="true" />;
      }

      if (style === 'dots') {
        return (
          <div className="my-12 flex gap-3" aria-hidden="true">
            <span className="size-1.5 bg-accent" />
            <span className="size-1.5 bg-accent" />
            <span className="size-1.5 bg-accent" />
          </div>
        );
      }

      // Default: line
      return <hr className="my-12 h-px border-0 bg-ink/20" />;
    },

    // Pull quotes - prominent callout for key insights
    pullQuote: ({ value }: { value: PullQuote }) => {
      return (
        <figure className="my-12 border-y border-ink/20 py-8 md:py-10 lg:-ml-16">
          <blockquote className="font-serif text-[clamp(1.875rem,1.4rem+2vw,3rem)] italic leading-[1.08] text-accent text-balance">
            "{value.quote}"
          </blockquote>
          {value.attribution && <figcaption className="label-mono mt-6 text-muted">— {value.attribution}</figcaption>}
        </figure>
      );
    },

    // Book references - cards for recommended reading
    bookReference: ({ value }: { value: BookReference }) => {
      const content = (
        <div className="group/book my-10 flex gap-5 border border-ink/20 bg-surface p-5 transition-colors hover:border-ink">
          {isRenderableImageSource(value.cover) && (
            <div className="shrink-0">
              <SanityResponsiveImage
                source={value.cover}
                alt={`Cover of ${value.title}`}
                aspectRatio={2 / 3}
                widths={[80, 120, 160]}
                sizes="(max-width: 768px) 80px, 96px"
                className="w-20 md:w-24"
              />
            </div>
          )}
          <div className="flex flex-col justify-center">
            <div className="label-mono mb-2 text-accent">Recommended Reading</div>
            <h4 className="mb-1 text-ink" style={typography.cardTitleLarge}>
              {value.title}
            </h4>
            <p className="label-mono mb-3 text-muted">by {value.author}</p>
            {value.description && (
              <p className="text-muted" style={typography.smallText}>
                {value.description}
              </p>
            )}
          </div>
        </div>
      );

      // Same scheme allowlist as the link mark — this href is author-supplied too.
      if (value.link && isAllowedHref(value.link)) {
        return (
          <a href={value.link} target="_blank" rel="noopener noreferrer" className="block no-underline">
            {content}
          </a>
        );
      }

      return content;
    },
  },

  block: {
    // Headings: each h1-h3 gets a stable slug-form id for fragment linking
    // (VAL-AEO-005), derived from the heading text, so it is stable across builds
    // unless the text changes. Sizing comes from typography.ts, so the article
    // body speaks in the same voices as the rest of the site. BlogPost renders
    // through portableTextComponentsFor(body), which also closes up the levels.
    ...headingRenderers(clampedLevel),
    // Normal paragraph. Article prose uses the shared long-form token
    // (`readingText`: 17px on phones, 19px on desktop, line-height 1.7), the same
    // one the biography paragraphs use, so prose reads the same on every page.
    normal: ({ children }) => (
      <p className="text-ink/85 mb-6" style={typography.readingText}>
        {children}
      </p>
    ),
    // Blockquote: the serif italic voice beside an accent rule.
    blockquote: ({ children }) => (
      <blockquote className="my-8 border-l-2 border-accent pl-6 font-serif text-[1.625rem] italic leading-[1.25] text-ink md:text-[1.875rem]">
        {children}
      </blockquote>
    ),
  },

  marks: {
    // Text formatting
    strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
    em: ({ children }) => <em className="italic">{children}</em>,
    underline: ({ children }) => <span className="underline">{children}</span>,
    'strike-through': ({ children }) => <span className="line-through">{children}</span>,
    code: ({ children }) => (
      <code className="border border-ink/15 bg-surface px-1.5 py-0.5 font-mono text-[0.85em] text-accent">
        {children}
      </code>
    ),
    // Links
    link: ({ children, value, text }) => {
      const href = value?.href || '';
      // A scheme outside the allowlist never becomes a live anchor — render the
      // text and drop the href rather than emitting `javascript:`/`data:` into
      // the DOM.
      if (!isAllowedHref(href)) return <>{children}</>;

      const internalPath = resolveInternalPath(href);
      const isExternal = internalPath === null;
      // Authors can force a new tab on internal links (rare); external links
      // always open in a new tab. When `openInNewTab` is set we keep a plain
      // anchor so the browser actually opens a new tab instead of an in-app
      // SPA transition.
      const opensInNewTab = Boolean(value?.openInNewTab) || isExternal;

      if (!opensInNewTab && internalPath) {
        return (
          <ViewTransitionLink
            to={internalPath}
            className="text-accent hover:text-ink underline underline-offset-4 decoration-1 transition-colors"
          >
            {children}
          </ViewTransitionLink>
        );
      }

      return (
        <a
          href={href}
          // Print follows a link with its address (src/print.css), unless its text is that address.
          data-print={namesItsAddress(text, href) ? 'plain' : undefined}
          target={opensInNewTab ? '_blank' : undefined}
          rel={opensInNewTab ? 'noopener noreferrer' : undefined}
          className="text-accent hover:text-ink underline underline-offset-4 decoration-1 transition-colors"
        >
          {children}
        </a>
      );
    },
  },

  list: {
    bullet: ({ children }) => (
      <ul className="mb-6 list-disc space-y-2 pl-6 text-ink/85 marker:text-accent" style={typography.readingText}>
        {children}
      </ul>
    ),
    number: ({ children }) => (
      <ol
        className="mb-6 list-decimal space-y-2 pl-6 text-ink/85 marker:font-mono marker:text-[0.8em] marker:text-accent"
        style={typography.readingText}
      >
        {children}
      </ol>
    ),
  },

  listItem: {
    bullet: ({ children }) => <li className="pl-1">{children}</li>,
    number: ({ children }) => <li className="pl-2">{children}</li>,
  },
};

const componentsBySignature = new Map<string, PortableTextComponents>();

/**
 * The components for one post's body, with its headings at the levels
 * `bodyHeadingLevels` gives. Posts whose headings map the same way share one
 * object, so the renderers keep their identity across renders and React never
 * remounts the article.
 */
export function portableTextComponentsFor(body: readonly SanityBlock[] | null | undefined): PortableTextComponents {
  const levels = bodyHeadingLevels(body);
  const levelFor = (style: HeadingStyle) => levels.get(style) ?? clampedLevel(style);
  const signature = HEADING_STYLES.map(levelFor).join('');
  if (signature === HEADING_STYLES.map(clampedLevel).join('')) return portableTextComponents;
  let components = componentsBySignature.get(signature);
  if (!components) {
    components = {
      ...portableTextComponents,
      block: { ...(portableTextComponents.block as object), ...headingRenderers(levelFor) },
    };
    componentsBySignature.set(signature, components);
  }
  return components;
}
