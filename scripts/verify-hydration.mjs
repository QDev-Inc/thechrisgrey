/* global window, document, MutationObserver, Element, getComputedStyle, requestAnimationFrame -- the page callbacks run inside the page. */
/**
 * Hydration gate for the prerendered build.
 *
 * scripts/prerender.js saves most routes as React server markup marked
 * data-ssr="hydrate", and src/main.tsx hydrates that markup instead of drawing
 * the page again. Hydration only keeps the server markup when the visitor's
 * first render produces exactly the same tree. When it does not, React reports
 * a recoverable error and redraws that part of the page on the client, which
 * costs the paint the prerender was meant to save. Unit tests in jsdom cannot
 * see this: it depends on the real browser, the real build and the visitor's
 * settings.
 *
 * This script serves dist/ the way Cloudflare Pages does, opens every
 * hydratable page in headless Chrome under several visitor profiles (phone and
 * desktop, dark and light theme, analytics consent given or not, reduced
 * motion on or off), and fails if React reports a hydration error or replaces
 * the server markup under #root. Pages kept as client snapshots (no
 * data-ssr="hydrate") are not hydrated. Each hydratable page is also opened once
 * with a trailing slash and once with a tracking parameter, the two URL
 * variants main.tsx still hydrates.
 *
 * Every prerendered page outside /blog/<slug> must be hydratable: a page that
 * fell back to a client snapshot fails the run, since it would draw twice for
 * every visitor. Blog posts are client snapshots by design (their body is
 * fetched after the first render). Requests to any other host are blocked so
 * the result does not depend on outside services.
 *
 * Head tags: every visit also fails if the document ends up with two of a head
 * tag (two titles, two canonicals, two robots metas). hydrateRoot adopts the
 * page head tags the crawl saved; createRoot does not, so the app removes the
 * saved copy itself (src/utils/pageHead.ts). The visits that boot with
 * createRoot are opened for this check alone: each hydratable page with a
 * query string, each client snapshot, a dead link and /admin (both served
 * 404.html, whose "Page Not Found" tags must not outlive the first commit of a
 * page the app routes).
 *
 * Reachability: on one phone and one desktop profile with motion allowed,
 * each hydratable page is also scrolled from top to bottom, and the visit
 * fails if anything in <main> that was hidden (visibility: hidden or no box)
 * at load shows once it has been scrolled to. A scroll reveal may move and
 * fade content (opacity, translate, clip-path), but never take it out of the
 * accessibility tree, the Tab order and an automated agent's reach until the
 * page is scrolled: an agent reads and clicks what is there at load. /altivum
 * also checks its product links by name (REACHABLE_AT_LOAD).
 *
 * Scroll position: React attaches to a page the visitor may already be reading.
 * On one phone and one desktop profile, a reload mid-page must come back to the
 * same place (RELOAD_ROUTES), and a scroll made while the scripts are still on
 * their way must survive the boot (EARLY_SCROLL_ROUTES), each on hydrated pages
 * and on one essay, which boots with createRoot. While those scripts are held
 * back, the navigation bar must be transparent at the top and solid once
 * scrolled ("Navigation bar before hydration" in src/index.css).
 *
 * Production React reports only structural and text mismatches. A differing
 * attribute (a class, an aria-* value) is reported by the development build
 * alone and never repaired, so CI runs this against both builds.
 *
 * Usage: node scripts/verify-hydration.mjs [--all-profiles] [--verbose]
 *   Default: six profiles per page, chosen so each pair of settings appears
 *   together at least once. --all-profiles runs all sixteen combinations.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'fs';
import { join, relative, sep } from 'path';
import { DIST, startDistServer } from './lib/serve-dist.mjs';

const PHONE = { width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1, isMobile: false, hasTouch: false };

const ALL_PROFILES = [];
for (const viewport of [PHONE, DESKTOP])
  for (const theme of ['dark', 'light'])
    for (const consent of [null, 'granted'])
      for (const reducedMotion of [false, true]) ALL_PROFILES.push({ viewport, theme, consent, reducedMotion });

// A covering set: every pair of values across the four settings appears in at
// least one profile.
const PAIRWISE_PROFILES = [
  { viewport: PHONE, theme: 'dark', consent: null, reducedMotion: false },
  { viewport: DESKTOP, theme: 'light', consent: 'granted', reducedMotion: false },
  { viewport: PHONE, theme: 'light', consent: 'granted', reducedMotion: true },
  { viewport: DESKTOP, theme: 'dark', consent: null, reducedMotion: true },
  { viewport: PHONE, theme: 'dark', consent: 'granted', reducedMotion: false },
  { viewport: DESKTOP, theme: 'light', consent: null, reducedMotion: true },
];

const describe = (p) =>
  `${p.viewport === PHONE ? 'phone' : 'desktop'}/${p.theme}/${p.consent ? 'consent' : 'no-consent'}/${
    p.reducedMotion ? 'reduced-motion' : 'motion'
  }`;

// Every prerendered page, as the URL path that serves it. The file form
// (x.html) and directory form (x/index.html) hold the same markup, so only the
// file form is visited.
function prerenderedPages() {
  const pages = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== 'assets') walk(path);
      } else if (entry.name.endsWith('.html') && entry.name !== '404.html') {
        const rel = relative(DIST, path).split(sep).join('/');
        if (rel === 'index.html') pages.push({ route: '/', file: path });
        else if (!rel.endsWith('/index.html')) pages.push({ route: `/${rel.replace(/\.html$/, '')}`, file: path });
      }
    }
  };
  walk(DIST);
  return pages.sort((a, b) => a.route.localeCompare(b.route));
}

// --verbose keeps the whole error text, including the tree diff a development
// build of React prints.
const VERBOSE = process.argv.includes('--verbose');

// Both are served dist/404.html: a path no route matches, and a page the app
// routes that is never prerendered. Only the first is the "Page Not Found" page.
const DEAD_LINK = '/no-such-page';
const APP_ROUTE_WITHOUT_FILE = '/admin';
const PAGE_NOT_FOUND_TITLE = /^Page Not Found\b/;

// Links an agent must find by name on the page at load, without scrolling to them
// (ScrollMotion's Reveal once hid them with visibility: hidden).
const REACHABLE_AT_LOAD = {
  '/altivum': ['VetROI™', 'Elo™'],
};

// The scroll checks: hydrated pages, to which main() adds one essay.
const RELOAD_ROUTES = ['/about', '/'];
const EARLY_SCROLL_ROUTES = ['/about', '/altivum'];
const RELOAD_SCROLL = 2600;
// Below the credential line and inside the work index, whose heights the boot could change.
const HOME_RELOAD_SCROLL = 4000;
const EARLY_SCROLL = 900;
// Lazy content above the place can take a slightly different height after a reload.
const SCROLL_TOLERANCE = 100;

// Remembers every element in <main> that has no rendered box or is
// visibility: hidden. Runs INSIDE the page, at load.
function rememberHiddenInMain() {
  window.__HIDDEN_AT_LOAD__ = [...document.querySelectorAll('main *')].filter(
    (el) => !el.checkVisibility({ visibilityProperty: true }),
  );
}

// Scrolls the page to the bottom half a screen at a time, so every scroll
// trigger and IntersectionObserver on the way fires. Runs INSIDE the page.
async function scrollThroughPage() {
  const pause = () => new Promise((r) => setTimeout(r, 60));
  for (let y = 0; y < document.documentElement.scrollHeight - window.innerHeight; y += window.innerHeight / 2) {
    window.scrollTo(0, y);
    await pause();
  }
  window.scrollTo(0, document.documentElement.scrollHeight);
  await new Promise((r) => setTimeout(r, 500));
}

// The elements remembered at load that show now, outermost first, as short
// descriptions. Runs INSIDE the page.
function shownByScrolling() {
  const shown = window.__HIDDEN_AT_LOAD__.filter(
    (el) => el.isConnected && el.checkVisibility({ visibilityProperty: true }),
  );
  const outermost = shown.filter((el) => !shown.some((other) => other !== el && other.contains(el)));
  return outermost.map((el) => `<${el.tagName.toLowerCase()}> "${(el.textContent || '').trim().slice(0, 40)}"`);
}

const HYDRATION_ERROR = /Minified React error #(418|419|421|422|423|425)\b|hydrat/i;

// Head tags the document holds more than once after boot, as "meta robots x2".
// Runs INSIDE the page.
function repeatedHeadTags() {
  const counts = new Map();
  for (const tag of document.head.querySelectorAll('title, base, meta, link[rel="canonical"], link[data-page-head]')) {
    const name = tag.tagName.toLowerCase();
    const key =
      name === 'meta'
        ? ['name', 'property', 'http-equiv', 'charset'].map((a) => tag.getAttribute(a) && `${a}=${tag.getAttribute(a)}`)
        : name === 'link'
          ? [tag.getAttribute('rel'), tag.getAttribute('rel') === 'canonical' ? '' : tag.getAttribute('href')]
          : [];
    const id = [name, ...key.filter(Boolean)].join(' ');
    counts.set(id, (counts.get(id) || 0) + 1);
  }
  const repeated = [...counts].filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`);
  if (!counts.has('title')) repeated.push('no <title>');
  return repeated;
}

// Scrolls as a visitor would before or after boot, lets the frame render, and
// returns where the page is and how the bar looks there. Runs INSIDE the page.
async function scrollAndRead(top) {
  if (top !== null) window.scrollTo({ top, behavior: 'instant' });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const nav = document.querySelector('nav[data-vt-persist="navigation"]');
  return { y: window.scrollY, navBackground: nav && getComputedStyle(nav).backgroundColor };
}

const TRANSPARENT = 'rgba(0, 0, 0, 0)';

// Waits until the route has rendered client-side (the SEO component's ready
// flag; lazy route chunks load after the entry, and hydration of that boundary
// waits for them), then a moment longer for any retried boundary and for Lenis.
async function waitForBoot(page) {
  await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
  await new Promise((r) => setTimeout(r, 750));
}

// A new tab under one visitor profile, limited to this server. With
// `holdScripts` the app's scripts wait until releaseScripts() is called.
async function openTab(browser, profile, { holdScripts = false } = {}) {
  const page = await browser.newPage();
  let held = holdScripts ? [] : null;
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const { hostname, pathname } = new URL(request.url());
    if (hostname !== '127.0.0.1') request.abort('blockedbyclient');
    else if (held && /^\/assets\/.*\.js$/.test(pathname)) held.push(request);
    else request.continue();
  });
  await page.setViewport(profile.viewport);
  await page.emulateMediaFeatures([
    { name: 'prefers-color-scheme', value: profile.theme },
    { name: 'prefers-reduced-motion', value: profile.reducedMotion ? 'reduce' : 'no-preference' },
  ]);
  await page.evaluateOnNewDocument(
    (theme, consent) => {
      try {
        localStorage.setItem('tcg-theme', theme);
        if (consent) localStorage.setItem('tcg-analytics-consent', consent);
      } catch {
        // Storage can be unavailable; the profile then runs without it.
      }
    },
    profile.theme,
    profile.consent,
  );
  const releaseScripts = () => {
    const waiting = held ?? [];
    held = null;
    for (const request of waiting) request.continue();
  };
  return { page, releaseScripts };
}

// A reload mid-page comes back to the same place, as the browser restores it.
async function reloadKeepsPlace(browser, base, route, profile) {
  const { page } = await openTab(browser, profile);
  try {
    await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 30000 });
    await waitForBoot(page);
    const before = await page.evaluate(scrollAndRead, route === '/' ? HOME_RELOAD_SCROLL : RELOAD_SCROLL);
    if (before.y < EARLY_SCROLL) return [`the page is too short to check (scrolled to ${before.y})`];
    // The browser saves the position a moment after the last scroll.
    await new Promise((r) => setTimeout(r, 500));
    await page.reload({ waitUntil: 'load', timeout: 30000 });
    await waitForBoot(page);
    const after = await page.evaluate(scrollAndRead, null);
    return Math.abs(after.y - before.y) > SCROLL_TOLERANCE
      ? [`a reload at ${Math.round(before.y)}px came back at ${Math.round(after.y)}px`]
      : [];
  } catch (err) {
    return [`could not verify: ${err.message.split('\n')[0]}`];
  } finally {
    await page.close();
  }
}

// A visitor who scrolls before the scripts arrive keeps that place through the
// boot, under a bar that is legible the whole time.
async function earlyScrollSurvivesBoot(browser, base, route, profile) {
  const { page, releaseScripts } = await openTab(browser, profile, { holdScripts: true });
  const problems = [];
  try {
    // Module scripts hold back both DOMContentLoaded and load.
    const loaded = page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 30000 });
    loaded.catch(() => {}); // awaited below; an earlier failure is reported first
    await page.waitForFunction(
      (needed) => document.querySelector('main') && document.documentElement.scrollHeight > window.innerHeight + needed,
      { timeout: 15000 },
      EARLY_SCROLL,
    );
    const top = await page.evaluate(scrollAndRead, 0);
    const scrolled = await page.evaluate(scrollAndRead, EARLY_SCROLL);
    if (top.navBackground !== TRANSPARENT)
      problems.push(`before the scripts, the navigation bar at the top of the page is ${top.navBackground}`);
    if (scrolled.navBackground === TRANSPARENT)
      problems.push('before the scripts, the navigation bar stays transparent over the scrolled page');
    releaseScripts();
    await loaded;
    await waitForBoot(page);
    const after = await page.evaluate(scrollAndRead, null);
    if (Math.abs(after.y - scrolled.y) > SCROLL_TOLERANCE)
      problems.push(`scrolled to ${scrolled.y}px before the scripts, moved to ${Math.round(after.y)}px by the boot`);
  } catch (err) {
    problems.push(`could not verify: ${err.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
  return problems;
}

// `hydrates: false` for a visit main.tsx boots with createRoot: React replaces
// the saved markup there by design, so only the head tags are checked.
// `reach: true` adds the reachability check (see the file comment).
async function visit(browser, base, route, profile, { hydrates = true, reach = false } = {}) {
  const { page } = await openTab(browser, profile);
  const problems = [];
  try {
    await page.evaluateOnNewDocument(() => {
      // Count removals of #root's own children: hydration keeps them, a
      // client render of the whole root replaces them.
      window.__ROOT_CHILDREN_REMOVED__ = 0;
      new MutationObserver((mutations) => {
        for (const m of mutations) {
          if (m.target instanceof Element && m.target.id === 'root') {
            window.__ROOT_CHILDREN_REMOVED__ += [...m.removedNodes].filter((n) => n.nodeType === 1).length;
          }
        }
      }).observe(document, { childList: true, subtree: true });
    });
    const summarize = (text) => (VERBOSE ? text.slice(0, 4000) : text.split('\n')[0].slice(0, 300));
    page.on('pageerror', (err) => {
      if (HYDRATION_ERROR.test(err.message)) problems.push(summarize(err.message));
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error' && HYDRATION_ERROR.test(msg.text())) problems.push(summarize(msg.text()));
    });

    await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 30000 });
    await waitForBoot(page);

    const removed = await page.evaluate(() => window.__ROOT_CHILDREN_REMOVED__);
    if (hydrates && removed > 0) problems.push(`React replaced ${removed} server-rendered node(s) under #root`);
    const repeated = await page.evaluate(repeatedHeadTags);
    if (repeated.length) problems.push(`duplicate head tags: ${repeated.join(', ')}`);
    if (reach) {
      for (const name of REACHABLE_AT_LOAD[route] ?? []) {
        const reachable = await page.evaluate(
          (text) =>
            [...document.querySelectorAll('main a[href]')].some(
              (el) => el.textContent.trim() === text && el.checkVisibility({ visibilityProperty: true }),
            ),
          name,
        );
        if (!reachable) problems.push(`no visible link named ${name} in <main> at load`);
      }
      await page.evaluate(rememberHiddenInMain);
      await page.evaluate(scrollThroughPage);
      const shown = await page.evaluate(shownByScrolling);
      if (shown.length) {
        problems.push(
          `${shown.length} element(s) in <main> hidden at load showed only once scrolled to: ${shown.slice(0, 3).join(', ')}`,
        );
      }
    }
    if (!hydrates) {
      const title = await page.title();
      const stale = PAGE_NOT_FOUND_TITLE.test(title) !== (route === DEAD_LINK);
      if (stale) problems.push(`the tab title is "${title}"`);
    }
  } catch (err) {
    problems.push(`could not verify: ${err.message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
  return [...new Set(problems)];
}

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('[verify-hydration] dist/index.html not found. Run npm run build first.');
    process.exit(1);
  }
  const profiles = process.argv.includes('--all-profiles') ? ALL_PROFILES : PAIRWISE_PROFILES;
  const pages = prerenderedPages();
  const hydratable = pages.filter((p) => /<div id="root"[^>]*\bdata-ssr="hydrate"/.test(readFileSync(p.file, 'utf-8')));
  const snapshots = pages.filter((p) => !hydratable.includes(p));
  const mustHydrate = snapshots.filter((p) => !p.route.startsWith('/blog/'));
  if (mustHydrate.length) {
    console.error(
      `[verify-hydration] Kept as client snapshots, but these pages must hydrate: ${mustHydrate.map((p) => p.route).join(', ')}.` +
        ' The prerender log names the reason ("client snapshot kept for ...").',
    );
    process.exit(1);
  }

  console.log(
    `[verify-hydration] ${hydratable.length} hydratable page(s), ${profiles.length} visitor profile(s) each; ` +
      `${snapshots.length} client snapshot(s) checked for their head tags only`,
  );
  if (!hydratable.length) {
    console.error('[verify-hydration] No hydratable pages found. The prerender did not save any server markup.');
    process.exit(1);
  }

  const { default: puppeteer } = await import('puppeteer');
  const { server, port } = await startDistServer();
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const failures = [];
  // One phone and one desktop profile with motion allowed also scroll each page through.
  const reachProfiles = [PHONE, DESKTOP].map((viewport) =>
    profiles.find((p) => p.viewport === viewport && !p.reducedMotion),
  );
  try {
    for (const { route } of hydratable) {
      const visits = profiles.map((profile) => ({ url: route, profile, reach: reachProfiles.includes(profile) }));
      // The same file answers /x/ (directory form), and campaign links add
      // tracking parameters; main.tsx hydrates both.
      if (route !== '/') visits.push({ url: `${route}/`, profile: profiles[0] });
      visits.push({ url: `${route}?utm_source=verify-hydration`, profile: profiles[0] });
      // A query the page may read is not hydrated: createRoot, head tags only.
      visits.push({ url: `${route}?v=1`, profile: profiles[0], hydrates: false });
      for (const { url, profile, hydrates, reach } of visits) {
        const problems = await visit(browser, `http://127.0.0.1:${port}`, url, profile, { hydrates, reach });
        const label = url === route ? describe(profile) : `${describe(profile)} at ${url}`;
        if (problems.length) failures.push({ route, profile: label, problems });
      }
      const failed = failures.filter((f) => f.route === route).length;
      console.log(`  ${failed ? 'FAIL' : 'ok  '} ${route}${failed ? ` (${failed} profile(s))` : ''}`);
    }
    // The pages that always boot with createRoot: head tags only.
    for (const route of [...snapshots.map((p) => p.route), DEAD_LINK, APP_ROUTE_WITHOUT_FILE]) {
      const problems = await visit(browser, `http://127.0.0.1:${port}`, route, profiles[0], { hydrates: false });
      if (problems.length) failures.push({ route, profile: `${describe(profiles[0])}, createRoot`, problems });
      console.log(`  ${problems.length ? 'FAIL' : 'ok  '} ${route} (createRoot: head tags)`);
    }
    // The longest essay by file size stands for the posts: room to scroll.
    const [essay] = snapshots
      .filter((p) => p.route.startsWith('/blog/'))
      .sort((a, b) => statSync(b.file).size - statSync(a.file).size)
      .map((p) => p.route);
    const scrollChecks = [
      { name: 'reload keeps the place', routes: RELOAD_ROUTES, check: reloadKeepsPlace },
      { name: 'early scroll survives the boot', routes: EARLY_SCROLL_ROUTES, check: earlyScrollSurvivesBoot },
    ];
    for (const { name, routes, check } of scrollChecks) {
      for (const route of [...routes, ...(essay ? [essay] : [])]) {
        let failed = false;
        for (const profile of reachProfiles) {
          const problems = await check(browser, `http://127.0.0.1:${port}`, route, profile);
          if (problems.length) failures.push({ route, profile: `${describe(profile)}, ${name}`, problems });
          failed ||= problems.length > 0;
        }
        console.log(`  ${failed ? 'FAIL' : 'ok  '} ${route} (${name})`);
      }
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\n[verify-hydration] ${failures.length} failure(s):`);
    for (const f of failures) console.error(`  ${f.route} [${f.profile}]\n    ${f.problems.join('\n    ')}`);
    console.error(
      '\nA component renders something on the visitor first render that differs from the prerendered markup.' +
        ' Read browser-only state (matchMedia, storage, theme, WebGL, viewport) in an effect or through' +
        ' useSyncExternalStore with a getServerSnapshot. Build with NODE_ENV=development for the full diff.' +
        '\nDuplicate head tags: a component put a tag in <head> without PageHead, or the saved copy was not' +
        ' removed on a createRoot boot (src/utils/pageHead.ts).' +
        '\nHidden until scrolled to: a scroll reveal set visibility: hidden or display: none; animate opacity and' +
        ' translate instead (useScrollReveal, src/components/page/scrollReveal.ts).' +
        '\nMoved by a reload or by the boot: something scrolled the first page load (ScrollToTop.tsx keeps its place).' +
        '\nNavigation bar before the scripts: see "Navigation bar before hydration" in src/index.css.',
    );
    process.exit(1);
  }
  console.log(
    '[verify-hydration] Every hydratable page kept its server markup, no page repeats a head tag, nothing in <main> waits for a scroll to be reachable, and a boot leaves the scroll position alone.',
  );
}

main().catch((err) => {
  console.error('[verify-hydration] failed:', err);
  process.exit(1);
});
