import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useLocation, useNavigationType, useSearchParams, type SetURLSearchParams } from 'react-router-dom';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import NewsletterForm from '../components/NewsletterForm';
import { typography } from '../utils/typography';
import { blogFAQs, buildItemListSchema, buildBlogCollectionPageSchema } from '../utils/schemas';
import { ogImageForUrl } from '../utils/ogCards';
import DirectAnswerSummary from '../components/aeo/DirectAnswerSummary';
import FAQSection from '../components/aeo/FAQSection';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { slugify } from '../utils/slugify';
// The index as of the last build (scripts/generate-blog-previews.js). It is the
// first render's list, so the server render, the prerendered HTML and the
// hydrating client render all carry the real cards and their links, and the
// CollectionPage JSON-LD lists every post; Sanity is asked for anything newer
// in the background.
import { BLOG_LISTING_SEED } from '../data/blogListing';
import { orderBlogListing } from '../sanity/listingOrder';
import { isPrerender } from '../utils/prerender';
import { useRefreshScrollOnChange } from '../hooks/useRefreshScrollOnChange';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Blog', url: 'https://thechrisgrey.com/blog' },
];

import {
  client,
  BLOG_LISTING_QUERY,
  POST_BY_SLUG_QUERY,
  getBlogListingCache,
  setBlogListingCache,
  getPostCache,
  setPostCache,
  classifySanityError,
  isSanityPost,
  isSanityPostPreview,
  type SanityPostPreview,
  type SanityPost,
  type BlogListingResult,
  type SanityError,
} from '../sanity';
// Pure helpers imported from their own modules rather than the `../sanity`
// barrel, which the integration test replaces with a hand-enumerated factory:
// adding a helper here would otherwise fail that whole suite at first access.
import { filterValidPostPreviews } from '../sanity/guards';
import { sanityError, isRetryableSanityError } from '../sanity/errors';
import BlogPostSkeleton from '../components/BlogPostSkeleton';
import BlogPostCard from '../components/BlogPostCard';
import { prefetchBlogPostChunk } from '../utils/routeManifest';
import { createLogger } from '../utils/logger';
import { captureError } from '../utils/rum';
import Icon from '../components/icons/Icon';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { useLauncherClearance } from '../components/chat/launcherClearance';
import { BUTTON_OUTLINE, BUTTON_SOLID, EYEBROW_CLASS } from '../components/page/PagePrimitives';
import { HeroIntro } from '../components/page/ScrollMotion';
import { staggerStyle } from '../utils/motion';

const log = createLogger('Blog');

/** Query-string keys this page owns; anything else survives a "Clear all". */
const FILTER_PARAM_KEYS = ['category', 'tag', 'series', 'q'] as const;

/**
 * Hover-intent delay before a card warms its article. POST_BY_SLUG_QUERY pulls
 * the whole document (body[] + relatedPosts + a seriesPosts subquery), so
 * firing on bare mouseenter meant a pointer sweeping the two-column grid cost
 * one full article per card it crossed.
 */
const HOVER_INTENT_MS = 120;

/**
 * Ceiling on articles one listing visit may warm. The post cache is capped too,
 * but this is the cheaper limit: without it a pointer sweeping the grid costs
 * one full document fetch per card it rests on, whether or not the result is
 * ever read.
 */
const MAX_PREFETCHED_POSTS = 6;

/**
 * How many posts keep their excerpt and tags on phones. The rest render as
 * compact rows there (number, caption, title). With every post at full length
 * the listing ran to about 10,000px on a phone, twelve screens of scrolling for
 * 18 posts.
 */
const FULL_CARDS_ON_MOBILE = 4;

/** The listing's visually hidden h2, between the page's h1 and the cards' h3s. */
const ESSAY_INDEX_HEADING = 'Essay index';

/** An applied filter: a square mono chip that removes itself when pressed. */
const FILTER_CHIP =
  'label-mono inline-flex min-h-[44px] items-center gap-2 border border-accent px-3 text-accent transition-colors hover:bg-accent hover:text-on-accent touch-manipulation';

/**
 * Diagnostic payload for a listing whose posts did not all pass the preview
 * guard. The event used to log bare, which told the operator that a CMS schema
 * drifted but not which post lost a field — the one thing needed to fix it.
 * Reports shape and field NAMES only; no post content reaches the log.
 *
 * The tag/series array diagnostics this carried are gone with the collections
 * themselves: BLOG_LISTING_QUERY projects `posts` alone now, so those two fields
 * could only ever log `false` and point a triage at a drift that never happened.
 */
function describeListingDrift(result: unknown): Record<string, unknown> {
  if (typeof result !== 'object' || result === null) {
    return { received: result === null ? 'null' : typeof result };
  }
  const { posts } = result as Record<string, unknown>;
  const detail: Record<string, unknown> = {
    postsIsArray: Array.isArray(posts),
  };
  if (Array.isArray(posts)) {
    const index = posts.findIndex((post) => !isSanityPostPreview(post));
    detail.postCount = posts.length;
    detail.firstInvalidPostIndex = index;
    if (index >= 0) {
      const invalid = posts[index];
      detail.firstInvalidPostKeys =
        typeof invalid === 'object' && invalid !== null
          ? Object.keys(invalid).sort().join(',')
          : invalid === null
            ? 'null'
            : typeof invalid;
    }
  }
  return detail;
}

/**
 * `_id`s of the entries the preview guard rejected, so the operator can open the
 * offending documents in Studio instead of diffing the whole dataset. An entry
 * too broken to carry an `_id` is reported by position.
 */
function droppedPostIds(posts: readonly unknown[]): string[] {
  return posts.flatMap((post, index) => {
    if (isSanityPostPreview(post)) return [];
    const id = typeof post === 'object' && post !== null ? (post as { _id?: unknown })._id : undefined;
    return [typeof id === 'string' ? id : `<no _id at index ${index}>`];
  });
}

/**
 * Report a listing drift to BOTH channels. `log.error` alone never leaves the
 * visitor's browser (its Sentry gate tests the redacted clone with
 * `instanceof Error`, which no caller can satisfy, and Sentry is consent-gated
 * besides), so a drift that costs the index a card would otherwise be visible
 * only in the console of the person who lost the card. Mirrors what
 * BlogPost.tsx's reportFailure does for the same event.
 */
function reportDrift(detail: Record<string, unknown>): void {
  log.error('shape_validation_failed', detail);
  captureError(new Error('Blog listing failed shape validation'), { scope: 'Blog', kind: 'malformed', ...detail });
}

/** The `posts` array of a listing response, or null when the response is not that shape at all. */
function postsArrayOf(result: unknown): unknown[] | null {
  if (typeof result !== 'object' || result === null) return null;
  const posts = (result as { posts?: unknown }).posts;
  return Array.isArray(posts) ? posts : null;
}

/**
 * Text for the page's single live region. Each branch is worded differently from
 * the visible copy it accompanies so a screen reader hears the state once rather
 * than twice, and it lives out here to keep the page component under the
 * complexity ceiling.
 */
function listingStatusMessage(state: {
  isLoading: boolean;
  fetchError: SanityError | null;
  postCount: number;
  filteredCount: number;
}): string {
  if (state.isLoading) return 'Loading articles';
  if (state.fetchError) return `Unable to load posts. ${state.fetchError.message}`;
  if (state.postCount === 0) return 'No articles published yet.';
  if (state.filteredCount === 0) return 'No articles match the current filters.';
  return `${state.filteredCount} ${state.filteredCount === 1 ? 'article' : 'articles'}`;
}

/** Choose a category in a copy of the query: 'All' drops it, and a new category clears the tag. */
function applyCategory(params: URLSearchParams, category: string): void {
  if (category === 'All') {
    params.delete('category');
  } else {
    params.set('category', category);
  }
  // Clear tag when changing category for cleaner UX
  params.delete('tag');
}

/** The filters already chosen, as hidden fields, so submitting the search form without JavaScript keeps them. */
function CarriedFilterFields({
  category,
  tag,
  series,
}: {
  category: string;
  tag: string | null;
  series: string | null;
}) {
  return (
    <>
      {category !== 'All' && <input type="hidden" name="category" value={category} />}
      {tag && <input type="hidden" name="tag" value={tag} />}
      {series && <input type="hidden" name="series" value={series} />}
    </>
  );
}

/** Same cards in the same order, so a revalidation that changed nothing keeps the list, and its layout, as it is. */
const sameListing = (a: readonly SanityPostPreview[], b: readonly SanityPostPreview[]) =>
  a === b || (a.length === b.length && JSON.stringify(a) === JSON.stringify(b));

/**
 * The first render's cards: the listing fetched earlier in this tab, else the
 * build-time one. Both are module data, not browser state, and a hydrating
 * first load always finds the in-memory cache empty, so hydration renders
 * exactly what the server render did.
 */
const initialPosts = (): readonly SanityPostPreview[] => getBlogListingCache()?.posts ?? BLOG_LISTING_SEED;

/**
 * The search box's text, which ?q= follows. Bound to the URL instead, the box
 * dropped keys: React Router applies a search-param update in a transition, so
 * until it committed the box re-rendered with the old value and the next key
 * landed on that (an agent typing "quantum" key by key left "qm"). Every write
 * to the URL takes q from this text (updateParams), and the text takes the
 * URL's q back only when the URL changed by some other means: Back/Forward
 * (POP) or a link (PUSH). The box's own writes are REPLACEs, which can commit
 * after later keys, so they are never read back.
 */
function useSearchBoxText(urlQuery: string) {
  const [text, setText] = useState(urlQuery);
  const location = useLocation();
  const navigationType = useNavigationType();
  const [seenLocationKey, setSeenLocationKey] = useState(location.key);
  if (location.key !== seenLocationKey) {
    setSeenLocationKey(location.key);
    if (navigationType !== 'REPLACE' && urlQuery !== text) setText(urlQuery);
  }
  return [text, setText] as const;
}

const Blog = () => {
  const [posts, setPosts] = useState<readonly SanityPostPreview[]>(initialPosts);
  // Only an index with nothing to show yet (no build-time cards) waits on Sanity behind the skeleton.
  const [isLoading, setIsLoading] = useState(() => posts.length === 0);
  const [fetchError, setFetchError] = useState<SanityError | null>(null);
  // While true, cards are on screen and fetchBlogData revalidates them quietly:
  // no skeleton, and a failure keeps the cards rather than replacing them with
  // an error.
  const showingCardsRef = useRef(posts.length > 0);
  const [searchParams, setSearchParams] = useSearchParams();

  // Read filter values from URL
  const activeCategory = searchParams.get('category') || 'All';
  const activeTag = searchParams.get('tag') || null;
  const activeSeries = searchParams.get('series') || null;
  const [searchQuery, setSearchText] = useSearchBoxText(searchParams.get('q') || '');

  const abortControllerRef = useRef<AbortController | null>(null);

  /** Show a listing, keeping the current array (and so the current layout) when nothing changed. */
  const showListing = useCallback((next: readonly SanityPostPreview[]) => {
    if (next.length > 0) showingCardsRef.current = true;
    setPosts((shown) => (sameListing(shown, next) ? shown : next));
  }, []);

  const fetchBlogData = useCallback(async () => {
    const cached = getBlogListingCache();
    if (cached) {
      showListing(cached.posts);
      setIsLoading(false);
      return;
    }

    // Abort any previous in-flight listing fetch. Try Again is wired straight to
    // this function, so without it repeated clicks race and the listing takes
    // whichever response resolves last.
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    const revalidating = showingCardsRef.current;
    if (!revalidating) {
      setIsLoading(true);
      setFetchError(null);
    }
    try {
      const result = await client.fetch<BlogListingResult>(BLOG_LISTING_QUERY, {}, { signal: controller.signal });
      // Partition, don't reject. `client.fetch<T>()` validates nothing at
      // runtime, so a CMS drift arrives typed and unchecked — and the old
      // all-or-nothing guard turned ONE drifted document into a blank index
      // behind a "Try Again" button re-running a deterministic query that can
      // never succeed. A visitor should lose the card, not the blog.
      const rawPosts = postsArrayOf(result);
      if (rawPosts === null) {
        reportDrift(describeListingDrift(result));
        // Cards already on screen beat an error page for a deterministic drift.
        if (!revalidating) setFetchError(sanityError('malformed', 'Blog listing'));
        return;
      }

      const validPosts = filterValidPostPreviews(rawPosts);
      if (validPosts.length < rawPosts.length) {
        // Reported once per fetch, naming every dropped document: the HTTP call
        // succeeded, so nothing in the network telemetry fires and this is the
        // only signal that a CMS change has quietly cost the index a card.
        reportDrift({ ...describeListingDrift(result), droppedIds: droppedPostIds(rawPosts) });
      }

      if (rawPosts.length > 0 && validPosts.length === 0) {
        // Nothing survived: there is no partial index to show, and the failure
        // is still deterministic, so this is the one case that stays an error
        // (unless the build-time cards are already on screen).
        if (!revalidating) setFetchError(sanityError('malformed', 'Blog listing'));
        return;
      }

      // Cache the response minus the entries we could not use, in page order.
      // Handing the raw response over would fail the cache's own write-time
      // validation on any drift, so a single bad document would cost a refetch
      // on every return to /blog on top of costing the index a card.
      const ordered = orderBlogListing(validPosts);
      setBlogListingCache({ ...result, posts: ordered });
      showListing(ordered);
    } catch (error) {
      // A deliberate cancel (unmount, or a newer Try Again) is not a visitor-facing failure.
      if (error instanceof Error && error.name === 'AbortError') return;
      const classified = classifySanityError(error, 'Blog listing');
      log.error('fetch_failed', {
        kind: classified.kind,
        message: classified.message,
        error: error instanceof Error ? error.message : String(error),
      });
      // log.error alone never leaves the visitor's browser: its Sentry gate tests
      // the REDACTED clone with `instanceof Error`, which no caller can satisfy,
      // and Sentry is consent-gated besides. captureError is the path that
      // actually records a RUM error event, so a Sanity outage that blanks /blog
      // is visible to the operator and not only to the visitor.
      captureError(classified.causedBy ?? new Error(classified.message), {
        scope: 'Blog',
        kind: classified.kind,
        revalidating,
      });
      // Offline or Sanity down: the build-time cards stay readable.
      if (!revalidating) setFetchError(classified);
    } finally {
      // A superseded attempt must not clear the loading flag out from under the
      // attempt that replaced it, or the grid flashes its empty state mid-retry.
      if (abortControllerRef.current === controller) setIsLoading(false);
    }
  }, [showListing]);

  useEffect(() => {
    // The prerender crawl renders the build-time cards as they are: they were
    // fetched minutes ago by the same build, and the crawl's snapshot must
    // match the server render it is compared with.
    if (isPrerender() && showingCardsRef.current) return;
    // Cache-then-fetch on mount, with AbortController cleanup so navigating away
    // mid-fetch cancels the request instead of leaving it outstanding for the
    // client's full 10s timeout. fetchBlogData manages its own setState
    // transitions (cache-hit shortcut, loading, success/error, finally).
    fetchBlogData();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchBlogData]);

  // A revalidation that added, removed or reordered cards changed the page's
  // height under every ScrollTrigger below the list.
  useRefreshScrollOnChange(posts);

  // Single writer for the query string. Six controls used to clone-mutate-set by
  // hand and had already drifted apart: the search box cleared `q` with
  // { replace: true } while the chip for that same `q` pushed, so the two ways
  // of clearing a search left two different back-button histories. Routing every
  // control through here keeps the semantic in one place — `q` replaces (live
  // typing must not push an entry per keystroke, and clearing it is the tail of
  // that same interaction) while the discrete filter choices push, so Back undoes
  // them one at a time. `q` is always the search box's text, which the URL can
  // trail by a transition while someone types.
  const updateParams = useCallback(
    (mutate: (params: URLSearchParams) => void, options?: Parameters<SetURLSearchParams>[1]) => {
      const params = new URLSearchParams(searchParams);
      if (searchQuery) params.set('q', searchQuery);
      else params.delete('q');
      mutate(params);
      setSearchParams(params, options);
    },
    [searchParams, searchQuery, setSearchParams],
  );

  const setSearchQuery = useCallback(
    (value: string) => {
      setSearchText(value);
      updateParams(
        (params) => {
          if (value) {
            params.set('q', value);
          } else {
            params.delete('q');
          }
        },
        { replace: true },
      );
    },
    [setSearchText, updateParams],
  );

  const setCategory = useCallback(
    (category: string) => {
      updateParams((params) => applyCategory(params, category));
    },
    [updateParams],
  );

  // Each category is a link to the URL its click produces, so an agent or a
  // reader without JavaScript can see and follow the filter, and a modified
  // click opens that view in a new tab. A plain click stays in the page and
  // goes through updateParams like every other control. The href carries the
  // filters only: a tracking parameter (?utm_source=) is not in the prerendered
  // markup, so carrying it would change the attribute at hydration (main.tsx
  // hydrates a URL whose query holds nothing else).
  const categoryHref = useCallback(
    (category: string) => {
      const params = new URLSearchParams();
      for (const key of FILTER_PARAM_KEYS) {
        const value = key === 'q' ? searchQuery || null : searchParams.get(key);
        if (value !== null) params.set(key, value);
      }
      applyCategory(params, category);
      const query = params.toString();
      return query ? `/blog?${query}` : '/blog';
    },
    [searchParams, searchQuery],
  );

  const clearFilters = useCallback(() => {
    setSearchText('');
    updateParams((params) => {
      for (const key of FILTER_PARAM_KEYS) params.delete(key);
    });
  }, [setSearchText, updateParams]);

  // Client-side filtering logic
  const filteredPosts = useMemo(() => {
    const filtered = posts.filter((post) => {
      // Category filter
      if (activeCategory !== 'All' && post.category !== activeCategory) {
        return false;
      }

      // Tag filter
      if (activeTag && !post.tags?.some((tag) => tag.slug.current === activeTag)) {
        return false;
      }

      // Series filter
      if (activeSeries && post.series?.slug.current !== activeSeries) {
        return false;
      }

      // Search filter (title + excerpt)
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        const matchesTitle = post.title.toLowerCase().includes(query);
        const matchesExcerpt = post.excerpt.toLowerCase().includes(query);
        if (!matchesTitle && !matchesExcerpt) {
          return false;
        }
      }

      return true;
    });

    // Sort by series order when viewing a series
    if (activeSeries) {
      filtered.sort((a, b) => (a.seriesOrder ?? 999) - (b.seriesOrder ?? 999));
    }

    return filtered;
  }, [posts, activeCategory, activeTag, activeSeries, searchQuery]);

  // The human-readable series title the banner shows, so the chip names the same
  // thing the heading does instead of the raw URL slug. Falls back to the slug
  // when the filter matches nothing (there is no post to read a title from).
  const activeSeriesLabel = activeSeries ? (filteredPosts[0]?.series?.title ?? activeSeries) : null;
  /** The series a ?series= filter shows, which heads the list in place of the essay index heading. */
  const seriesHeading = activeSeries ? filteredPosts[0]?.series : undefined;

  // The search field crosses the chat launcher's corner on a phone.
  const searchFormRef = useRef<HTMLFormElement>(null);
  useLauncherClearance(searchFormRef);

  // Prefetch blog post chunk + data on card hover
  const prefetchedSlugs = useRef<Set<string>>(new Set());
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelHoverPrefetch = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const handleCardHover = useCallback(
    (slug: string) => {
      if (prefetchedSlugs.current.has(slug) || prefetchedSlugs.current.size >= MAX_PREFETCHED_POSTS) return;
      cancelHoverPrefetch();
      hoverTimerRef.current = setTimeout(() => {
        hoverTimerRef.current = null;
        prefetchedSlugs.current.add(slug);
        prefetchBlogPostChunk();
        if (getPostCache(slug)) return;
        client
          .fetch<SanityPost>(POST_BY_SLUG_QUERY, { slug })
          .then((data) => {
            // The same guard BlogPost applies on its own network path. BlogPost
            // renders a cache hit WITHOUT revalidating, so an unguarded write
            // here is exactly how a drifted payload reaches render — and hover
            // then click is the common path, so it would be the usual one.
            if (isSanityPost(data)) {
              setPostCache(slug, data);
            } else {
              // Keep the slug marked: refetching a drifted document just drifts again.
              log.warn('prefetch_shape_invalid', { slug });
            }
          })
          .catch((error) => {
            // Unmark so a transient failure does not poison this card for the
            // rest of the visit, and log it: prefetches failing in bulk is an
            // early signal that the dataset or CDN is unhealthy, ahead of any
            // visitor-facing fetch failing.
            prefetchedSlugs.current.delete(slug);
            log.warn('prefetch_failed', { slug, kind: classifySanityError(error, 'Blog prefetch').kind });
          });
      }, HOVER_INTENT_MS);
    },
    [cancelHoverPrefetch],
  );

  useEffect(() => {
    // Only the pending timer is cancelled on unmount. An in-flight prefetch is
    // deliberately left alone: unmounting /blog is usually the navigation the
    // prefetch was warming, so aborting it would cancel the one request the
    // visitor is about to need.
    return cancelHoverPrefetch;
  }, [cancelHoverPrefetch]);

  const categories = useMemo(() => {
    const unique = [...new Set(posts.map((p) => p.category).filter(Boolean))];
    return ['All', ...unique];
  }, [posts]);

  const statusMessage = listingStatusMessage({
    isLoading,
    fetchError,
    postCount: posts.length,
    filteredCount: filteredPosts.length,
  });

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Blog"
        description="Essays and long-form writing from Christian Perez on leadership, technology, philosophy, history, and lessons from a life of service."
        keywords="Christian Perez blog, essays, leadership, technology, philosophy, history, veteran, long-form writing"
        url="https://thechrisgrey.com/blog"
        type="website"
        imageAlt="Christian Perez's blog — essays on leadership, technology, and lessons from a life of service"
        faq={blogFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[
          // CollectionPage describing the /blog listing as a collection of
          // posts (VAL-SD-004). The first render's posts are the build-time
          // listing, so the prerendered HTML references every post's Article
          // URL without waiting for Sanity.
          buildBlogCollectionPageSchema({
            url: 'https://thechrisgrey.com/blog',
            name: 'Christian Perez Blog',
            description:
              'Essays and long-form writing on leadership, technology, philosophy, history, and lessons from a life of service.',
            image: ogImageForUrl('https://thechrisgrey.com/blog'),
            posts: posts.map((p) => ({
              title: p.title,
              url: `https://thechrisgrey.com/blog/${p.slug.current}`,
            })),
          }),
          ...(activeSeries && filteredPosts.length > 0 && filteredPosts[0]?.series
            ? [
                buildItemListSchema({
                  name: filteredPosts[0].series.title,
                  description: filteredPosts[0].series.description,
                  items: filteredPosts.map((p) => ({
                    name: p.title,
                    url: `https://thechrisgrey.com/blog/${p.slug.current}`,
                  })),
                }),
              ]
            : []),
        ]}
      />

      {/* Hero: the page title as the graphic, summary set to the right under it.
          HeroIntro plays the CSS hero entrance from the first paint: the h1
          wipes up, the summary rises, then the edge label. */}
      <HeroIntro>
        <section data-nav-clear className="relative overflow-hidden pt-24 pb-12 md:pt-28 md:pb-20">
          <span
            aria-hidden="true"
            data-intro
            style={staggerStyle(1)}
            className="vertical-label label-mono absolute bottom-20 left-4 hidden text-muted min-[100rem]:block"
          >
            Blog
          </span>
          <div className={PAGE_CONTAINER}>
            {/* Visible breadcrumb trail — mirrors the BreadcrumbList JSON-LD emitted
              by <SEO> above. Ancestors are SPA-transition links; the current page
              carries aria-current="page". */}
            <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />

            <p className={`${EYEBROW_CLASS} mb-6 flex items-center gap-3`}>
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              <span>Blog</span>
            </p>

            <h1 className="type-display text-[clamp(3.5rem,1rem+11vw,13rem)] text-ink">
              Essays <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em>{' '}
              Reflections
            </h1>

            <div className="mt-10 grid gap-6 border-t border-ink/20 pt-6 md:mt-14 lg:grid-cols-12">
              {/* Direct-answer summary — first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
              <DirectAnswerSummary
                text={AEO_SUMMARIES['/blog']}
                className="max-w-[38em] lg:col-span-7 lg:col-start-6"
              />
            </div>
          </div>
        </section>
      </HeroIntro>

      {/* The index sits on the opposite ground from the hero, like a printed contents page. */}
      <div className="band-inverse">
        {/* Search and Categories */}
        <section data-print="hide" className="border-b border-ink/20 py-6 md:py-8">
          <div className={`${PAGE_CONTAINER} flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between`}>
            {/* Search Input — the visible search box that justifies the WebSite
                SearchAction in the JSON-LD (VAL-SD-009). Wrapped in a
                role="search" form with a type="search" input so the search
                affordance is semantically discoverable by crawlers and
                assistive tech. */}
            {/* A GET form to /blog?q=, the URL the SearchAction names, so it
                works as a plain form too; with JavaScript the list filters as
                the visitor types and submitting changes nothing more. The
                filters already chosen ride along as hidden fields. */}
            <form
              ref={searchFormRef}
              data-launcher-clearance=""
              role="search"
              action="/blog"
              method="get"
              className="relative w-full lg:max-w-sm"
              onSubmit={(e) => e.preventDefault()}
            >
              <CarriedFilterFields category={activeCategory} tag={activeTag} series={activeSeries} />
              <input
                type="search"
                name="q"
                aria-label="Search blog articles"
                placeholder="Search articles..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="min-h-12 w-full border-b border-ink bg-transparent py-2 pl-9 pr-10 text-ink placeholder:text-muted focus:border-accent focus:outline-hidden transition-colors [&::-webkit-search-cancel-button]:hidden"
                style={typography.bodyText}
              />
              <Icon
                name="search"
                className="absolute left-0 top-1/2 -translate-y-1/2 text-xl text-ink"
                aria-hidden="true"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-0 top-1/2 inline-flex size-11 -translate-y-1/2 items-center justify-center text-muted transition-colors hover:text-ink touch-manipulation"
                  aria-label="Clear search"
                >
                  <Icon name="close" className="text-lg" aria-hidden="true" />
                </button>
              )}
            </form>

            {/* Category links — aria-current names the category on screen (a
                class swap alone announced all six identically). Each href is
                the URL its click produces. */}
            <nav aria-label="Categories" className="flex flex-wrap gap-2">
              {categories.map((category) => (
                <a
                  key={category}
                  href={categoryHref(category)}
                  onClick={(e) => {
                    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    setCategory(category);
                  }}
                  aria-current={activeCategory === category ? 'page' : undefined}
                  className={`label-mono inline-flex min-h-[44px] items-center border px-4 transition-colors duration-200 touch-manipulation ${
                    activeCategory === category
                      ? 'border-ink bg-ink text-canvas'
                      : 'border-ink/25 text-muted hover:border-ink hover:text-ink'
                  }`}
                >
                  {category}
                </a>
              ))}
            </nav>
          </div>
        </section>

        {/* Blog Posts */}
        <section className="pb-16 md:pb-24">
          {/* Active Filters Display — every chip REMOVES its filter, so the verb
              lives in the accessible name. Without it the name is just the value
              (the close icon is aria-hidden), which announces identically to the
              button that APPLIES that same filter. */}
          {(activeCategory !== 'All' || activeTag || activeSeries || searchQuery) && (
            <div className={`${PAGE_CONTAINER} flex flex-wrap items-center gap-2 border-b border-ink/20 py-4`}>
              <span className="label-mono mr-2 text-muted">Active filters:</span>

              {activeCategory !== 'All' && (
                <button
                  type="button"
                  onClick={() => setCategory('All')}
                  aria-label={`Remove category filter: ${activeCategory}`}
                  className={FILTER_CHIP}
                >
                  {activeCategory}
                  <Icon name="close" className="text-sm" />
                </button>
              )}

              {activeTag && (
                <button
                  type="button"
                  onClick={() => updateParams((params) => params.delete('tag'))}
                  aria-label={`Remove tag filter: ${activeTag}`}
                  className={FILTER_CHIP}
                >
                  #{activeTag}
                  <Icon name="close" className="text-sm" />
                </button>
              )}

              {activeSeries && (
                <button
                  type="button"
                  onClick={() => updateParams((params) => params.delete('series'))}
                  aria-label={`Remove series filter: ${activeSeriesLabel}`}
                  className={FILTER_CHIP}
                >
                  <Icon name="library_books" className="text-sm" />
                  Series: {activeSeriesLabel}
                  <Icon name="close" className="text-sm" />
                </button>
              )}

              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label={`Clear search: ${searchQuery}`}
                  className={FILTER_CHIP}
                >
                  "{searchQuery}"<Icon name="close" className="text-sm" />
                </button>
              )}

              <button
                type="button"
                onClick={clearFilters}
                className="label-mono ml-2 inline-flex min-h-[44px] items-center px-2 text-muted underline underline-offset-4 transition-colors hover:text-ink touch-manipulation"
              >
                Clear all
              </button>
            </div>
          )}

          {/* The cards are h3s. A series filter heads them with its title; every
              other view has this heading in their place, so the outline steps
              h1, h2, h3 instead of skipping a level. */}
          {!seriesHeading && (
            <h2 id={slugify(ESSAY_INDEX_HEADING)} className="sr-only">
              {ESSAY_INDEX_HEADING}
            </h2>
          )}

          {seriesHeading && (
            <div className="border-b border-ink/20">
              <div className={`${PAGE_CONTAINER} grid gap-4 py-10 md:py-14 lg:grid-cols-12 lg:items-end`}>
                <div className="lg:col-span-7">
                  <Icon name="library_books" className="mb-4 block text-2xl text-accent" />
                  <h2
                    id={slugify(seriesHeading.title)}
                    className="type-display text-balance text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] text-ink"
                    style={{ lineHeight: 0.92 }}
                  >
                    {seriesHeading.title}
                  </h2>
                </div>
                <div className="lg:col-span-4 lg:col-start-9">
                  {seriesHeading.description && (
                    <p className="text-muted" style={typography.bodyText}>
                      {seriesHeading.description}
                    </p>
                  )}
                  <p className="label-mono mt-3 text-ink">
                    {filteredPosts.length} {filteredPosts.length === 1 ? 'post' : 'posts'} in this series
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* One polite live region for all five branches below. It has to stay
              mounted across them: the loading rows used to be the page's only
              role="status", so it unmounted the moment results arrived and never
              announced them — and a filter keystroke, an empty result and a
              failed load were silent entirely. */}
          <p className="sr-only" role="status" aria-live="polite">
            {statusMessage}
          </p>

          {isLoading ? (
            <div className="mx-auto max-w-[90rem]">
              {Array.from({ length: 6 }).map((_, i) => (
                <BlogPostSkeleton key={i} />
              ))}
            </div>
          ) : fetchError ? (
            <div className={`${PAGE_CONTAINER} grid gap-8 py-16 md:py-24 lg:grid-cols-12 lg:items-end`}>
              <div className="lg:col-span-7">
                <Icon name="cloud_off" className="mb-6 block text-4xl text-accent" />
                <p className="type-display text-balance text-[clamp(2.5rem,1.4rem+4.6vw,5.5rem)] text-ink">
                  Unable to load posts
                </p>
              </div>
              <div className="flex flex-col items-start gap-6 lg:col-span-4 lg:col-start-9">
                <p className="text-muted" style={typography.bodyText}>
                  {fetchError.message}
                </p>
                {/* Only the transport-level failures get a retry. A 'malformed'
                    listing is deterministic — the same query returns the same
                    drifted document until the CMS is fixed — so offering the
                    button promised a remedy the visitor could not reach. The copy
                    for that kind tells them to check back instead. */}
                {isRetryableSanityError(fetchError.kind) && (
                  <button type="button" onClick={fetchBlogData} className={BUTTON_SOLID}>
                    <Icon name="refresh" className="text-base" />
                    Try Again
                  </button>
                )}
              </div>
            </div>
          ) : posts.length === 0 ? (
            <div className={`${PAGE_CONTAINER} py-16 md:py-24`}>
              <div className="type-display max-w-[14em] text-balance text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] text-ink">
                No posts yet. Check back soon!
              </div>
            </div>
          ) : filteredPosts.length === 0 ? (
            <div className={`${PAGE_CONTAINER} grid gap-8 py-16 md:py-24 lg:grid-cols-12 lg:items-end`}>
              <div className="lg:col-span-7">
                <Icon name="search_off" className="mb-6 block text-4xl text-accent" />
                <p className="type-display text-balance text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] text-ink">
                  No posts match your filters.
                </p>
              </div>
              <div className="lg:col-span-4 lg:col-start-9">
                <button type="button" onClick={clearFilters} className={BUTTON_OUTLINE}>
                  Clear filters
                </button>
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-[90rem]">
              {filteredPosts.map((post, index) => (
                // The first entry opens the index at full size; the rest are
                // numbered hairline rows. On phones, rows past the first few drop
                // their excerpt and tags so the list stays a few screens long.
                <BlogPostCard
                  key={post._id}
                  post={post}
                  variant="listing"
                  index={index}
                  lead={index === 0}
                  compactOnMobile={index >= FULL_CARDS_ON_MOBILE}
                  onHover={handleCardHover}
                  onHoverEnd={cancelHoverPrefetch}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={blogFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={blogFAQs} />

      <NewsletterForm variant="full" />
    </div>
  );
};

export default Blog;
