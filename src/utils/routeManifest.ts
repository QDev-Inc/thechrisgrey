import { HOME_CONTEXT, ROUTES, ROUTES_BY_PATH } from '../routes';
import { preloadPage, type PageImporter } from './lazyPage';

/**
 * Hover/focus prefetch map: Home, and every entry of the canonical ROUTES
 * table — adding a route in `src/routes.ts` automatically enables hover
 * prefetch for it unless the route sets `noPrefetch: true`.
 *
 * Prefetching goes through `preloadPage`, the same loader App.tsx's lazy pages
 * read from, so a prefetched page renders in the navigation's first pass
 * instead of suspending into the loading fallback. A plain `import()` would
 * fetch the chunk but leave React.lazy to suspend on it anyway.
 */
const routeImports = new Map<string, PageImporter>([
  [HOME_CONTEXT.path, HOME_CONTEXT.importer],
  ...ROUTES.filter((r) => !r.noPrefetch).map((r): [string, PageImporter] => [r.path, r.importer]),
]);

const blogPostImporter = ROUTES_BY_PATH.get('/blog/:slug')!.importer;

/**
 * Prefetch the BlogPost page so blog cards can load it on hover. The
 * `/blog/:slug` route in ROUTES is `noPrefetch: true` to keep this dedicated
 * prefetcher the single owner of that chunk. Never rejects: a failed prefetch
 * leaves the page to load normally on navigation.
 */
export const prefetchBlogPostChunk = (): Promise<void> => preloadPage(blogPostImporter).catch(() => {});

const prefetched = new Set<string>();

/**
 * Prefetch the page a link points at. `to` may carry a query or fragment
 * (`/contact?intent=project`, `/aws#talks`); the page is the pathname's.
 */
export function prefetchRoute(to: string): void {
  const path = to.split(/[?#]/, 1)[0];
  if (prefetched.has(path)) return;

  const importer = routeImports.get(path);
  if (!importer) return;

  prefetched.add(path);
  preloadPage(importer).catch(() => {
    // Prefetch failure is silent — the route will load normally on navigation
    prefetched.delete(path);
  });
}
