import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

/** Loads a page module: a dynamic import whose default export is the page. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- pages take no props; `any` lets lazy() accept every page's own prop type.
export type PageImporter = () => Promise<{ default: ComponentType<any> }>;
type PageModule = Awaited<ReturnType<PageImporter>>;

const loaded = new Map<PageImporter, PageModule>();

/**
 * `React.lazy()` for a route page that can be loaded ahead of the first render.
 *
 * Once `preloadPage(importer)` has finished, the lazy component's factory hands
 * React the module through a thenable that settles synchronously, so React
 * renders the page in the same pass instead of suspending. Hydration depends on
 * that: a page that suspends while hydrating leaves its prerendered markup
 * dehydrated, and any context update above it (Lenis attaching, for one) makes
 * React throw that markup away and show the loading fallback.
 */
export function lazyPage(importer: PageImporter): LazyExoticComponent<PageModule['default']> {
  return lazy(() => {
    const module = loaded.get(importer);
    if (module) {
      // React.lazy accepts any thenable; this one resolves before returning.
      const settled = { then: (resolve: (value: PageModule) => void) => resolve(module) };
      return settled as unknown as Promise<PageModule>;
    }
    return importer().then((value) => {
      loaded.set(importer, value);
      return value;
    });
  });
}

/** Fetch a page module so its `lazyPage()` component renders without suspending. */
export async function preloadPage(importer: PageImporter): Promise<void> {
  if (loaded.has(importer)) return;
  loaded.set(importer, await importer());
}
