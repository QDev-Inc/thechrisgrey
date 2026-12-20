import { useState, useEffect, useCallback, useRef, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { PortableText } from '@portabletext/react';
import { SEO } from '../components/SEO';
import NewsletterForm from '../components/NewsletterForm';
import { typography } from '../utils/typography';
import { formatPublishedDate } from '../utils/dateFormatter';
import { SOCIAL_LINKS } from '../constants/links';
import SocialIcon from '../components/SocialIcon';
import ResponsiveImage from '../components/ResponsiveImage';
// The author portrait: its own photograph, not one another page leads with (src/data/imagery.ts).
import { IMAGERY } from '../data/imagery';
import {
  client,
  urlFor,
  portableTextComponents,
  POST_BY_SLUG_QUERY,
  getPostCache,
  setPostCache,
  classifySanityError,
  isSanityPost,
  type SanityPost,
  type SanityPostPreview,
  type SanitySeriesPost,
  type SanityError,
} from '../sanity';
// Pure helpers imported from their own modules rather than the `../sanity`
// barrel, which the integration test replaces with a hand-enumerated factory:
// adding a helper here would otherwise fail that whole suite at first access.
import { filterValidPostPreviews, isRenderableImageSource, isSanityPostLink } from '../sanity/guards';
import { sanityError, isRetryableSanityError } from '../sanity/errors';
import { isAllowedHref } from '../sanity/href';
import { discardEmbeddedPost, exposePostForPrerender, readEmbeddedPost } from '../sanity/embeddedPost';
import ReadingProgressBar from '../components/ReadingProgressBar';
import BlogPostArticleSkeleton from '../components/BlogPostArticleSkeleton';
import Breadcrumbs from '../components/Breadcrumbs';
import SanityResponsiveImage from '../components/SanityResponsiveImage';
import BlogPostCard from '../components/BlogPostCard';
import { getYouTubeId } from '../utils/youtube';
import { buildVideoObjectSchema, buildArticleSchema } from '../utils/schemas';
import { createLogger } from '../utils/logger';
import { captureError, isRumInitialized } from '../utils/rum';
import { isPrerender } from '../utils/prerender';
import DirectAnswerSummary from '../components/aeo/DirectAnswerSummary';
import { slugify } from '../utils/slugify';
import Icon from '../components/icons/Icon';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { BUTTON_OUTLINE, BUTTON_SOLID } from '../components/page/PagePrimitives';

const log = createLogger('BlogPost');

/**
 * Report a failure that leaves the reader on a dead-end page.
 *
 * A breadcrumb is not enough here: the logger redacts `extra` before deciding
 * whether to capture, which rebuilds an Error as `{}` (message and stack are
 * non-enumerable), and its Sentry destination is consent-gated on top of that.
 * So the raw Error is also handed to the cookieless RUM channel — the same
 * route ErrorBoundary takes — which covers every visitor. `errorMessage` keeps
 * the text readable in logs regardless of what redaction does to `error`.
 */
const reportFailure = (event: string, error: Error, context: Record<string, unknown>) => {
  log.error(event, { ...context, errorMessage: error.message, error });
  if (isRumInitialized) {
    captureError(error, { scope: 'BlogPost', event, ...context });
  }
};

/**
 * Extract word count from Portable Text blocks
 */
const getWordCount = (body: SanityPost['body']): number => {
  if (!body) return 0;

  const extractText = (blocks: typeof body): string => {
    return blocks
      .filter((block) => block._type === 'block')
      .map((block) => {
        if ('children' in block && Array.isArray(block.children)) {
          return block.children
            .filter((child: { _type: string }) => child._type === 'span')
            .map((span: { text?: string }) => span.text || '')
            .join('');
        }
        return '';
      })
      .join(' ');
  };

  const text = extractText(body);
  return text.split(/\s+/).filter((word) => word.length > 0).length;
};

/**
 * Extract YouTube video data from Portable Text body blocks
 */
const extractYouTubeVideos = (body: SanityPost['body']): { videoId: string; title: string }[] => {
  if (!body) return [];
  return body
    .filter((block) => block._type === 'youtube')
    .map((block) => {
      const url = (block as { url?: string }).url || '';
      const caption = (block as { caption?: string }).caption;
      const videoId = getYouTubeId(url);
      return videoId ? { videoId, title: caption || 'Video' } : null;
    })
    .filter((v): v is { videoId: string; title: string } => v !== null);
};

/** One side of a previous/next pair: where it goes, what it is, and the post's title. */
interface PostStep {
  href: string;
  label: string;
  title: string;
}

/**
 * A previous/next pair of post links: the parts of a series, or the older and
 * newer essays around a post outside one. One cell style for both, so a reader
 * meets the same control wherever an article ends.
 */
function PostSteps({
  previous,
  next,
  className = '',
}: {
  previous: PostStep | null;
  next: PostStep | null;
  className?: string;
}) {
  if (!previous && !next) return null;

  const cell =
    'group flex min-h-[4.5rem] min-w-0 items-center gap-4 py-4 text-ink transition-colors hover:text-accent touch-manipulation';

  return (
    <div className={`grid sm:grid-cols-2 ${className}`}>
      {previous ? (
        <ViewTransitionLink to={previous.href} className={`${cell} sm:pr-6`}>
          <Icon name="arrow_back" className="shrink-0 text-xl transition-transform group-hover:-translate-x-1" />
          <div className="min-w-0">
            <div className="label-mono mb-1 text-muted">{previous.label}</div>
            <div className="truncate" style={typography.cardTitleSmall}>
              {previous.title}
            </div>
          </div>
        </ViewTransitionLink>
      ) : (
        <div />
      )}
      {next ? (
        <ViewTransitionLink
          to={next.href}
          className={`${cell} justify-end text-right max-sm:border-t max-sm:border-ink/20 sm:border-l sm:border-ink/20 sm:pl-6`}
        >
          <div className="min-w-0">
            <div className="label-mono mb-1 text-muted">{next.label}</div>
            <div className="truncate" style={typography.cardTitleSmall}>
              {next.title}
            </div>
          </div>
          <Icon name="arrow_forward" className="shrink-0 text-xl transition-transform group-hover:translate-x-1" />
        </ViewTransitionLink>
      ) : (
        <div />
      )}
    </div>
  );
}

const seriesStep = (post: SanitySeriesPost | undefined, fallback: string): PostStep | null =>
  post
    ? {
        href: `/blog/${post.slug.current}`,
        label: post.seriesOrder != null ? `Part ${post.seriesOrder}` : fallback,
        title: post.title,
      }
    : null;

function SeriesNavigation({ seriesPosts, currentId }: { seriesPosts: SanitySeriesPost[]; currentId: string }) {
  if (seriesPosts.length <= 1) return null;

  const currentIndex = seriesPosts.findIndex((p) => p._id === currentId);
  const previous = currentIndex > 0 ? seriesPosts[currentIndex - 1] : undefined;
  const next = currentIndex < seriesPosts.length - 1 ? seriesPosts[currentIndex + 1] : undefined;

  return (
    <PostSteps
      previous={seriesStep(previous, 'Previous')}
      next={seriesStep(next, 'Next')}
      className="mt-10 border-t border-ink/20"
    />
  );
}

/**
 * The essays published just before and after this one, for a post outside a
 * series. The query returns neither for a post in a series, and the page does
 * not ask, so the two navigations never stack. Each link is checked before it
 * renders, like every other card from the CMS.
 */
function ChronologicalNavigation({ post }: { post: SanityPost }) {
  if (post.series) return null;
  const step = (link: unknown, label: string): PostStep | null =>
    isSanityPostLink(link) ? { href: `/blog/${link.slug.current}`, label, title: link.title } : null;
  const older = step(post.olderPost, 'Older essay');
  const newer = step(post.newerPost, 'Newer essay');
  if (!older && !newer) return null;

  return (
    <nav aria-label="Older and newer essays" className="border-b border-ink/20 py-6 md:py-8">
      <div className={PAGE_CONTAINER}>
        <PostSteps previous={older} next={newer} />
      </div>
    </nav>
  );
}

/**
 * What to read next: the posts picked by hand in Studio, else the query's
 * automatic choice (same category, then newest). Both are checked with the
 * listing's card guard, so a deleted reference or a drifted document costs a
 * card, not the page.
 */
function readNextPosts(post: SanityPost): SanityPostPreview[] {
  const curated = filterValidPostPreviews(post.relatedPosts ?? []);
  return curated.length > 0 ? curated : filterValidPostPreviews(post.autoRelated ?? []);
}

/**
 * Article titles are sentences, so they take the display voice without its
 * uppercase: capitals at this size and length stop being read.
 */
const ARTICLE_TITLE = { textTransform: 'none', lineHeight: 0.92 } as const;

const SHARE_BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 border border-ink/25 text-muted transition-colors hover:border-ink hover:text-ink touch-manipulation';

/** Dead-end states (fetch failure, missing post) share one left-aligned layout. */
function ArticleNotice({
  icon,
  title,
  message,
  children,
}: {
  icon: string;
  title: string;
  message: string;
  children: ReactNode;
}) {
  return (
    <div className={`${PAGE_CONTAINER} grid gap-8 pt-32 pb-24 md:pt-40 md:pb-32 lg:grid-cols-12 lg:items-end`}>
      <div className="lg:col-span-8">
        <Icon name={icon} className="mb-6 block text-4xl text-accent" />
        <h1 className="type-display text-balance text-[clamp(3rem,1.4rem+7vw,8rem)] text-ink">{title}</h1>
      </div>
      <div className="flex flex-col items-start gap-6 lg:col-span-4">
        <p className="text-muted" style={typography.bodyText}>
          {message}
        </p>
        <div className="flex flex-wrap gap-2.5">{children}</div>
      </div>
    </div>
  );
}

/**
 * The post the first render can show without waiting for Sanity: the post
 * cache (a hover prefetch, a back navigation), else the copy the prerendered
 * page carries (src/sanity/embeddedPost.ts). `fromBuild` marks that copy, which
 * may be older than the CMS and so is revalidated.
 *
 * This reads the DOM during the first render, which the hydration rule
 * (CLAUDE.md) forbids for a hydrated component. It holds here because a blog
 * post never hydrates: during the prerender crawl this returns nothing, so the
 * crawl's server render is the loading skeleton, which lacks the article's
 * heading, and the crawl keeps the client snapshot, which boots with
 * createRoot. Letting posts hydrate means feeding the server render the same
 * post (the dates already print the same on every machine:
 * formatPublishedDate).
 */
function initialPost(slug: string | undefined): { post: SanityPost | null; fromBuild: boolean } {
  if (!slug || isPrerender()) return { post: null, fromBuild: false };
  const cached = getPostCache(slug);
  if (cached) return { post: cached, fromBuild: false };
  const embedded = readEmbeddedPost(slug);
  return { post: embedded, fromBuild: embedded !== null };
}

/** Same content, so a revalidation that changed nothing does not re-render the article. */
const samePost = (a: SanityPost | null, b: SanityPost) => a !== null && JSON.stringify(a) === JSON.stringify(b);

const BlogPost = () => {
  const { slug } = useParams<{ slug: string }>();
  // App keys the route by pathname, so a new slug mounts a new BlogPost and
  // this runs once per post.
  const [initial] = useState(() => initialPost(slug));
  const [post, setPost] = useState<SanityPost | null>(initial.post);
  const [isLoading, setIsLoading] = useState(initial.post === null);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState<SanityError | null>(null);
  const [copied, setCopied] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  // While true, the article on screen is the build-time copy, and fetchPost
  // revalidates it quietly instead of showing the skeleton.
  const showingBuildCopyRef = useRef(initial.fromBuild);

  const fetchPost = useCallback(async () => {
    if (!slug) {
      setNotFound(true);
      setIsLoading(false);
      return;
    }

    // Check in-memory cache first (instant back-navigation). No re-validation
    // here on purpose: setPostCache runs isSanityPost on WRITE and stores
    // nothing that fails, so a hit is already the same shape the network path
    // enforces. That is the only place the check can live — the listing's hover
    // prefetch is a second writer, and hover-then-click is the common path.
    const cached = getPostCache(slug);
    if (cached) {
      setPost(cached);
      setIsLoading(false);
      return;
    }

    // Abort any previous in-flight fetch
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    // Revalidating the build-time copy: it stays on screen, with no skeleton,
    // and only a definite answer from Sanity (the live post, or no such post)
    // replaces it.
    const revalidating = showingBuildCopyRef.current;
    if (!revalidating) {
      setIsLoading(true);
      setFetchError(null);
      setNotFound(false);
    }

    try {
      const data = await client.fetch<SanityPost>(POST_BY_SLUG_QUERY, { slug }, { signal: controller.signal });
      if (!data) {
        showingBuildCopyRef.current = false;
        discardEmbeddedPost(slug);
        setNotFound(true);
      } else if (!isSanityPost(data)) {
        // Shape drift — don't cache or render a malformed post. The HTTP call
        // succeeded, so RUM's http telemetry sees nothing: this branch is the
        // only signal that a CMS change has broken every reader of this post.
        // The Error is both logged (so the logger has a real capture target,
        // not a string) and recorded, because breadcrumbs alone only surface
        // when some *other* error is captured.
        const shapeError = new Error(`Sanity post failed shape validation: ${slug}`);
        reportFailure('shape_validation_failed', shapeError, { slug, kind: 'malformed', revalidating });
        // A build-time copy that passed the same guard beats an error page.
        if (!revalidating) setFetchError(sanityError('malformed', 'Blog post'));
      } else {
        showingBuildCopyRef.current = false;
        discardEmbeddedPost(slug);
        setPost((shown) => (samePost(shown, data) ? shown : data));
        setPostCache(slug, data);
        exposePostForPrerender(slug, data);
      }
    } catch (error) {
      // Ignore abort errors (expected on unmount or slug change)
      if (error instanceof Error && error.name === 'AbortError') return;
      const classified = classifySanityError(error, 'Blog post');
      reportFailure('fetch_failed', error instanceof Error ? error : new Error(String(error)), {
        slug,
        kind: classified.kind,
        message: classified.message,
        revalidating,
      });
      // Offline or Sanity down: the build-time copy stays readable.
      if (!revalidating) setFetchError(classified);
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    // Slug-driven fetch with cache-then-network and AbortController cleanup.
    // fetchPost owns its setState transitions; migrating to a data-fetching
    // library to satisfy the strict rule is out of scope. See useSiteHealth /
    // Blog for the same suppression rationale.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchPost();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchPost]);

  // Share functionality
  const shareUrl = `https://thechrisgrey.com/blog/${slug}`;

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      log.error('clipboard_failed', { error: err instanceof Error ? err.message : String(err) });
    }
  };

  const shareToTwitter = () => {
    const text = post?.title || 'Check out this article';
    window.open(
      `https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  const shareToLinkedIn = () => {
    window.open(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}`,
      '_blank',
      'noopener,noreferrer',
    );
  };

  // Loading state
  if (isLoading) {
    return <BlogPostArticleSkeleton />;
  }

  // Fetch error state
  if (fetchError) {
    return (
      <div className="min-h-screen bg-canvas">
        {/* Withheld under the prerender crawl: <SEO> is what sets
            window.__PRERENDER_READY__, the crawl's only readiness gate, so
            rendering it here would bake this noindex error page into
            dist/blog/<slug>.html for a post the sitemap still advertises. With
            no ready signal the crawl times out, counts the route failed, writes
            nothing, and the SPA shell (which refetches on hydration) ships
            instead. Real visitors are unaffected. */}
        {!isPrerender() && (
          <SEO
            title="Error Loading Article"
            description="An error occurred while loading this article."
            noindex={true}
          />
        )}
        <ArticleNotice icon="cloud_off" title="Unable to Load Article" message={fetchError.message}>
          {/* Only the transport-level failures get a retry. A 'malformed'
              article is deterministic — the same query returns the same
              drifted document until the CMS is fixed — so the button
              promised a remedy the reader could not reach, and Back to Blog
              is the action that still works. */}
          {isRetryableSanityError(fetchError.kind) && (
            <button type="button" onClick={fetchPost} className={BUTTON_SOLID}>
              <Icon name="refresh" className="text-base" />
              Try Again
            </button>
          )}
          <ViewTransitionLink to="/blog" className={BUTTON_OUTLINE}>
            <Icon name="arrow_back" className="text-base" />
            Back to Blog
          </ViewTransitionLink>
        </ArticleNotice>
      </div>
    );
  }

  // 404 state
  if (notFound || !post) {
    return (
      <div className="min-h-screen bg-canvas">
        {/* Withheld under the prerender crawl for the same reason as the fetch
            error branch above — a build-time Sanity blip must not snapshot a
            noindex "Article Not Found" page over a real post. */}
        {!isPrerender() && (
          <SEO
            title="Article Not Found"
            description="The article you're looking for doesn't exist or has been moved."
            url={`https://thechrisgrey.com/blog/${slug}`}
            noindex={true}
          />
        )}
        <ArticleNotice
          icon="article"
          title="Article Not Found"
          message="The article you're looking for doesn't exist or has been moved."
        >
          <ViewTransitionLink to="/blog" className={BUTTON_SOLID}>
            <Icon name="arrow_back" className="text-base" />
            Back to Blog
          </ViewTransitionLink>
        </ArticleNotice>
      </div>
    );
  }

  const breadcrumbs = [
    { name: 'Home', url: 'https://thechrisgrey.com' },
    { name: 'Blog', url: 'https://thechrisgrey.com/blog' },
    { name: post.title, url: shareUrl },
  ];

  // Single canonical image URL for both the og:image meta tag and the Article
  // JSON-LD image field (VAL-SD-010). Uses the 1200x630 crop when a Sanity
  // image is available; otherwise the shared /og.png fallback.
  // Shape, not truthiness. `post.image?.asset` passes an asset that never
  // dereferenced, and urlFor is called here OUTSIDE any component boundary — so
  // it throws straight through the article's render, past the /og.png fallback
  // this expression exists to provide. One derived value serves the hero, the
  // og:image and the Article JSON-LD so the three cannot disagree.
  const coverImage = isRenderableImageSource(post.image) ? post.image : null;
  const readNext = readNextPosts(post);
  const articleImageUrl = coverImage
    ? urlFor(coverImage).width(1200).height(630).auto('format').quality(85).url()
    : 'https://thechrisgrey.com/og.png';

  return (
    <div className="min-h-screen bg-canvas">
      <ReadingProgressBar />
      <SEO
        title={post.seoTitle || post.title}
        description={post.seoDescription || post.excerpt}
        image={coverImage ? articleImageUrl : undefined}
        imageAlt={coverImage?.alt ? coverImage.alt : `Cover image for "${post.title}" by Christian Perez`}
        url={shareUrl}
        type="article"
        datePublished={post.publishedAt}
        dateModified={post._updatedAt || post.publishedAt}
        breadcrumbs={breadcrumbs}
        structuredData={[
          buildArticleSchema({
            headline: post.title,
            description: post.excerpt,
            url: shareUrl,
            datePublished: post.publishedAt,
            dateModified: post._updatedAt || post.publishedAt,
            image: articleImageUrl,
            articleSection: post.category,
            keywords: post.tags?.map((t) => t.title).join(', ') || '',
            wordCount: post.body ? getWordCount(post.body) : undefined,
          }),
          ...extractYouTubeVideos(post.body).map((v) =>
            buildVideoObjectSchema({
              videoId: v.videoId,
              title: v.title,
              uploadDate: post.publishedAt,
            }),
          ),
        ]}
      />

      {/* Hero: caption row, the title as the graphic, then summary and tags under a rule. */}
      <section className="relative overflow-hidden pt-24 md:pt-28">
        <div className={PAGE_CONTAINER}>
          {/* Visible breadcrumb trail — mirrors the BreadcrumbList JSON-LD
              emitted by <SEO> above. Ancestors are SPA-transition links; the
              current page (this post) carries aria-current="page". */}
          <Breadcrumbs items={breadcrumbs} className="mb-4 md:mb-6" />

          {/* Back link */}
          <ViewTransitionLink
            to="/blog"
            className="label-mono group mb-8 inline-flex min-h-11 items-center gap-2 text-muted transition-colors hover:text-accent touch-manipulation md:mb-12"
          >
            <Icon name="arrow_back" className="text-base transition-transform group-hover:-translate-x-1" />
            Back to Blog
          </ViewTransitionLink>

          {/* Meta info */}
          <div className="label-mono mb-6 flex flex-wrap items-center gap-x-4 gap-y-1 text-muted">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            <span className="text-accent">{post.category}</span>
            <span>{formatPublishedDate(post.publishedAt)}</span>
            {post.readingTime && <span>{post.readingTime} min read</span>}
          </div>

          {/* Title */}
          <h1
            className="type-display text-balance text-[clamp(2.5rem,1.1rem+5.6vw,6.75rem)] text-ink"
            style={ARTICLE_TITLE}
          >
            {post.title}
          </h1>

          <div className="mt-10 grid gap-8 border-t border-ink/20 pt-6 md:mt-14 lg:grid-cols-12">
            {/* Excerpt — also serves as the direct-answer summary (data-aio-summary)
                before the first H2 in the article body (VAL-AEO-001, VAL-AEO-002).
                The excerpt is the author's own concise summary; marking it with the
                stable selector lets AI crawlers extract it from prerendered HTML. */}
            <DirectAnswerSummary text={post.excerpt} className="max-w-[38em] lg:col-span-7" />

            {/* Tags */}
            {post.tags && post.tags.length > 0 && (
              <div className="flex flex-wrap content-start gap-2 lg:col-span-4 lg:col-start-9 lg:justify-end">
                {post.tags.map((tag) => (
                  <ViewTransitionLink
                    key={tag._id}
                    to={`/blog?tag=${tag.slug.current}`}
                    className="label-mono inline-flex min-h-11 items-center border border-ink/25 px-3 text-muted transition-colors hover:border-ink hover:bg-ink hover:text-canvas touch-manipulation"
                  >
                    {tag.title}
                  </ViewTransitionLink>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Cover: black and white, with the red corner block and plus field behind it. */}
        {coverImage && (
          <div className={`${PAGE_CONTAINER} mt-12 md:mt-16`}>
            <div className="relative">
              <div
                aria-hidden="true"
                className="absolute -left-2 -top-2 size-16 bg-accent md:-left-3 md:-top-3 md:size-28"
              />
              <div
                aria-hidden="true"
                className="plus-grid absolute -bottom-8 -right-8 left-2/3 top-1/2 hidden md:block"
              />
              <figure className="relative aspect-video overflow-hidden bg-surface md:aspect-[21/9]">
                <SanityResponsiveImage
                  source={coverImage}
                  alt={coverImage.alt || post.title}
                  aspectRatio={16 / 9}
                  widths={[640, 960, 1280, 1920]}
                  sizes="100vw"
                  quality={85}
                  priority
                  className="h-full w-full object-cover grayscale contrast-[1.08]"
                />
              </figure>
            </div>
          </div>
        )}
      </section>

      {/* Article Content: a share rail on the left, the reading column beside it. */}
      <article className="py-12 md:py-20">
        <div className={`${PAGE_CONTAINER} grid gap-10 lg:grid-cols-12`}>
          {/* Share buttons */}
          <div className="lg:col-span-3">
            <div className="flex flex-wrap items-center gap-2 border-b border-ink/20 pb-6 lg:sticky lg:top-28 lg:flex-col lg:items-start lg:border-b-0 lg:pb-0">
              <span className="label-mono mr-2 text-muted lg:mb-2">Share:</span>
              <button
                type="button"
                onClick={copyToClipboard}
                className={`label-mono px-4 ${SHARE_BUTTON}`}
                title="Copy link"
              >
                <Icon name={copied ? 'check' : 'link'} className="text-base" />
                {copied ? 'Copied!' : 'Copy link'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={shareToTwitter}
                  className={`size-11 ${SHARE_BUTTON}`}
                  title="Share on X (Twitter)"
                >
                  <SocialIcon platform="twitter" className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={shareToLinkedIn}
                  className={`size-11 ${SHARE_BUTTON}`}
                  title="Share on LinkedIn"
                >
                  <SocialIcon platform="linkedin" className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="min-w-0 lg:col-span-9">
            {/* The measure: about 68 characters of readingText. */}
            <div className="max-w-[42rem]">
              {post.body ? (
                // No prose wrapper: @tailwindcss/typography is not installed and
                // index.css never registers it, so prose/prose-invert/prose-lg
                // emitted no CSS at all. Body typography comes from
                // portableTextComponents, which is where it should be changed.
                <PortableText value={post.body} components={portableTextComponents} />
              ) : (
                <p className="text-ink/85" style={typography.readingText}>
                  {post.excerpt}
                </p>
              )}

              {/* PDF Download. The href is CMS-supplied, so it goes through the same
                  scheme allowlist as the Portable Text link mark and the
                  bookReference card: the deployed Studio schema validates pdfUrl to
                  http/https, but Studio validation is advisory and a document
                  written through the API bypasses it. A rejected href renders no
                  card at all rather than a download button pointing at
                  `javascript:`/`data:`. */}
              {post.pdfUrl && isAllowedHref(post.pdfUrl) && (
                <div className="mt-16 flex flex-col gap-6 border-y border-ink/20 py-6 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex size-12 shrink-0 items-center justify-center bg-accent text-on-accent">
                      <Icon name="picture_as_pdf" className="text-2xl" />
                    </div>
                    <div>
                      <h4 className="text-ink" style={typography.cardTitleSmall}>
                        Download Article PDF
                      </h4>
                      <p className="text-muted" style={typography.smallText}>
                        Read the full article offline
                      </p>
                    </div>
                  </div>
                  <a
                    href={post.pdfUrl}
                    download
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${BUTTON_OUTLINE} self-start whitespace-nowrap sm:self-auto`}
                  >
                    Download PDF
                    <Icon name="download" className="text-base" />
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      </article>

      {/* Series (or older/newer essays) and author sit together on the opposite ground from the article. */}
      <div className="band-inverse">
        <ChronologicalNavigation post={post} />

        {/* Series Navigation */}
        {post.series && (
          <section className="border-b border-ink/20 py-12 md:py-20">
            <div className={PAGE_CONTAINER}>
              <div className="grid gap-6 lg:grid-cols-12 lg:items-end">
                <div className="lg:col-span-7">
                  <p className="label-mono mb-4 flex items-center gap-3 text-accent">
                    <Icon name="library_books" className="text-base" />
                    Part of series
                  </p>
                  <h3
                    id={slugify(post.series.title)}
                    className="type-display text-balance text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] text-ink"
                    style={{ lineHeight: 0.92 }}
                  >
                    {post.series.title}
                  </h3>
                </div>
                <div className="flex flex-col items-start gap-5 lg:col-span-4 lg:col-start-9">
                  {post.series.description && (
                    <p className="text-muted" style={typography.bodyText}>
                      {post.series.description}
                    </p>
                  )}
                  <ViewTransitionLink to={`/blog?series=${post.series.slug.current}`} className={BUTTON_OUTLINE}>
                    View all posts in this series
                    <Icon name="arrow_forward" className="text-base" />
                  </ViewTransitionLink>
                </div>
              </div>
              {post.seriesPosts && <SeriesNavigation seriesPosts={post.seriesPosts} currentId={post._id} />}
            </div>
          </section>
        )}

        {/* Author Bio Section */}
        <section className="py-12 md:py-20">
          <div className={`${PAGE_CONTAINER} grid gap-8 lg:grid-cols-12 lg:items-start`}>
            <div className="lg:col-span-3">
              <div className="relative inline-block">
                <div aria-hidden="true" className="absolute -left-2 -top-2 size-12 bg-accent" />
                <ResponsiveImage
                  src={IMAGERY.blogAuthor.src}
                  alt={IMAGERY.blogAuthor.alt}
                  sizes="(min-width: 48rem) 176px, 128px"
                  className="relative size-32 object-cover grayscale contrast-[1.08] md:size-44"
                />
              </div>
            </div>
            <div className="lg:col-span-8">
              <h3
                id={slugify('Who is the Author?')}
                className="type-display mb-4 text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] text-ink"
                style={{ lineHeight: 0.92 }}
              >
                Who is the Author?
              </h3>
              <p className="label-mono mb-5 text-accent">Christian Perez - Founder & CEO, QDEV INC and Altivum Inc.</p>
              <p className="mb-6 max-w-[38em] text-muted" style={typography.leadText}>
                Former Green Beret, host of The Vector Podcast, and author of "Beyond the Assessment." Christian writes
                about AI adoption, veteran entrepreneurship, and lessons learned from a decade in Special Operations.
              </p>
              <ViewTransitionLink
                to="/about"
                className="label-mono group inline-flex min-h-11 items-center gap-2 border-b border-ink text-ink transition-colors hover:border-accent hover:text-accent touch-manipulation"
              >
                Learn more about Christian
                <Icon name="arrow_forward" className="text-base transition-transform group-hover:translate-x-1" />
              </ViewTransitionLink>
            </div>
          </div>
        </section>
      </div>

      {/* Read next: hand-picked posts, else the automatic fallback. */}
      {readNext.length > 0 && (
        <section className="pt-14 md:pt-24">
          <div className={PAGE_CONTAINER}>
            <h2
              id={slugify('What Should You Read Next?')}
              className="mb-8 max-w-[12em] text-balance text-ink md:mb-12"
              style={typography.sectionHeader}
            >
              What Should You Read Next?
            </h2>
          </div>
          <div className="mx-auto max-w-[90rem] border-t border-ink/20">
            {readNext.map((relatedPost, index) => (
              <BlogPostCard key={relatedPost._id} post={relatedPost} variant="related" index={index} />
            ))}
          </div>
        </section>
      )}

      {/* Newsletter & CTA: the page's one red field. */}
      <section className="band-signal mt-14 md:mt-24">
        <div className={`${PAGE_CONTAINER} grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:items-end`}>
          <h3
            id={slugify('Enjoyed this article?')}
            className="type-display text-[clamp(3rem,1.4rem+7vw,8rem)] text-ink lg:col-span-7"
          >
            Enjoyed this article?
          </h3>
          <div className="lg:col-span-5">
            <p className="mb-6 text-ink" style={typography.leadText}>
              Subscribe to get new articles delivered directly to your inbox.
            </p>

            <div className="max-w-lg">
              <NewsletterForm variant="compact" />
            </div>

            <div className="mt-8 flex flex-wrap gap-2.5 border-t border-ink/30 pt-6">
              <ViewTransitionLink to="/blog" className={BUTTON_OUTLINE}>
                <Icon name="arrow_back" className="text-base" />
                More Articles
              </ViewTransitionLink>
              <a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noopener noreferrer" className={BUTTON_OUTLINE}>
                Connect on LinkedIn
                <Icon name="open_in_new" className="text-base" />
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default BlogPost;
