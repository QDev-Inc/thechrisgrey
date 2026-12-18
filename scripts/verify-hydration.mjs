/* global window, document, MutationObserver, Element -- the visit() callbacks run inside the page. */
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
 * data-ssr="hydrate") are listed and skipped. Each page is also opened once
 * with a trailing slash and once with a tracking parameter, the two URL
 * variants main.tsx still hydrates.
 *
 * Every prerendered page outside /blog/<slug> must be hydratable: a page that
 * fell back to a client snapshot fails the run, since it would draw twice for
 * every visitor. Blog posts are client snapshots by design (their body is
 * fetched after the first render). Requests to any other host are blocked so
 * the result does not depend on outside services.
 *
 * Production React reports only structural and text mismatches. A differing
 * attribute (a class, an aria-* value) is reported by the development build
 * alone and never repaired, so CI runs this against both builds.
 *
 * Usage: node scripts/verify-hydration.mjs [--all-profiles] [--verbose]
 *   Default: six profiles per page, chosen so each pair of settings appears
 *   together at least once. --all-profiles runs all sixteen combinations.
 */
import { createServer } from 'http';
import { readFileSync, existsSync, statSync, readdirSync } from 'fs';
import { resolve, dirname, join, extname, relative, sep } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, '../dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
};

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

// The Cloudflare Pages lookup: /x -> x.html, then x/index.html, else 404.html.
function startServer() {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const candidates = urlPath === '/' ? ['index.html'] : [urlPath, `${urlPath}.html`, join(urlPath, 'index.html')];
      let file = null;
      for (const candidate of candidates) {
        const path = resolve(DIST, `.${sep}${candidate}`);
        if ((path === DIST || path.startsWith(DIST + sep)) && existsSync(path) && statSync(path).isFile()) {
          file = path;
          break;
        }
      }
      const status = file ? 200 : 404;
      file ??= join(DIST, '404.html');
      res.writeHead(status, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
      res.end(readFileSync(file));
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => resolveServer({ server, port: server.address().port }));
  });
}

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

const HYDRATION_ERROR = /Minified React error #(418|419|421|422|423|425)\b|hydrat/i;

async function visit(browser, base, route, profile) {
  const page = await browser.newPage();
  const problems = [];
  try {
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (new URL(request.url()).hostname === '127.0.0.1') request.continue();
      else request.abort('blockedbyclient');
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
      },
      profile.theme,
      profile.consent,
    );
    const summarize = (text) => (VERBOSE ? text.slice(0, 4000) : text.split('\n')[0].slice(0, 300));
    page.on('pageerror', (err) => {
      if (HYDRATION_ERROR.test(err.message)) problems.push(summarize(err.message));
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error' && HYDRATION_ERROR.test(msg.text())) problems.push(summarize(msg.text()));
    });

    await page.goto(`${base}${route}`, { waitUntil: 'load', timeout: 30000 });
    // Lazy route chunks load after the entry, and hydration of that boundary
    // waits for them. Wait until the route has rendered client-side (the SEO
    // component's ready flag), then a moment longer for any retried boundary.
    await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
    await new Promise((r) => setTimeout(r, 750));

    const removed = await page.evaluate(() => window.__ROOT_CHILDREN_REMOVED__);
    if (removed > 0) problems.push(`React replaced ${removed} server-rendered node(s) under #root`);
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
      `${snapshots.length} client snapshot(s) skipped${snapshots.length ? `: ${snapshots.map((p) => p.route).join(', ')}` : ''}`,
  );
  if (!hydratable.length) {
    console.error('[verify-hydration] No hydratable pages found. The prerender did not save any server markup.');
    process.exit(1);
  }

  const { default: puppeteer } = await import('puppeteer');
  const { server, port } = await startServer();
  const browser = await puppeteer.launch({ headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const failures = [];
  try {
    for (const { route } of hydratable) {
      const visits = profiles.map((profile) => ({ url: route, profile }));
      // The same file answers /x/ (directory form), and campaign links add
      // tracking parameters; main.tsx hydrates both.
      if (route !== '/') visits.push({ url: `${route}/`, profile: profiles[0] });
      visits.push({ url: `${route}?utm_source=verify-hydration`, profile: profiles[0] });
      for (const { url, profile } of visits) {
        const problems = await visit(browser, `http://127.0.0.1:${port}`, url, profile);
        const label = url === route ? describe(profile) : `${describe(profile)} at ${url}`;
        if (problems.length) failures.push({ route, profile: label, problems });
      }
      const failed = failures.filter((f) => f.route === route).length;
      console.log(`  ${failed ? 'FAIL' : 'ok  '} ${route}${failed ? ` (${failed} profile(s))` : ''}`);
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length) {
    console.error(`\n[verify-hydration] ${failures.length} hydration failure(s):`);
    for (const f of failures) console.error(`  ${f.route} [${f.profile}]\n    ${f.problems.join('\n    ')}`);
    console.error(
      '\nA component renders something on the visitor first render that differs from the prerendered markup.' +
        ' Read browser-only state (matchMedia, storage, theme, WebGL, viewport) in an effect or through' +
        ' useSyncExternalStore with a getServerSnapshot. Build with NODE_ENV=development for the full diff.',
    );
    process.exit(1);
  }
  console.log('[verify-hydration] Every hydratable page kept its server markup.');
}

main().catch((err) => {
  console.error('[verify-hydration] failed:', err);
  process.exit(1);
});
