import ReactDOM from 'react-dom/client';
import AppTree from './AppTree.tsx';
import { isPrerender } from './utils/prerender';
import { preloadPage } from './utils/lazyPage';
import { appRoutePatternSource, NOT_FOUND_ROUTE, pageImporterForPath } from './routes';
import { continueBootAnimations } from './utils/continueBootAnimations';
import { dropSavedPageHead, holdsNotFoundSnapshot, supersedeSavedPageHead } from './utils/pageHead';
import './index.css';
import { initWebVitals } from './utils/webVitals';
import { warmHome } from './utils/warmHome';
import './utils/rum';

// Initialize Web Vitals tracking
initWebVitals();

// NOTE: The build-time prerender crawl's readiness signal
// (window.__PRERENDER_READY__) is set by a useEffect in src/components/SEO.tsx,
// which runs after each route's <head> tags commit. It is NOT set here, and NOT
// via onChangeClientState — that callback is a no-op under react-helmet-async@3
// on React 19 (it renders head tags via React 19's native hoisting and never
// fires the legacy callback), so it cannot drive the flag.

// The prerender crawl (scripts/prerender.js) saves most routes as React server
// markup: #root carries data-ssr="hydrate" and data-ssr-path, the route it was
// rendered for. Hydrating keeps those nodes, so the page a visitor already sees
// is adopted instead of drawn a second time. Everything else (a client snapshot
// kept for a data-driven route, the bare SPA shell, the prerendered 404 in
// 404.html, the crawl's own page) renders from scratch. A mismatch is not fatal: React reports it
// (reportError: the console and Sentry) and renders that part on the client.

/** Query parameters that never change what a page renders. */
const TRACKING_PARAM = /^(utm_[a-z]+|fbclid|gclid|msclkid|mc_cid|mc_eid|ref)$/i;

/**
 * Whether the markup in #root is a server render of exactly what this visit
 * will render first. The server render saw the bare path: no query (Blog reads
 * its filters from it, Contact its prefill) and no router state (Contact reads
 * Alti's draft from it, and a reload keeps it).
 */
function matchesServerRender(container: HTMLElement): boolean {
  if (isPrerender() || container.dataset.ssr !== 'hydrate') return false;
  if (container.dataset.ssrPath !== window.location.pathname) return false;
  for (const key of new URLSearchParams(window.location.search).keys()) {
    if (!TRACKING_PARAM.test(key)) return false;
  }
  const state = window.history.state as { usr?: unknown } | null;
  return state?.usr == null;
}

async function mount(container: HTMLElement) {
  // /blog/ and /blog are the same page, served from the same prerendered file.
  // Drop the trailing slash so the router, the active nav link and the
  // server render all see the canonical path.
  // A path that starts with '//' would read as another host, so it is left alone.
  const { pathname, search, hash } = window.location;
  if (pathname.length > 1 && pathname.endsWith('/') && !pathname.startsWith('//')) {
    const canonical = new URL(pathname.replace(/\/+$/, '') + search + hash, window.location.origin);
    try {
      window.history.replaceState(window.history.state, '', canonical);
    } catch {
      // Keep the URL as it is; the router still matches the path.
    }
  }

  // Load the page's chunk first so React renders it in one pass (see lazyPage).
  // Hydration needs that, and so does a fresh render: a page that suspends on
  // its first render commits the Suspense fallback, which would replace a
  // prerendered client snapshot (a blog post, a /blog?series= visit, the
  // prerendered 404 a dead link is served) with the full-page spinner until the
  // chunk arrives. The markup stays on screen while the chunk loads.
  const importer = pageImporterForPath(window.location.pathname);
  // dist/404.html served for a page the app routes (/admin, a post newer than
  // the build): its head tags are the 404's ("Page Not Found", noindex), so
  // they go before the chunk loads, as the poster is hidden before first paint.
  // theme-init.js has normally removed them already, while the head was parsed.
  const wrongPage = holdsNotFoundSnapshot(container) && importer !== NOT_FOUND_ROUTE.importer;
  if (wrongPage) dropSavedPageHead();
  try {
    await preloadPage(importer);
  } catch {
    // A failed chunk fetch surfaces through React.lazy and the error boundary.
  }

  if (!matchesServerRender(container)) {
    // The prerendered markup stays on screen until React's first commit
    // replaces it. Its running CSS entrances carry over to the new nodes
    // instead of starting again (see continueBootAnimations).
    continueBootAnimations(container);
    // createRoot does not adopt the head tags the crawl saved either: the
    // page's first commit removes them as it inserts its own (see pageHead).
    supersedeSavedPageHead();
    ReactDOM.createRoot(container).render(<AppTree />);
    return;
  }
  // A hydration mismatch makes React fall back to a client render that replaces
  // the nodes too; the same carry-over applies. When hydration adopts the
  // nodes, nothing is replaced and the watcher stops on its own.
  continueBootAnimations(container);
  ReactDOM.hydrateRoot(container, <AppTree />);
}

void mount(document.getElementById('root')!);
if (!isPrerender()) warmHome();

// During the crawl only: render the app again with react-dom/server so the
// crawl can save hydratable markup. A separate chunk, so react-dom/server never
// ships to visitors.
if (isPrerender()) {
  window.__PRERENDER_STATIC_MARKUP__ = async () =>
    (await import('./ssr/renderStatic.tsx')).renderStatic(window.location.pathname);
  // The paths the app routes to a page of its own, which the crawl writes into
  // dist/404.html (see appRoutePatternSource).
  window.__PRERENDER_APP_ROUTES__ = appRoutePatternSource();
}
