import { useCallback, useEffect, useRef, useState } from 'react';
import {
  client,
  POST_BY_SLUG_QUERY,
  getPostCache,
  setPostCache,
  classifySanityError,
  isSanityPost,
  type SanityPost,
  type SanityError,
} from '../sanity';
// Pure helpers imported from their own modules rather than the `../sanity`
// barrel, which BlogPost's integration test replaces with a hand-enumerated
// factory: adding a helper there would otherwise fail that whole suite at
// first access.
import { sanityError } from '../sanity/errors';
import { discardEmbeddedPost, exposePostForPrerender, readEmbeddedPost } from '../sanity/embeddedPost';
import { createLogger } from '../utils/logger';
import { captureError, isRumInitialized } from '../utils/rum';
import { isPrerender } from '../utils/prerender';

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
export function initialPost(slug: string | undefined): { post: SanityPost | null; fromBuild: boolean } {
  if (!slug || isPrerender()) return { post: null, fromBuild: false };
  const cached = getPostCache(slug);
  if (cached) return { post: cached, fromBuild: false };
  const embedded = readEmbeddedPost(slug);
  return { post: embedded, fromBuild: embedded !== null };
}

/** Same content, so a revalidation that changed nothing does not re-render the article. */
const samePost = (a: SanityPost | null, b: SanityPost) => a !== null && JSON.stringify(a) === JSON.stringify(b);

export interface BlogPostState {
  /** The post to show, or null while loading, missing or failed. */
  post: SanityPost | null;
  /** True while there is nothing to show yet (the skeleton). Never true while a build-time copy is shown. */
  isLoading: boolean;
  /** Sanity answered that no post has this slug. */
  notFound: boolean;
  /** Why the post could not be loaded, when nothing else can be shown. */
  fetchError: SanityError | null;
  /** Fetch the post again (the error page's Try Again). */
  retry: () => Promise<void>;
}

/**
 * The article for `slug`: shown at once from the post cache or the copy the
 * prerendered page embeds, else fetched from Sanity with the skeleton up.
 *
 * A build-time copy stays on screen while Sanity is asked for the live post,
 * and only a definite answer replaces it: the live post (kept as the same
 * object when nothing changed, so the article does not re-render), or no such
 * post. A failed or malformed revalidation is reported and the copy stays
 * readable. A fetch in flight is aborted on unmount. App keys the route by
 * pathname, so each slug mounts its own page and this runs once per post.
 */
export function useBlogPost(slug: string | undefined): BlogPostState {
  const [initial] = useState(() => initialPost(slug));
  const [post, setPost] = useState<SanityPost | null>(initial.post);
  const [isLoading, setIsLoading] = useState(initial.post === null);
  const [notFound, setNotFound] = useState(false);
  const [fetchError, setFetchError] = useState<SanityError | null>(null);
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

  return { post, isLoading, notFound, fetchError, retry: fetchPost };
}
