import { useCallback, useLayoutEffect } from 'react';
import { useLocation, useNavigate, type NavigateOptions } from 'react-router-dom';
import { pageImporterForPath } from '../routes';
import { preloadPage, type PageImporter } from '../utils/lazyPage';
import { REDUCED_MOTION_QUERY } from '../utils/motion';

/**
 * Longest a click waits for the next page's chunk before the transition starts
 * anyway. A prefetched page (hover/focus) is already loaded and does not wait.
 */
export const PRELOAD_BUDGET_MS = 400;

/**
 * Longest the transition holds the old page's snapshot waiting for React to
 * commit the new route. A safety net for a navigation that never commits (a
 * refused target); a normal commit lands well inside it.
 */
export const COMMIT_BUDGET_MS = 1000;

function supportsViewTransitions(): boolean {
  return 'startViewTransition' in document;
}

function prefersReducedMotion(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

/** The page `to` opens, or undefined when it only changes the query or fragment of the current one. */
function targetImporter(to: string): PageImporter | undefined {
  const pathname = to.split(/[?#]/, 1)[0];
  return pathname ? pageImporterForPath(pathname) : undefined;
}

/** Waits for the page chunk, or the budget, whichever comes first. Never rejects. */
async function preloadWithinBudget(importer: PageImporter): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      preloadPage(importer),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, PRELOAD_BUDGET_MS);
      }),
    ]);
  } catch {
    // A failed chunk fetch surfaces through React.lazy and the error boundary.
  } finally {
    clearTimeout(timer);
  }
}

const commitWaiters = new Set<() => void>();

/** Counts route commits (see useRouteCommitSignal), whatever started them. */
let routeCommits = 0;

/**
 * The browser history entry's key. React Router's BrowserRouter writes a fresh
 * one into history.state on every push, replace and back/forward the moment it
 * happens, before React commits the new route (a transition that suspends on a
 * page chunk can hold that commit back). Null under a router that leaves
 * window.history alone, such as MemoryRouter; routeCommits covers those.
 */
function historyKey(): unknown {
  return (window.history.state as { key?: unknown } | null)?.key ?? null;
}

/** Resolves once the router commits a new location (see useRouteCommitSignal), or after COMMIT_BUDGET_MS. */
function waitForRouteCommit(): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      commitWaiters.delete(done);
      resolve();
    };
    const timer = setTimeout(done, COMMIT_BUDGET_MS);
    commitWaiters.add(done);
  });
}

/**
 * Tells pending view transitions that the new route is on screen. Call it once,
 * in the component that renders the routes (App). Its layout effect runs after
 * the whole route tree has committed, scroll reset included, so the snapshot the
 * browser takes next is the new page.
 */
export function useRouteCommitSignal(): void {
  const { key } = useLocation();
  useLayoutEffect(() => {
    routeCommits += 1;
    for (const done of [...commitWaiters]) done();
  }, [key]);
}

/** Bumped by every navigation so a slower, earlier click never lands after a later one. */
let latestNavigation = 0;

/**
 * Whether a click's deferred navigation still stands. It is dropped when a
 * later click took over, or when the visitor went somewhere else while the
 * click waited for its page chunk: the back button, a plain link, a redirect.
 * Landing on the clicked page after that would undo what they just did.
 */
function isStillCurrent(click: { navigation: number; commits: number; historyKey: unknown }): boolean {
  return click.navigation === latestNavigation && click.commits === routeCommits && click.historyKey === historyKey();
}

/**
 * Navigates inside `document.startViewTransition()` so the old page cross-fades
 * into the new one.
 *
 * The browser snapshots the new state once the update callback's promise
 * settles, so two things must be true by then or it captures the loading
 * fallback instead of the page:
 *
 * 1. The page chunk is loaded. Each navigation mounts a fresh Suspense boundary
 *    (App keys its ErrorBoundary by pathname), and a fresh boundary shows its
 *    fallback whenever its content suspends. A page `preloadPage` has loaded
 *    renders through lazyPage's settled thenable and does not suspend, so the
 *    click waits for the chunk, up to PRELOAD_BUDGET_MS, before starting.
 * 2. The new route has committed. React Router wraps location updates in
 *    `startTransition`, so the render lands after `navigate()` returns (and
 *    `flushSync` cannot force a transition update). The callback returns a
 *    promise that useRouteCommitSignal resolves from App's layout effect.
 *
 * Without View Transitions, or with reduced motion, it navigates at once.
 * While a click waits, any other navigation (a later click, the back button, a
 * plain link) cancels it; see isStillCurrent.
 */
export function useViewTransitionNavigate() {
  const navigate = useNavigate();

  const transitionNavigate = useCallback(
    (to: string, options?: NavigateOptions) => {
      const click = { navigation: ++latestNavigation, commits: routeCommits, historyKey: historyKey() };
      if (!supportsViewTransitions() || prefersReducedMotion()) {
        navigate(to, options);
        return;
      }

      const importer = targetImporter(to);
      void (importer ? preloadWithinBudget(importer) : Promise.resolve()).then(() => {
        if (!isStillCurrent(click)) return;
        document.startViewTransition(() => {
          // Another click or navigation may have arrived while the old page was captured.
          if (!isStillCurrent(click)) return;
          const committed = waitForRouteCommit();
          navigate(to, options);
          return committed;
        });
      });
    },
    [navigate],
  );

  return transitionNavigate;
}
