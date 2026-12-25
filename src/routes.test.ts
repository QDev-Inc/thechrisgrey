import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  ROUTES,
  ROUTES_BY_PATH,
  HOME_CONTEXT,
  NAVIGATION_CONFIG,
  isExternalNavigationItem,
  navigationBadgeForPath,
  preconnectsForPath,
  heroToneForPath,
  pageImporterForPath,
  NOT_FOUND_ROUTE,
  isFullscreenPath,
  CHAPTERS,
  chapterAfter,
  appRoutePatternSource,
} from './routes';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * Drift detector. The canonical metadata for every route lives in `src/routes.ts`;
 * the literal JSX `<Route>` declarations live in `src/App.tsx`. These tests
 * pair-check the two: if anyone adds a route to one and forgets the other,
 * the build turns red here before the drift can hide in production (where
 * `/admin` lost its prefetch and `/foundation` and `/blueprint` lost their
 * Alti grounding context before this file existed).
 */

const NON_TABLE_PATHS = new Set([
  '/', // Home — its importer and context are HOME_CONTEXT
  '*', // NotFound catch-all — also lives outside the ROUTES table
]);

function readAppRoutePaths(): string[] {
  const app = readFileSync(resolve(HERE, 'App.tsx'), 'utf-8');
  const regex = /<Route\s+path="([^"]+)"/g;
  const paths = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = regex.exec(app))) {
    paths.add(match[1]);
  }
  return [...paths];
}

describe('ROUTES table — drift detector', () => {
  const appPaths = readAppRoutePaths();

  it('declares every non-special route present in App.tsx', () => {
    const expected = appPaths.filter((p) => !NON_TABLE_PATHS.has(p)).sort();
    const actual = ROUTES.map((r) => r.path).sort();
    expect(actual).toEqual(expected);
  });

  it('every ROUTES entry has a matching <Route> in App.tsx', () => {
    for (const route of ROUTES) {
      expect(appPaths).toContain(route.path);
    }
  });

  it('App.tsx still mounts the special non-table routes (/ and *)', () => {
    for (const p of NON_TABLE_PATHS) {
      expect(appPaths).toContain(p);
    }
  });

  it('every route has a real Alti grounding context (no "Page"/"General" defaults)', () => {
    // The historic drift was /foundation and /blueprint falling through to
    // `{ pageTitle: 'Page', section: 'General' }` in pageContext.ts. Catch
    // that class of bug at the source.
    for (const route of ROUTES) {
      expect(route.context.pageTitle, `${route.path} pageTitle must not be the fallback "Page"`).not.toBe('Page');
      expect(route.context.section, `${route.path} section must not be the fallback "General"`).not.toBe('General');
      expect(route.context.pageTitle.length, `${route.path} pageTitle must be non-empty`).toBeGreaterThan(0);
      expect(route.context.section.length, `${route.path} section must be non-empty`).toBeGreaterThan(0);
    }
  });

  it('the Home context is exported separately and uses /', () => {
    expect(HOME_CONTEXT.path).toBe('/');
    expect(HOME_CONTEXT.context.pageTitle).toBe('Home');
    expect(HOME_CONTEXT.suggestions.length).toBeGreaterThan(0);
  });

  it('ROUTES_BY_PATH is in sync with ROUTES', () => {
    expect(ROUTES_BY_PATH.size).toBe(ROUTES.length);
    for (const r of ROUTES) {
      expect(ROUTES_BY_PATH.get(r.path)).toBe(r);
    }
  });

  it('every prefetch-eligible route has a unique path', () => {
    const paths = ROUTES.filter((r) => !r.noPrefetch).map((r) => r.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('/admin is in ROUTES (regression: it was missing from routeManifest.ts before this refactor)', () => {
    const admin = ROUTES_BY_PATH.get('/admin');
    expect(admin).toBeDefined();
    expect(admin?.noPrefetch).toBe(true);
  });

  it('/foundation and /blueprint have non-default Alti context (regression)', () => {
    const foundation = ROUTES_BY_PATH.get('/foundation');
    expect(foundation?.context.section).toBe('The Altivum Foundation');
    const blueprint = ROUTES_BY_PATH.get('/blueprint');
    expect(blueprint?.context.section).toBe('Blueprint');
  });
});

/**
 * Sitemap / prerender drift detector.
 *
 * The indexable URL set is owned by `scripts/generate-sitemap.js` (`staticPages`,
 * re-exported as `STATIC_ROUTES`, which `scripts/prerender.js` imports so the
 * crawl set never diverges from the sitemap). The canonical route table lives in
 * THIS file. Nothing previously asserted the two stay in sync — which is exactly
 * how `/aws` and `/claude` (both real, indexable credibility pages with full
 * `<SEO>` blocks) were silently absent from BOTH the sitemap and the prerender
 * crawl, shipping as empty CSR shells invisible to search.
 *
 * We parse `generate-sitemap.js` as TEXT rather than importing it — same idiom as
 * `readAppRoutePaths()` above and the Lambda `validation-drift` test — to avoid
 * coupling a TS test to a build-only ESM script (and its `@sanity/client` import)
 * across the src/scripts boundary.
 */
function readSitemapStaticPaths(): string[] {
  const src = readFileSync(resolve(HERE, '../scripts/generate-sitemap.js'), 'utf-8');
  const block = src.match(/const staticPages = \[([\s\S]*?)\];/);
  if (!block) throw new Error('Could not locate the `staticPages` array in scripts/generate-sitemap.js');
  const paths = new Set<string>();
  const re = /url:\s*'([^']+)'/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(block[1]))) paths.add(match[1]);
  return [...paths];
}

describe('sitemap/prerender ↔ ROUTES drift detector', () => {
  const sitemapPaths = readSitemapStaticPaths();

  // The set search engines SHOULD see: Home (static, lives in HOME_CONTEXT, not
  // ROUTES) plus every route that is neither dynamic (`:param`) nor flagged
  // noIndex (gated / in-development).
  const indexableRoutes = [
    HOME_CONTEXT.path,
    ...ROUTES.filter((r) => !r.noIndex && !r.path.includes(':')).map((r) => r.path),
  ].sort();

  it('the sitemap/prerender static set is EXACTLY the indexable route set + Home', () => {
    expect([...sitemapPaths].sort()).toEqual(indexableRoutes);
  });

  it('never lists a gated, in-development, or dynamic route in the sitemap', () => {
    const nonIndexable = ROUTES.filter((r) => r.noIndex || r.path.includes(':')).map((r) => r.path);
    for (const path of nonIndexable) {
      expect(sitemapPaths, `${path} must NOT be in the sitemap/prerender set`).not.toContain(path);
    }
  });

  it('indexes /aws and /claude (regression: both were silently dropped from sitemap + prerender)', () => {
    expect(sitemapPaths).toContain('/aws');
    expect(sitemapPaths).toContain('/claude');
  });
});

/**
 * Navigation ↔ ROUTES drift detector.
 *
 * `NAVIGATION_CONFIG` (in routes.ts) is the single source of truth for the header
 * nav + About dropdown; `Navigation.tsx` renders straight from it. Labels are
 * intentionally UI-specific (they differ from `context.pageTitle`, which is Alti's
 * grounding text — `/chat` is "Alti" here but "AI Chat" to the model), so we don't
 * assert label equality. We assert the PATHS stay coherent with the canonical
 * table — the drift that actually breaks navigation:
 *   - every nav path is a real ROUTES path (or Home), so a renamed/removed route
 *     can't leave a dead link in the menu, and
 *   - every ROUTES entry is surfaced in the nav OR explicitly exempt, so a new
 *     page can't silently fall out of the menu (the bug the hardcoded arrays invited).
 */
const NON_NAV_ROUTES = new Set([
  '/blog/:slug', // dynamic — reached from blog cards, never a top-level nav item
  '/newsletter/confirm', // reached through the mailbox confirmation link
  '/privacy', // footer-only legal page
  '/admin', // Cognito-gated, hidden surface
]);

describe('Navigation ↔ ROUTES drift detector', () => {
  const allItems = [...NAVIGATION_CONFIG.mainNav, ...NAVIGATION_CONFIG.aboutDropdown];
  const navPaths = allItems.flatMap((item) => (isExternalNavigationItem(item) ? [] : [item.path]));

  it('every nav path is a real ROUTES path (or Home)', () => {
    for (const path of navPaths) {
      const known = path === HOME_CONTEXT.path || ROUTES_BY_PATH.has(path);
      expect(known, `nav path ${path} is not in ROUTES (or HOME)`).toBe(true);
    }
  });

  it('every ROUTES entry is surfaced in the nav or explicitly exempt', () => {
    const inNav = new Set(navPaths);
    for (const route of ROUTES) {
      const surfaced = inNav.has(route.path) || NON_NAV_ROUTES.has(route.path);
      expect(surfaced, `${route.path} is missing from NAVIGATION_CONFIG — add it to the nav or to NON_NAV_ROUTES`).toBe(
        true,
      );
    }
  });

  it('no route appears in both mainNav and the About dropdown', () => {
    expect(new Set(navPaths).size).toBe(navPaths.length);
  });

  it('every nav item has a non-empty label', () => {
    for (const item of allItems) {
      const key = isExternalNavigationItem(item) ? item.href : item.path;
      expect(item.label.length, `${key} must have a label`).toBeGreaterThan(0);
    }
  });

  it('every external nav item is an absolute https URL that is not this site', () => {
    const external = allItems.filter(isExternalNavigationItem);
    for (const item of external) {
      const url = new URL(item.href);
      expect(url.protocol, item.href).toBe('https:');
      expect(url.hostname, item.href).not.toMatch(/(^|\.)thechrisgrey\.com$/);
    }
  });

  it('keeps the intended shape: Podcast and QDEV INC top level, 7 About entries (regression guard)', () => {
    expect(NAVIGATION_CONFIG.mainNav.map((item) => item.label)).toEqual([
      'Home',
      'Podcast',
      'Blog',
      'Alti',
      'Links',
      'Contact',
      'QDEV INC',
    ]);
    expect(NAVIGATION_CONFIG.aboutDropdown).toHaveLength(7);
    expect(NAVIGATION_CONFIG.aboutDropdown.map((item) => item.path)).not.toContain('/podcast');
  });

  it('QDEV INC comes before Altivum (mainNav is listed first on every surface)', () => {
    const labels = allItems.map((item) => item.label);
    expect(labels.indexOf('QDEV INC')).toBeGreaterThanOrEqual(0);
    expect(labels.indexOf('QDEV INC')).toBeLessThan(labels.indexOf('Altivum Inc'));
  });
});

describe('navigationBadgeForPath', () => {
  it('marks Blueprint as coming soon', () => {
    expect(navigationBadgeForPath('/blueprint')).toBe('Soon');
  });

  it('returns nothing for a page without a badge, or a path outside the nav', () => {
    expect(navigationBadgeForPath('/about')).toBeUndefined();
    expect(navigationBadgeForPath('/privacy')).toBeUndefined();
    expect(navigationBadgeForPath('/nope')).toBeUndefined();
  });
});

/**
 * Per-route preconnect metadata (VAL-PERF-008).
 *
 * `preconnectsForPath` resolves a pathname to the route-specific preconnect
 * origins declared in `routes.ts`. The global, every-page preconnects
 * (analytics beacons) live in `index.html` and are intentionally NOT returned
 * here — only origins a specific route uses within 10s. This keeps the
 * prerendered HTML for each page preconnecting to exactly the third-party
 * origins it needs, with no dead or unused preconnects.
 */
describe('preconnectsForPath — per-route preconnect resolution (VAL-PERF-008)', () => {
  it('Home does not preconnect to a retired hero-media origin', () => {
    expect(preconnectsForPath('/')).toEqual([]);
  });

  it('/podcast preconnects to the podcast project API CDN and the Sanity asset CDN', () => {
    // podcastClient is project uaxzdsfa, so its query host differs from the
    // blog project's; the guest images it returns share cdn.sanity.io.
    expect(preconnectsForPath('/podcast')).toEqual(['https://uaxzdsfa.apicdn.sanity.io', 'https://cdn.sanity.io']);
  });

  it('/blog preconnects to the blog project API CDN and the Sanity asset CDN', () => {
    // The listing query blocks the first paint, so the API host matters at
    // least as much as the image host the post cards then use.
    expect(preconnectsForPath('/blog')).toEqual(['https://k5950b3w.apicdn.sanity.io', 'https://cdn.sanity.io']);
  });

  it('/blog/:slug posts preconnect to the blog project API CDN and the Sanity asset CDN', () => {
    expect(preconnectsForPath('/blog/some-post')).toEqual([
      'https://k5950b3w.apicdn.sanity.io',
      'https://cdn.sanity.io',
    ]);
  });

  it('never preconnects a project API host to a route that does not query it', () => {
    // The two Sanity projects have distinct API CDN hosts. Crossing them would
    // open a connection that is never reused — the exact waste the per-route
    // split exists to avoid.
    expect(preconnectsForPath('/blog')).not.toContain('https://uaxzdsfa.apicdn.sanity.io');
    expect(preconnectsForPath('/blog/some-post')).not.toContain('https://uaxzdsfa.apicdn.sanity.io');
    expect(preconnectsForPath('/podcast')).not.toContain('https://k5950b3w.apicdn.sanity.io');
  });

  it('routes with no third-party origins return an empty list (no dead preconnects)', () => {
    expect(preconnectsForPath('/about')).toEqual([]);
    expect(preconnectsForPath('/contact')).toEqual([]);
    expect(preconnectsForPath('/aws')).toEqual([]);
    expect(preconnectsForPath('/claude')).toEqual([]);
    expect(preconnectsForPath('/links')).toEqual([]);
    expect(preconnectsForPath('/privacy')).toEqual([]);
  });

  it('normalizes trailing slashes (Amplify serves /podcast/)', () => {
    expect(preconnectsForPath('/podcast/')).toEqual(['https://uaxzdsfa.apicdn.sanity.io', 'https://cdn.sanity.io']);
    expect(preconnectsForPath('/blog/')).toEqual(['https://k5950b3w.apicdn.sanity.io', 'https://cdn.sanity.io']);
  });

  it('keeps the bare /blog path distinct from /blog/:slug posts', () => {
    // Both resolve to the same pair today, but the lookup keys differ —
    // /blog is a direct key, /blog/<slug> resolves via the /blog/:slug route.
    // This guards against a future change that accidentally drops one.
    expect(preconnectsForPath('/blog')).toEqual(['https://k5950b3w.apicdn.sanity.io', 'https://cdn.sanity.io']);
    expect(preconnectsForPath('/blog/another-post')).toEqual([
      'https://k5950b3w.apicdn.sanity.io',
      'https://cdn.sanity.io',
    ]);
  });

  it('does NOT return i.ytimg.com (injected by YouTubeFacade, not route metadata)', () => {
    // i.ytimg.com is injected by the YouTubeFacade component only on pages
    // that actually render a YouTube facade, so it must never appear in the
    // route-level preconnect set (which would put it on every blog post).
    expect(preconnectsForPath('/podcast')).not.toContain('https://i.ytimg.com');
    expect(preconnectsForPath('/blog/some-post')).not.toContain('https://i.ytimg.com');
  });

  it('does NOT return any dead preconnect origin', () => {
    const dead = [
      'https://dataplane.rum.us-east-1.amazonaws.com',
      'https://www.buzzsprout.com',
      'https://cognito-idp.us-east-1.amazonaws.com',
    ];
    for (const route of ROUTES.map((r) => r.path)) {
      const origins = preconnectsForPath(route);
      for (const origin of dead) {
        expect(origins, `${route} must not preconnect to dead origin ${origin}`).not.toContain(origin);
      }
    }
    for (const origin of dead) {
      expect(preconnectsForPath('/'), `Home must not preconnect to dead origin ${origin}`).not.toContain(origin);
    }
  });
});

describe('pageImporterForPath — the page main.tsx preloads before the first render', () => {
  it("is Home's own importer for '/', since Home is a chunk of its own", () => {
    expect(pageImporterForPath('/')).toBe(HOME_CONTEXT.importer);
  });

  it('is the reference App.tsx builds Home from, so the preloaded page renders in one pass', () => {
    const app = readFileSync(resolve(HERE, 'App.tsx'), 'utf-8');
    expect(app).toContain('const Home = lazyPage(HOME_CONTEXT.importer);');
    expect(app).not.toMatch(/from '\.\/pages\//);
  });

  it("is the route's own importer, matched the way <Routes> matches", () => {
    expect(pageImporterForPath('/about')).toBe(ROUTES_BY_PATH.get('/about')!.importer);
    expect(pageImporterForPath('/ABOUT/')).toBe(ROUTES_BY_PATH.get('/about')!.importer);
    expect(pageImporterForPath('/blog/some-post')).toBe(ROUTES_BY_PATH.get('/blog/:slug')!.importer);
  });

  it('is the 404 page for a path no route matches, so a dead link never renders the spinner first', () => {
    expect(pageImporterForPath('/this-does-not-exist')).toBe(NOT_FOUND_ROUTE.importer);
    expect(pageImporterForPath('/blog/a/b')).toBe(NOT_FOUND_ROUTE.importer);
  });
});

describe('heroToneForPath — the band the navigation floats over', () => {
  it('is signal on Home, whose poster runs under the navigation', () => {
    expect(heroToneForPath('/')).toBe('signal');
  });

  it('is signal on the catch-all 404, which has no ROUTES entry', () => {
    expect(heroToneForPath('/this-does-not-exist')).toBe('signal');
    expect(heroToneForPath('/about/extra')).toBe('signal');
  });

  it("is signal on the flagship pages, which open on PageHero's red poster", () => {
    for (const path of ['/about', '/podcast', '/altivum']) {
      expect(heroToneForPath(path), path).toBe('signal');
    }
  });

  it('is unset on pages that open on the default canvas', () => {
    for (const path of ['/aws', '/blog', '/chat', '/contact', '/foundation']) {
      expect(heroToneForPath(path), path).toBeUndefined();
    }
  });

  it('matches routes the way <Routes> does: trailing slash, any case, :params', () => {
    expect(heroToneForPath('/about/')).toBe('signal');
    expect(heroToneForPath('/ABOUT')).toBe('signal');
    expect(heroToneForPath('/blog/')).toBeUndefined();
    expect(heroToneForPath('/AWS')).toBeUndefined();
    expect(heroToneForPath('/blog/some-post')).toBeUndefined();
  });

  it('agrees with every ROUTES entry', () => {
    for (const route of ROUTES) {
      const sample = route.path.replace(/:[^/]+/g, 'sample');
      expect(heroToneForPath(sample), route.path).toBe(route.heroTone);
    }
  });
});

describe('isFullscreenPath — app-shell pages ↔ App.tsx', () => {
  it('flags /chat and /admin only', () => {
    expect(isFullscreenPath('/chat')).toBe(true);
    expect(isFullscreenPath('/admin')).toBe(true);
    expect(isFullscreenPath('/')).toBe(false);
    expect(isFullscreenPath('/about')).toBe(false);
    expect(isFullscreenPath('/nope')).toBe(false);
  });

  it('is what App.tsx hides the footer and launcher by', () => {
    // App.tsx and the consent banner must read the same flag, so a page marked
    // fullscreen loses its footer and its body padding together.
    const app = readFileSync(resolve(HERE, 'App.tsx'), 'utf-8');
    expect(app).toMatch(/const isFullscreenPage = isFullscreenPath\(location\.pathname\);/);
  });
});

describe('CHAPTERS — the reading order NextChapter follows', () => {
  const chapterPaths = CHAPTERS.map((chapter) => chapter.path);

  it('is the About menu, open pages in menu order, then the podcast', () => {
    const openAboutPages = NAVIGATION_CONFIG.aboutDropdown.filter((item) => !item.badge).map((item) => item.path);
    expect(chapterPaths).toEqual([...openAboutPages, '/podcast']);
  });

  it('lists each page once, every one a real, indexable route with a title', () => {
    expect(new Set(chapterPaths).size).toBe(chapterPaths.length);
    for (const chapter of CHAPTERS) {
      const route = ROUTES_BY_PATH.get(chapter.path);
      expect(route, chapter.path).toBeDefined();
      expect(route?.noIndex, chapter.path).toBeFalsy();
      expect(chapter.title.trim()).not.toBe('');
    }
  });

  it('leads each chapter to the next and the last back to the first', () => {
    chapterPaths.forEach((path, index) => {
      const next = (index + 1) % chapterPaths.length;
      expect(chapterAfter(path)).toEqual({ chapter: CHAPTERS[next], position: next + 1 });
    });
    expect(chapterAfter('/contact')).toBeUndefined();
  });

  it('is exactly the set of pages that end with a NextChapter band, each naming itself', () => {
    // routes.ts names each page module beside its path; a page's band must
    // name the path that page is served at, or it would lead from elsewhere.
    const routesSource = readFileSync(resolve(HERE, 'routes.ts'), 'utf-8');
    const pageByPath = new Map(
      [...routesSource.matchAll(/path: '([^']+)',\s*importer: \(\) => import\('\.\/pages\/(\w+)'\)/g)].map(
        ([, path, page]) => [path, page],
      ),
    );
    const bands = new Map<string, string>();
    for (const [path, page] of pageByPath) {
      const source = readFileSync(resolve(HERE, `pages/${page}.tsx`), 'utf-8');
      const from = [...source.matchAll(/<NextChapter\s+from="([^"]+)"/g)].map((match) => match[1]);
      expect(from.length, page).toBeLessThanOrEqual(1);
      if (from[0]) bands.set(path, from[0]);
    }
    expect([...bands.keys()].sort()).toEqual([...chapterPaths].sort());
    for (const [path, from] of bands) expect(from, path).toBe(path);
  });
});

describe('appRoutePatternSource', () => {
  const pattern = new RegExp(appRoutePatternSource(), 'i');
  const routed = (path: string) => pageImporterForPath(path) !== NOT_FOUND_ROUTE.importer;

  it('matches exactly the paths App.tsx routes to a page of its own', () => {
    const paths = [
      '/',
      ...ROUTES.map((r) => r.path.replace(/:[^/]+/g, 'some-slug')),
      ...ROUTES.map((r) => `${r.path.replace(/:[^/]+/g, 'x')}/`),
      '/ABOUT',
      '/blog/a/b',
      '/admin/x',
      '/nope',
      '/404',
      '/blog-',
      '/aboutx',
      '//',
      '/about//',
      '/blog//x',
    ];
    for (const path of paths) expect(pattern.test(path), path).toBe(routed(path));
  });
});
