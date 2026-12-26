import ViewTransitionLink from './ViewTransitionLink';
import SanityResponsiveImage from './SanityResponsiveImage';
import Icon from './icons/Icon';
import { typography } from '../utils/typography';
import { formatPublishedDate } from '../utils/dateFormatter';
import { slugify } from '../utils/slugify';
// Imported from the module rather than the `../sanity` barrel: the barrel pulls
// in the configured client and PortableTextComponents, neither of which a card
// needs to render.
import { isRenderableImageSource } from '../sanity/guards';
import type { SanityPostPreview } from '../sanity/types';

interface BlogPostCardProps {
  post: SanityPostPreview;
  /**
   * `listing` is an entry in the /blog index (meta, excerpt, tags, featured
   * marker); `related` is the shorter row under an article.
   */
  variant?: 'listing' | 'related';
  /** Position in the list, zero-based. Shown as the row's two-digit number. */
  index?: number;
  /**
   * Listing variant only. The opening entry of the index: a large cover with the
   * title set beside it, instead of a hairline row.
   */
  lead?: boolean;
  /**
   * Listing variant only. Below the `md` breakpoint, drop the excerpt, tags and
   * "Read Article" link so the row is number, caption and title. From `md` up
   * the row is unchanged. One DOM serves both layouts, so headings and ids are
   * not duplicated.
   */
  compactOnMobile?: boolean;
  /** Hover-intent hook the listing uses to warm the article. Related rows pass neither. */
  onHover?: (slug: string) => void;
  onHoverEnd?: () => void;
}

/**
 * Post titles are sentences, so they take the display voice (condensed, heavy,
 * tight) without its uppercase: a line of capitals that long stops being read.
 */
const TITLE_VOICE = { textTransform: 'none', lineHeight: 0.98 } as const;

/** Column tracks shared by a row's link and the tag strip under it, so the tags sit under the title. */
const ROW_GRID =
  'grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 px-5 sm:px-8 md:grid-cols-[3.5rem_9.5rem_minmax(0,1fr)_10rem] md:gap-x-8 lg:px-12 xl:grid-cols-[3.5rem_11rem_minmax(0,1fr)_13rem]';

/**
 * Bottom-up accent flood behind a row, the same hover the homepage index uses.
 * It sits under the row's content (-z-10 in the row's isolated stacking
 * context), so the content needs no positioning of its own to paint above it:
 * a positioned box between the title's link and the row would become the box
 * the stretched link covers.
 */
const FLOOD =
  'pointer-events-none absolute inset-0 -z-10 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-within:scale-y-100';

/** Text on a row flips to the on-accent colour while the flood is up. */
const ON_FLOOD = 'transition-colors duration-300 group-hover:text-on-accent group-focus-within:text-on-accent';

/**
 * The width each cover is drawn at. The lead cover is 7 of the 12 columns from
 * `lg` (3rem gutters and gap, in a page that stops growing at 90rem) and the
 * full column below; a row cover is ROW_GRID's last track, and hidden below `md`.
 */
const LEAD_COVER_SIZES =
  '(min-width: 90rem) 764px, (min-width: 64rem) calc(58.333vw - 76px), (min-width: 40rem) calc(100vw - 64px), calc(100vw - 40px)';
const ROW_COVER_SIZES = '(min-width: 80rem) 208px, (min-width: 48rem) 160px, 1px';

const TAG_LINK =
  'label-mono inline-flex min-h-[44px] items-center border border-ink/25 px-3 text-muted transition-colors hover:border-ink hover:bg-ink hover:text-canvas touch-manipulation';

const number = (index: number) => String(index + 1).padStart(2, '0');

/**
 * The cover both variants share: a black-and-white frame that returns to colour
 * on hover, and a placeholder for a post with no usable image.
 *
 * `isRenderableImageSource` rather than `post.image?.asset`, because the post
 * guards validate six scalar fields and never inspect `image`. A truthy-but-
 * unparseable asset makes @sanity/image-url throw, and a throw during render
 * takes the whole route to the top-level ErrorBoundary instead of falling
 * through to the placeholder — which is the point of having a placeholder.
 */
function CardCover({
  post,
  widths,
  sizes,
  quality,
  iconClassName,
  priority,
}: {
  post: SanityPostPreview;
  widths: number[];
  sizes: string;
  quality?: number;
  iconClassName: string;
  priority?: boolean;
}) {
  if (!isRenderableImageSource(post.image)) {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {/* plus-grid masks its own box to the marks, so it is a layer of its own:
            on the same element it would mask the icon away. */}
        <span aria-hidden="true" className="plus-grid absolute inset-0" />
        <Icon name="article" className={`relative ${iconClassName}`} />
      </div>
    );
  }

  return (
    <SanityResponsiveImage
      source={post.image}
      alt={post.image?.alt || post.title}
      aspectRatio={16 / 9}
      widths={widths}
      sizes={sizes}
      quality={quality}
      priority={priority}
      className="h-full w-full object-cover grayscale contrast-[1.08] transition-[filter,transform] duration-700 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-105 group-hover:grayscale-0"
    />
  );
}

/**
 * Category, date and reading time as separate mono captions. Every card shows
 * all three at every width: the compact rows used to drop the reading time on
 * phones, so most of the index read as if those posts had none.
 */
function PostMeta({ post }: { post: SanityPostPreview }) {
  // The spaces between the items are not drawn (a flex row drops them), but
  // text and Markdown extraction keep them: "Category March 27, 2026 10 min
  // read", never "...202610 min read".
  return (
    <>
      <span>{post.category}</span> <time dateTime={post.publishedAt}>{formatPublishedDate(post.publishedAt)}</time>
      {post.readingTime && (
        <>
          {' '}
          <span>{post.readingTime} min read</span>
        </>
      )}
    </>
  );
}

/**
 * One entry for a blog post preview.
 *
 * The index and the related-posts list share the cover (image guard, grade and
 * placeholder) and the title voice, so a fix to one cannot leave the other
 * exposed. Each variant keeps its own layout around those parts.
 *
 * In every variant the entry's link is the title, inside its heading, and
 * stretched over the entry (stretched-link): the link is named by the title,
 * the heading is never inside a link, and the cover, meta and excerpt are part
 * of the same target. The tags under an entry sit outside the stretched box,
 * so each stays its own link.
 *
 * On paper an index entry is its caption, title and whole excerpt
 * (`data-post-row`, src/print.css); a row's cover and every entry's tags leave
 * themselves out.
 */
const BlogPostCard = ({
  post,
  variant = 'listing',
  index = 0,
  lead = false,
  compactOnMobile = false,
  onHover,
  onHoverEnd,
}: BlogPostCardProps) => {
  const href = `/blog/${post.slug.current}`;

  if (variant === 'related') {
    return (
      <article className="group relative isolate grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-ink/20 px-5 py-5 sm:px-8 md:grid-cols-[3.5rem_minmax(0,1fr)_9rem_auto] md:gap-x-8 md:py-6 lg:px-12">
        <span aria-hidden="true" className={FLOOD} />
        <span aria-hidden="true" className={`label-mono self-start pt-1 text-accent ${ON_FLOOD}`}>
          {number(index)}
        </span>
        <div className="min-w-0">
          <p className={`label-mono mb-2 text-muted ${ON_FLOOD}`}>{post.category}</p>
          <h3
            id={slugify(post.title)}
            className={`type-display text-balance text-[clamp(1.5rem,1rem+1.9vw,2.75rem)] text-ink ${ON_FLOOD}`}
            style={TITLE_VOICE}
          >
            <ViewTransitionLink to={href} className="stretched-link touch-manipulation">
              {post.title}
            </ViewTransitionLink>
          </h3>
        </div>
        <div className="relative hidden aspect-video overflow-hidden bg-surface md:block">
          <CardCover
            post={post}
            widths={[160, 320, 480]}
            sizes="144px"
            quality={75}
            iconClassName="text-2xl text-muted"
          />
        </div>
        <Icon
          name="north_east"
          className={`text-2xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 ${ON_FLOOD}`}
        />
      </article>
    );
  }

  // Mobile-only overrides for the compact row. Each is a no-op from `md` up.
  const compact = compactOnMobile;
  const hover = {
    onMouseEnter: onHover ? () => onHover(post.slug.current) : undefined,
    onMouseLeave: onHoverEnd,
  };

  // On a row the tags sit on the flood, so they flip with the rest of the text.
  const tagClass = lead
    ? TAG_LINK
    : `${TAG_LINK} group-hover:border-on-accent/50 group-hover:text-on-accent group-focus-within:border-on-accent/50 group-focus-within:text-on-accent`;
  const tags =
    post.tags && post.tags.length > 0 ? (
      <div className={`flex flex-wrap gap-2${compact ? ' max-md:hidden' : ''}`}>
        {post.tags.slice(0, 3).map((tag) => (
          <ViewTransitionLink key={tag._id} to={`/blog?tag=${tag.slug.current}`} className={tagClass}>
            {tag.title}
          </ViewTransitionLink>
        ))}
      </div>
    ) : null;

  if (lead) {
    return (
      <article className="group relative border-b border-ink/20" {...hover}>
        {/* The box the title's stretched link covers: cover, meta, title and excerpt. */}
        <div
          data-post-row="lead"
          className="relative grid gap-8 px-5 pb-6 pt-10 sm:px-8 lg:grid-cols-12 lg:items-end lg:gap-12 lg:px-12 lg:pt-14"
        >
          <div className="relative lg:col-span-7">
            {/* Red corner block behind the cover, as on the homepage portrait. */}
            <div
              aria-hidden="true"
              className="absolute -left-2 -top-2 size-16 bg-accent md:-left-3 md:-top-3 md:size-24"
            />
            <div className="relative aspect-video overflow-hidden bg-surface">
              <CardCover
                post={post}
                widths={[480, 640, 720, 960, 1280]}
                sizes={LEAD_COVER_SIZES}
                iconClassName="text-5xl text-muted"
                priority
              />
              {post.isFeatured && (
                <div className="label-mono absolute left-0 top-0 bg-accent px-3 py-2 text-on-accent">Featured</div>
              )}
            </div>
          </div>
          <div className="flex min-w-0 flex-col gap-5 lg:col-span-5">
            <p className="label-mono flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
              <span aria-hidden="true" className="text-accent">
                {number(index)}
              </span>{' '}
              <PostMeta post={post} />
            </p>
            <h3
              id={slugify(post.title)}
              className="type-display text-balance text-[clamp(2.125rem,1.2rem+3.4vw,4.5rem)] text-ink transition-colors duration-300 group-hover:text-accent"
              style={{ ...TITLE_VOICE, lineHeight: 0.94 }}
            >
              <ViewTransitionLink to={href} className="stretched-link touch-manipulation">
                {post.title}
              </ViewTransitionLink>
            </h3>
            <p className="max-w-[34em] text-muted line-clamp-4" style={typography.leadText}>
              {post.excerpt}
            </p>
          </div>
        </div>
        <div data-print="hide" className="grid gap-x-12 px-5 pb-10 sm:px-8 lg:grid-cols-12 lg:px-12 lg:pb-14">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 lg:col-span-5 lg:col-start-8">
            {tags}
            {/* Same href as the entry link above, so to assistive tech it is a
                duplicate stop named "Read Article" with no context. Hidden from the
                accessibility tree and the tab order; it stays as the visual
                affordance for pointer users. */}
            <ViewTransitionLink
              to={href}
              aria-hidden="true"
              tabIndex={-1}
              className="label-mono inline-flex min-h-[44px] items-center gap-2 border-b border-ink text-ink transition-colors hover:border-accent hover:text-accent"
            >
              Read Article{' '}
              <Icon name="arrow_forward" className="text-base transition-transform group-hover:translate-x-1" />
            </ViewTransitionLink>
          </div>
        </div>
      </article>
    );
  }

  return (
    <article
      className="group relative isolate border-b border-ink/20"
      data-compact={compact ? '' : undefined}
      {...hover}
    >
      <span aria-hidden="true" className={FLOOD} />
      {/* The box the title's stretched link covers: number, meta, title, excerpt and cover. */}
      <div data-post-row="" className={`relative ${ROW_GRID} pb-3 pt-6 md:pt-8`}>
        <span aria-hidden="true" className={`label-mono pt-0.5 text-accent ${ON_FLOOD}`}>
          {number(index)}
        </span>
        <p
          className={`label-mono flex flex-wrap gap-x-3 gap-y-0.5 text-muted max-md:mb-2 md:flex-col md:gap-y-1.5 md:pt-0.5 ${ON_FLOOD}`}
        >
          <PostMeta post={post} />
        </p>
        <div className="min-w-0 max-md:col-start-2">
          <h3
            id={slugify(post.title)}
            className={`type-display text-balance text-[clamp(1.625rem,1rem+2.3vw,3.25rem)] text-ink ${ON_FLOOD}`}
            style={TITLE_VOICE}
          >
            <ViewTransitionLink to={href} className="stretched-link block touch-manipulation">
              {/* The nudge moves the text, never the link: a transform on the
                  link or the heading would shrink the stretched link to it. */}
              <span className="block md:transition-transform md:duration-500 md:ease-[cubic-bezier(0.19,1,0.22,1)] md:group-hover:translate-x-2">
                {post.title}
              </span>
            </ViewTransitionLink>
          </h3>
          <p
            className={`mt-3 max-w-[40em] text-muted line-clamp-2 ${ON_FLOOD}${compact ? ' max-md:hidden' : ''}`}
            style={typography.bodyText}
          >
            {post.excerpt}
          </p>
        </div>
        <div data-print="hide" className="relative hidden aspect-video self-start overflow-hidden bg-surface md:block">
          <CardCover post={post} widths={[208, 320, 480]} sizes={ROW_COVER_SIZES} iconClassName="text-3xl text-muted" />
        </div>
      </div>
      <div data-print="hide" className={`relative ${ROW_GRID} items-center pb-6 md:pb-8`}>
        <div className="col-start-2 flex flex-wrap items-center gap-x-6 gap-y-2 md:col-span-2 md:col-start-3 md:justify-between">
          {tags ?? <span aria-hidden="true" className="max-md:hidden" />}
          {/* Duplicate of the entry link, kept as the pointer affordance only (see the lead entry). */}
          <ViewTransitionLink
            to={href}
            aria-hidden="true"
            tabIndex={-1}
            className={`label-mono inline-flex min-h-[44px] items-center gap-2 text-ink ${ON_FLOOD}${
              compact ? ' max-md:hidden' : ''
            }`}
          >
            Read Article{' '}
            <Icon name="arrow_forward" className="text-base transition-transform group-hover:translate-x-1" />
          </ViewTransitionLink>
        </div>
      </div>
    </article>
  );
};

export default BlogPostCard;
