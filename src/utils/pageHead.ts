import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';

/**
 * The page's own head tags, and what happens to the saved copy of them.
 *
 * A page renders its <title>, description, robots, canonical, og:*, twitter:*
 * and preconnect tags through PageHead (src/components/PageHead.tsx), and
 * React 19 hoists them into <head>. The prerender crawl saves them there, so
 * crawlers and link previews read them without running JavaScript.
 *
 * hydrateRoot adopts the saved tags. createRoot does not: React inserts its
 * own copy at the first commit and leaves the saved one in place, so a visit
 * that boots with createRoot (a query string such as /?v=1, a blog post, the
 * 404.html a dead link or a not-yet-prerendered page is served) ended up with
 * two titles, two canonicals, two robots metas, and on /admin the 404's
 * "noindex" and canonical ahead of the page's own.
 *
 * PageHead marks every tag it hoists with PAGE_HEAD_ATTRIBUTE, in the server
 * render and on the client alike (so hydration sees the same props and still
 * adopts them). The mark is what tells a page tag from the shell's tags in
 * index.html (charset, viewport, icons, og:site_name, font preloads), which
 * must stay. Before createRoot renders, src/main.tsx hands the saved tags over:
 *
 *  - supersedeSavedPageHead(): they describe this page, so they stay until the
 *    page's own tags are in the document. PageHead removes them in a layout
 *    effect of the commit that inserted the new ones, so the tab never goes
 *    untitled and never holds two of a tag across a paint.
 *  - dropSavedPageHead(): they describe another page (the 404 snapshot served
 *    for a path the app routes), so they go at once, before the page's chunk
 *    has loaded: no "Page Not Found" title on a page that exists. On that
 *    visit public/theme-init.js has normally removed them already, as the
 *    parser added them (the entry script can take a while to arrive); this is
 *    the fallback for a theme-init.js cached from an older build.
 */
export const PAGE_HEAD_ATTRIBUTE = 'data-page-head';

/**
 * Set by the crawl on the top-level nodes of the prerendered 404 page
 * (NOT_FOUND_SNAPSHOT_ATTRIBUTE in scripts/prerender.js; a test holds the two
 * to each other).
 */
export const NOT_FOUND_SNAPSHOT_ATTRIBUTE = 'data-not-found-snapshot';

/** The tags React hoists into <head>. A JSON-LD <script> stays where it is rendered. */
const HOISTED_TAGS: ReadonlySet<unknown> = new Set(['title', 'meta', 'link', 'base']);

/** `children` with PAGE_HEAD_ATTRIBUTE on every tag React will hoist into <head>. */
export function markPageHead(children: ReactNode): ReactNode {
  return Children.map(children, (child) =>
    isValidElement(child) && HOISTED_TAGS.has(child.type)
      ? cloneElement(child as ReactElement<Record<string, unknown>>, { [PAGE_HEAD_ATTRIBUTE]: '' })
      : child,
  );
}

/** The page head tags in the document: saved by the crawl, or rendered by React. */
export function pageHeadTags(doc: Document = document): Element[] {
  return [...doc.head.querySelectorAll(`[${PAGE_HEAD_ATTRIBUTE}]`)];
}

/** Whether #root holds the prerendered 404 page (dist/404.html). */
export function holdsNotFoundSnapshot(container: Element): boolean {
  return container.firstElementChild?.hasAttribute(NOT_FOUND_SNAPSHOT_ATTRIBUTE) ?? false;
}

/** Saved tags waiting for the page's own to replace them. */
let superseded: Element[] = [];

/**
 * Call before createRoot renders, never before hydrateRoot (which adopts the
 * saved tags). The saved page head tags stay in the document until
 * dropSupersededPageHead() runs.
 */
export function supersedeSavedPageHead(doc: Document = document): void {
  superseded = pageHeadTags(doc);
}

/**
 * Removes the tags handed over by supersedeSavedPageHead(). PageHead calls it
 * from a layout effect: React has inserted the new tags by then, in the same
 * commit. Does nothing on later calls, or after hydration.
 */
export function dropSupersededPageHead(): void {
  for (const tag of superseded) tag.remove();
  superseded = [];
}

/** Removes the saved page head tags now. Call before createRoot renders. */
export function dropSavedPageHead(doc: Document = document): void {
  for (const tag of pageHeadTags(doc)) tag.remove();
  superseded = [];
}
