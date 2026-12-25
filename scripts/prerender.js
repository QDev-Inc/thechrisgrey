/* global window, document -- swapInStaticMarkup, embedPostData and the other in-page helpers run inside the crawled page (page.evaluate). */
/**
 * Build-time prerender (Recommendation 3 Part B).
 *
 * Runs AFTER `vite build`, BEFORE generate-sitemap. Serves dist/ over a tiny
 * local http server, opens each static route + blog slug headless with
 * ?prerender=1, waits for the Helmet-ready signal (window.__PRERENDER_READY__,
 * set in src/main.tsx — NOT network idle, because WebGL/GSAP never go idle),
 * serializes the DOM, and writes dist/<route>/index.html. Crawlers / social
 * scrapers / LLMs then get per-route <title>, OG tags, and JSON-LD without
 * executing JS.
 *
 * #1 SAFETY CONSTRAINT: this step is strictly NON-FATAL. ANY failure
 * (puppeteer not installed, Chromium launch failure, Sanity unreachable, a
 * route timeout, one bad route) logs a warning and the process STILL exits 0,
 * so a broken prerender degrades to plain CSR instead of breaking the
 * "&&"-chained build / the Amplify deploy. puppeteer is imported dynamically
 * INSIDE the try so a missing dependency degrades gracefully rather than
 * crashing at module load.
 *
 * Route set is the SAME source as scripts/generate-sitemap.js (DRY): it imports
 * STATIC_ROUTES and BLOG_SLUGS_QUERY from there so the crawl never drifts from
 * the sitemap.
 */
import { createServer } from 'http';
import { createReadStream, readFileSync, existsSync, mkdirSync, writeFileSync, statSync, realpathSync } from 'fs';
import { resolve, dirname, join, extname, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { STATIC_ROUTES, BLOG_SLUGS_QUERY } from './generate-sitemap.js';
import { createBuildClient } from './lib/sanity-build-client.js';
import { EMAIL_OFF_CLOSE, EMAIL_OFF_OPEN, fenceRootFromEmailObfuscation } from './lib/email-off-fence.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, '../dist');

// Sanity: the shared build-time config, so this crawl can never read a
// different project/dataset than the sitemap it derives its route set from.
const client = createBuildClient();

async function fetchBlogRoutes() {
  // BLOG_SLUGS_QUERY is shared with generate-sitemap.js; we only read .slug.
  const posts = await client.fetch(BLOG_SLUGS_QUERY);
  return posts.map((p) => `/blog/${p.slug}`);
}

// --- Tiny static file server over dist/ --------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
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

// `shellHtml` is the PRISTINE raw SPA shell captured by the caller BEFORE the
// crawl writes any route (see crawl()). It is served for every SPA-shell
// response so the served shell never carries another route's metadata.
function startServer(shellHtml) {
  return new Promise((resolveServer, rejectServer) => {
    const server = createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      const filePath = resolve(DIST, `.${urlPath}`);
      // Serve a real on-disk asset ONLY when the request maps to an existing
      // FILE with an extension inside dist/ (js/css/img/glb/etc.). Everything
      // else — extensionless routes, directories, missing paths, and any
      // `..%2f` traversal attempt that escapes dist/ — falls through to the
      // pristine SPA shell below. Input is local-only/trusted (only this
      // build's puppeteer hits 127.0.0.1); the dist/ clamp is defensive.
      const isSafe = filePath === DIST || filePath.startsWith(DIST + sep);
      if (isSafe && extname(filePath) && existsSync(filePath) && statSync(filePath).isFile()) {
        res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
        createReadStream(filePath).pipe(res);
        return;
      }
      // SPA shell: ALWAYS the in-memory pristine shell — NEVER re-read
      // dist/index.html from disk. The '/' route's prerender output IS
      // dist/index.html, so once it's crawled, reading the shell from disk
      // would serve Home's <title>/<link rel=canonical>/og tags to every
      // route crawled afterwards, producing duplicate, conflicting canonical
      // and Open Graph tags on every other page.
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(shellHtml);
    });
    server.on('error', rejectServer);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolveServer({ server, port });
    });
  });
}

// Map a route to the dist file(s) that hold its prerendered HTML. We write TWO
// artifacts per route (except '/'), the SAME serialized DOM to both:
//
//   /blog       -> dist/blog.html        (FILE form)
//   /blog       -> dist/blog/index.html  (DIRECTORY form)
//   /blog/slug  -> dist/blog/slug.html   +  dist/blog/slug/index.html
//
// WHY BOTH — Amplify Hosting's documented static-file resolution
// (https://docs.aws.amazon.com/amplify/latest/userguide/redirect-rewrite-examples.html
//  → "Trailing slashes and clean URLs"):
//   * Request `/blog` when `blog.html` EXISTS       -> serves blog.html, the URL
//     stays `/blog`, status 200, NO redirect.
//   * Request `/blog` when ONLY `blog/index.html`   -> Amplify appends a trailing
//     slash and 301-redirects `/blog` -> `/blog/`.
//
// The directory-only form (what this script wrote before) meant the bare `/blog`
// — the EXACT URL in the sitemap, in `<link rel=canonical>`, and in every in-app
// link — 301-redirected to `/blog/`. Google Search Console flagged those bare
// URLs (sitemap + self-canonical pointing at a URL that redirects is a
// conflicting signal) and indexing decayed: the prerendered routes surfaced as
// "Not found (404)" / "Page with redirect" instead of indexing cleanly. Writing
// the FILE form makes the canonical `/blog` return 200 directly and
// self-referentially (no redirect). We ALSO keep the DIRECTORY form so any
// `/blog/` URL Google already indexed under the old behavior keeps returning 200
// (its canonical -> `/blog` consolidates it) rather than turning into a fresh
// 404. '/' is special — it is only ever dist/index.html.
function outPathsFor(route) {
  if (route === '/') return [join(DIST, 'index.html')];
  const rel = route.replace(/^\//, '');
  return [join(DIST, `${rel}.html`), join(DIST, rel, 'index.html')];
}

// SEO.tsx emits `<meta name="robots" content="noindex, nofollow">` (name before
// content) and BlogPost only asks for it on its "Article Not Found" / error
// path. Matching the whole tag rather than the bare word keeps a post that
// *discusses* noindex in its prose from tripping the guard in crawl().
const NOINDEX_ROBOTS_META = /<meta[^>]*\bname="robots"[^>]*\bcontent="noindex/i;

// --- Sanity CORS proxy via request interception ------------------------------
//
// WHY: BlogPost (and podcast pages) do a CLIENT-SIDE Sanity fetch from the
// headless browser. That browser's origin is http://127.0.0.1:<random-port>,
// which is NOT on Sanity's CORS allowlist (only thechrisgrey.com is), so the
// browser XHR is blocked by CORS ("No 'Access-Control-Allow-Origin' header is
// present on the requested resource" -> net::ERR_FAILED). The fetch rejects,
// BlogPost renders its error boundary, and the prerendered <title> becomes
// "Error Loading Article" instead of the real article title.
//
// FIX: We can't add the random ephemeral port to Sanity's allowlist, and we
// must not touch Sanity project settings. Instead we intercept every request
// the page makes; for requests to a Sanity host we re-issue the SAME request
// from Node (which has NO CORS — it's not a browser) and fulfill the browser
// request with that response plus a permissive Access-Control-Allow-Origin so
// the browser's CORS check passes. Matches BOTH Sanity projects (blog k5950b3w
// + podcast uaxzdsfa) by domain, never a hardcoded project id. All other
// requests pass through untouched. Every failure path is swallowed so a broken
// proxy attempt degrades to a normal (CORS-failing) request rather than
// crashing the crawl — the script stays strictly non-fatal (always exits 0).
function isSanityUrl(url) {
  try {
    const { hostname } = new URL(url);
    // Covers apicdn.sanity.io, api.sanity.io, <project>.apicdn.sanity.io,
    // cdn.sanity.io, etc. — any host under the sanity.io apex.
    return hostname === 'sanity.io' || hostname.endsWith('.sanity.io');
  } catch {
    return false;
  }
}

// Hop-by-hop / forbidden response headers Chrome's Fetch.fulfillRequest will
// reject or that don't make sense to replay (encoding handled by node fetch).
const STRIPPED_RESPONSE_HEADERS = new Set([
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
]);

async function proxySanityRequest(interceptedRequest) {
  const url = interceptedRequest.url();
  // Replay the request server-side with Node fetch (no CORS in Node).
  const method = interceptedRequest.method();
  const reqHeaders = { ...interceptedRequest.headers() };
  // Drop browser-set headers that don't belong on a server-side fetch and would
  // either be rejected or trigger an unwanted CORS preflight semantics on Node.
  delete reqHeaders.host;
  delete reqHeaders.origin;
  delete reqHeaders.referer;
  delete reqHeaders['content-length'];

  const init = { method, headers: reqHeaders };
  if (method !== 'GET' && method !== 'HEAD') {
    const postData = interceptedRequest.postData();
    if (postData != null) init.body = postData;
  }

  const upstream = await fetch(url, init);
  const bodyBuf = Buffer.from(await upstream.arrayBuffer());

  const headers = {};
  upstream.headers.forEach((value, key) => {
    if (!STRIPPED_RESPONSE_HEADERS.has(key.toLowerCase())) headers[key] = value;
  });
  // Permissive CORS so the browser's same-origin/CORS check passes for the
  // 127.0.0.1:<port> origin. Local-only build context; not shipped to prod.
  headers['access-control-allow-origin'] = '*';
  headers['access-control-allow-methods'] = 'GET,POST,OPTIONS';
  headers['access-control-allow-headers'] = '*';

  await interceptedRequest.respond({
    status: upstream.status,
    headers,
    contentType: upstream.headers.get('content-type') || undefined,
    body: bodyBuf,
  });
}

// Wire request interception on a page so Sanity requests are proxied through
// Node and everything else continues normally. Errors are isolated per-request.
async function attachSanityProxy(page) {
  await page.setRequestInterception(true);
  page.on('request', (interceptedRequest) => {
    // Guard against the (rare) case a handler already resolved this request.
    if (interceptedRequest.isInterceptResolutionHandled?.()) return;

    if (!isSanityUrl(interceptedRequest.url())) {
      interceptedRequest.continue().catch(() => {});
      return;
    }

    // CORS preflight: answer OPTIONS locally so the browser proceeds to the
    // real request (which we then proxy below).
    if (interceptedRequest.method() === 'OPTIONS') {
      interceptedRequest
        .respond({
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'GET,POST,OPTIONS',
            'access-control-allow-headers': '*',
            'access-control-max-age': '600',
          },
        })
        .catch(() => {});
      return;
    }

    proxySanityRequest(interceptedRequest).catch((proxyErr) => {
      // Proxy failed — fall back to a normal request so the crawl never crashes.
      // (Normal request will likely CORS-fail, but that is non-fatal: the route
      // degrades to the error state rather than aborting the whole build.)
      console.warn(
        `  [prerender] WARN Sanity proxy failed for ${interceptedRequest.url().slice(0, 80)}...: ${proxyErr && proxyErr.message}`,
      );
      interceptedRequest.continue().catch(() => {});
    });
  });
}

// --- Hydratable markup -------------------------------------------------------
//
// The crawl's DOM snapshot is a client render serialized as HTML. React cannot
// hydrate that: it lacks the Suspense boundary and text-separator comments a
// server render carries, so src/main.tsx used to discard it with createRoot and
// draw the page again. That second draw is what Lighthouse and Chrome counted as
// the largest paint, about a second after the prerendered text had already
// appeared.
//
// So, once the client render is ready, the page renders the same app again with
// react-dom/server (window.__PRERENDER_STATIC_MARKUP__, a prerender-only chunk;
// see src/main.tsx) and the crawl swaps that markup into #root, marked
// data-ssr="hydrate" (and data-ssr-path, the route) so the visitor's browser
// hydrates it instead. A server render is the FIRST render: no effects, no
// fetches. A route whose static render is missing any heading of the client
// render, or more than a sliver of its main-content words (content that only
// arrives after a fetch, like a blog post body or the podcast guest list),
// keeps the client snapshot and boots with createRoot as before, so no crawler
// ever loses content to this step.
//
// React emits the hoistable head tags it renders (<title>, <meta>, <link>,
// <base>) as a preamble ahead of the first body element. The live <head> holds
// them already from the client render, so they are lifted out of the body: a
// tag the head lacks is moved there, a duplicate is dropped, and the head's own
// <title> always wins.
//
// Runs INSIDE the page (page.evaluate), so it must stay self-contained.
async function swapInStaticMarkup({ route, maxMissingWordShare }) {
  const render = window.__PRERENDER_STATIC_MARKUP__;
  if (typeof render !== 'function') return { swapped: false, reason: 'no static renderer on the page' };
  const root = document.getElementById('root');
  // Compare against the client render as it stood at the ready signal. A fetch
  // that lands during the static render below must not decide the outcome.
  const clientRender = root.cloneNode(true);
  const template = document.createElement('template');
  try {
    template.innerHTML = await render();
  } catch (err) {
    return {
      swapped: false,
      reason: `static render failed: ${String(err && err.message ? err.message : err).slice(0, 200)}`,
    };
  }
  const markup = template.content;

  const normalize = (text) => (text || '').replace(/\s+/g, ' ').trim();
  const headings = (scope) => [...scope.querySelectorAll('h1, h2, h3')].map((h) => normalize(h.textContent));
  const staticHeadings = new Set(headings(markup));
  const lostHeading = headings(clientRender).find((heading) => heading && !staticHeadings.has(heading));
  if (lostHeading !== undefined) {
    return { swapped: false, reason: `static render lacks the heading "${lostHeading.slice(0, 60)}"` };
  }

  // Words of the client render's <main> that the static render does not have,
  // counted with repeats, as a share of the client render's words.
  const words = (scope) => normalize(scope.querySelector('main')?.textContent).split(' ').filter(Boolean);
  const staticWords = new Map();
  for (const word of words(markup)) staticWords.set(word, (staticWords.get(word) || 0) + 1);
  const clientWords = words(clientRender);
  let missing = 0;
  for (const word of clientWords) {
    const left = staticWords.get(word) || 0;
    if (left > 0) staticWords.set(word, left - 1);
    else missing += 1;
  }
  if (missing > clientWords.length * maxMissingWordShare) {
    return {
      swapped: false,
      reason: `static render lacks ${missing} of the client render's ${clientWords.length} main-content words`,
    };
  }

  const HOISTABLE = new Set(['TITLE', 'META', 'LINK', 'BASE']);
  const moved = [];
  while (
    markup.firstElementChild &&
    markup.firstChild === markup.firstElementChild &&
    HOISTABLE.has(markup.firstElementChild.tagName)
  ) {
    const tag = markup.firstElementChild;
    const inHead =
      tag.tagName === 'TITLE'
        ? document.head.querySelector('title')
        : [...document.head.children].find((existing) => existing.isEqualNode(tag));
    if (inHead) tag.remove();
    else {
      document.head.appendChild(tag);
      moved.push(tag.outerHTML.slice(0, 80));
    }
  }

  root.replaceChildren(markup);
  root.setAttribute('data-ssr', 'hydrate');
  root.setAttribute('data-ssr-path', route);
  return { swapped: true, moved };
}

// --- Embedded blog post ------------------------------------------------------
//
// A blog post keeps its client snapshot (its article arrives by fetch, so the
// static render above lacks it) and boots with createRoot. Without the post in
// hand, React's first commit drew the loading skeleton over the article the
// reader was already looking at. So BlogPost leaves the post it fetched on
// window.__PRERENDER_POST_DATA__ (crawl only; src/sanity/embeddedPost.ts owns
// the format and the escaping), and this writes it after #root as
//
//   <script type="application/json" id="__post-data" data-slug="...">{...}</script>
//
// which BlogPost's first render reads back. Never executed, so the CSP does not
// apply. Script text is serialized verbatim, so the JSON must arrive with every
// `<`, `>` and `&` escaped; anything else is refused rather than written.
//
// The block's id: POST_DATA_ID in src/sanity/embeddedPost.ts (the page reports
// it as data.id; email-off-fence.test.mjs holds the two together). The email_off
// fence below takes the block in with #root.
const POST_DATA_BLOCK_ID = '__post-data';

// Runs INSIDE the page (page.evaluate), so it must stay self-contained.
function embedPostData({ route }) {
  const data = window.__PRERENDER_POST_DATA__;
  if (!data) return { embedded: false, reason: 'the page exposed no post' };
  if (`/blog/${data.slug}` !== route) return { embedded: false, reason: `the page exposed /blog/${data.slug}` };
  if (typeof data.json !== 'string' || /[<>&]/.test(data.json)) {
    return { embedded: false, reason: 'the post JSON is not escaped for a <script> element' };
  }
  if (!/^[_a-z][_a-z0-9-]*$/.test(data.id || ''))
    return { embedded: false, reason: 'the block id is not a plain name' };
  // Replace an earlier block only; never remove some other element that has the id.
  const previous = document.getElementById(data.id);
  if (previous?.tagName === 'SCRIPT' && previous.type === 'application/json') previous.remove();
  const block = document.createElement('script');
  block.type = 'application/json';
  block.id = data.id;
  block.dataset.slug = data.slug;
  block.textContent = data.json;
  document.body.appendChild(block);
  return { embedded: true, bytes: data.json.length };
}

// --- Email addresses stay readable -------------------------------------------
//
// Cloudflare's Scrape Shield "Email Address Obfuscation" rewrites every address
// it finds in served HTML into `[email protected]` and a /cdn-cgi/l/email-protection
// link, decoded only by a script it injects. An agent that reads the HTML (curl,
// a fetch tool, a crawler that runs no JavaScript) then never sees the addresses
// a human reads on /contact, /links and /privacy. The zone setting should be off
// (owner, Cloudflare dashboard); this keeps the addresses readable even if it is
// switched back on. Cloudflare leaves alone anything between the comments
//
//   <!--email_off--> ... <!--/email_off-->
//
// so the crawl puts them around #root, as its siblings, with a blog post's
// embedded data block (which repeats the article) moved in right after it,
// inside the pair. They sit OUTSIDE #root, so neither hydrateRoot nor
// createRoot ever meets them, and the edge rewrite no longer makes the served markup differ from what React renders. The deploy's
// smoke test fails if a live page still carries the rewrite, and
// validate-prerender-seo.mjs reports a saved page without the fence. The
// helpers live in scripts/lib/email-off-fence.js.
/** Fences #root (see above) and checks the result; warns rather than drop a page over it. */
async function fenceEmailAddresses(page, label) {
  const problem = await page.evaluate(fenceRootFromEmailObfuscation, {
    open: EMAIL_OFF_OPEN,
    close: EMAIL_OFF_CLOSE,
    // The embedded post (see embedPostData) repeats the article's text, so it
    // sits inside the fence too.
    trailingIds: [POST_DATA_BLOCK_ID],
  });
  if (problem) console.warn(`  [prerender] WARN no email_off fence for ${label}: ${problem}`);
}

// --- The 404 page ------------------------------------------------------------
//
// Cloudflare Pages serves dist/404.html, with an HTTP 404, for every path that
// has no file. As the bare shell it showed a dead link a blank page and a
// spinner until the app's JavaScript arrived. So the crawl renders the NotFound
// page too, at NOT_FOUND_SENTINEL (a path no route matches), and saves its
// client snapshot: the poster, its <title> and its noindex robots meta.
//
// The snapshot is not marked data-ssr="hydrate" (only swapInStaticMarkup marks
// markup), so a visitor's browser boots it with createRoot, never hydration:
// the markup was rendered at the sentinel, not at the visitor's path, and
// NotFound names the path it is shown at. NotFound leaves that path out of the
// crawl's render, src/routes.ts pageImporterForPath sends main.tsx to preload
// the NotFound chunk for an unmatched path, and React's first commit draws the
// page over its own snapshot, now with the dead link's path.
//
// The host serves the same file for paths the app does route, though: /admin
// (never prerendered), a blog post published or made live after the last build,
// and a post whose crawl failed. The poster must not show there. So the
// snapshot's top-level nodes carry data-not-found-snapshot, and a
// <meta name="tcg-app-routes"> ahead of theme-init.js holds the pattern of every
// path the app routes (appRoutePatternSource in src/routes.ts, read from the
// page). On a path it matches, theme-init.js sets html.app-route before first
// paint, and the CSS hides the snapshot ("Prerendered 404 snapshot" in
// src/index.css): that page opens on the bare shell, as before the 404 was
// prerendered, until React's first commit replaces the snapshot.
export const NOT_FOUND_SENTINEL = '/404';
export const APP_ROUTES_META = 'tcg-app-routes';
export const NOT_FOUND_SNAPSHOT_ATTRIBUTE = 'data-not-found-snapshot';

// Runs INSIDE the page (page.evaluate), so it must stay self-contained.
function markNotFoundSnapshot({ metaName, attribute }) {
  const pattern = window.__PRERENDER_APP_ROUTES__;
  if (typeof pattern !== 'string' || pattern.length === 0) return 'the page exposed no app route pattern';
  try {
    new RegExp(pattern, 'i');
  } catch {
    return 'the app route pattern is not a regular expression';
  }
  const init = document.querySelector('script[src="/theme-init.js"]');
  if (!init) return 'the page has no theme-init.js script to read the pattern';
  document.querySelector(`meta[name="${metaName}"]`)?.remove();
  const meta = document.createElement('meta');
  meta.name = metaName;
  meta.content = pattern;
  init.before(meta);
  const root = document.getElementById('root');
  if (!root || root.children.length === 0) return 'the page rendered nothing in #root';
  for (const child of root.children) child.setAttribute(attribute, '');
  return null;
}

async function prerenderNotFound(browser, base) {
  const page = await browser.newPage();
  try {
    page.setDefaultTimeout(30000);
    await page.goto(`${base}${NOT_FOUND_SENTINEL}?prerender=1`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
    const markProblem = await page.evaluate(markNotFoundSnapshot, {
      metaName: APP_ROUTES_META,
      attribute: NOT_FOUND_SNAPSHOT_ATTRIBUTE,
    });
    if (markProblem) throw new Error(markProblem);
    await fenceEmailAddresses(page, NOT_FOUND_SENTINEL);
    const html = await page.content();
    const problem = notFoundSnapshotProblem(html);
    if (problem) throw new Error(problem);
    writeFileSync(join(DIST, '404.html'), html, 'utf-8');
    console.log(`  [prerender] ok (404) ${NOT_FOUND_SENTINEL} -> dist/404.html`);
  } finally {
    await page.close();
  }
}

/**
 * Why a 404 snapshot must not ship, or null when it may: it needs the page's
 * heading and noindex meta, markup a visitor's browser will not try to
 * hydrate, and what theme-init.js needs to hide it on a path the app routes.
 */
export function notFoundSnapshotProblem(html) {
  if (!NOINDEX_ROBOTS_META.test(html)) return 'the snapshot has no robots noindex meta';
  if (!/<h1[\s>]/i.test(html)) return 'the snapshot has no <h1>';
  if (/<div id="root"[^>]*\bdata-ssr=/.test(html)) return 'the snapshot is marked for hydration';
  // theme-init.js reads the pattern before first paint, so the meta must come first.
  const meta = html.search(new RegExp(`<meta[^>]*\\bname="${APP_ROUTES_META}"[^>]*\\bcontent="[^"]+"`));
  const init = html.indexOf('<script src="/theme-init.js"');
  if (meta === -1) return `the snapshot has no ${APP_ROUTES_META} meta, so it would show on pages the app routes`;
  if (init === -1 || meta > init) return `the ${APP_ROUTES_META} meta must come before theme-init.js`;
  if (!new RegExp(`<div id="root"[^>]*>\\s*<[a-z][^>]*\\b${NOT_FOUND_SNAPSHOT_ATTRIBUTE}\\b`, 'i').test(html)) {
    return `the snapshot's nodes are not marked ${NOT_FOUND_SNAPSHOT_ATTRIBUTE}, so it would show on pages the app routes`;
  }
  return null;
}

// Share of the client render's main-content words the static render may lack
// before the route keeps its client snapshot (see swapInStaticMarkup). Room for
// a responsive variant that words a label differently, not for missing content.
const MAX_MISSING_WORD_SHARE = 0.01;

// --- The homepage's scripts, named on every other page ------------------------
//
// Home is a chunk of its own, and the wordmark on every page leads to it. Its
// files are listed in a meta tag so src/utils/warmHome.ts can download them once
// the page is idle. A meta tag, not a <link>: nothing here may compete with the
// page's own boot.

export const HOME_SCRIPTS_META = 'tcg-home-scripts';

function modulePreloads(html) {
  const tags = (html.match(/<link\b[^>]*>/gi) ?? []).filter((tag) => /\brel="modulepreload"/i.test(tag));
  return tags.map((tag) => tag.match(/\bhref="([^"]+)"/i)?.[1]).filter(Boolean);
}

/** The page's HTML with the homepage's scripts it does not load itself named in its <head>. */
export function withHomeScripts(html, homeHtml) {
  const own = new Set(modulePreloads(html));
  const missing = modulePreloads(homeHtml).filter((href) => !own.has(href));
  if (missing.length === 0) return html;
  return html.replace('</head>', () => `<meta name="${HOME_SCRIPTS_META}" content="${missing.join(' ')}"></head>`);
}

/** Runs after the crawl, once dist/index.html names Home's chunk. */
function writeHomeScripts(files) {
  const homeHtml = readFileSync(join(DIST, 'index.html'), 'utf-8');
  for (const file of files) {
    writeFileSync(file, withHomeScripts(readFileSync(file, 'utf-8'), homeHtml), 'utf-8');
  }
}

async function crawl() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.warn('[prerender] dist/index.html not found — skipping prerender (run vite build first).');
    return;
  }

  // Dynamic import INSIDE the guarded path so a missing puppeteer dependency
  // degrades gracefully (warn + CSR) instead of crashing at module load.
  const { default: puppeteer } = await import('puppeteer');

  console.log('[prerender] Prerendering routes...');
  const blogRoutes = await fetchBlogRoutes();
  // /chat is prerendered ONLY so its served HTML carries the noindex robots
  // meta (VAL-SEO-010, VAL-AEO-008) without inheriting Home's index, follow
  // meta from the SPA shell. It is intentionally NOT in STATIC_ROUTES (so the
  // sitemap and validate-prerender-seo gate do not include it) — it is an app
  // shell, not indexable content.
  //
  // /blueprint is linked from the homepage and the About menu but is noIndex
  // while it is waitlist-only. Without a file of its own, Cloudflare Pages
  // answered it with 404.html and an HTTP 404 before the app drew the
  // waitlist, so crawlers saw a broken internal link. Prerendering it serves
  // the waitlist with a 200 and its noindex robots meta, still outside the
  // sitemap. The server render resolves the feature flag from the build
  // (useFeatureFlag's server snapshot), so a visitor whose flag is on
  // (override or remote rollout) hydrates the waitlist and then switches to
  // the full generator without a mismatch.
  const PRERENDER_ONLY_ROUTES = ['/chat', '/newsletter/confirm', '/blueprint'];
  const routes = [...STATIC_ROUTES, ...PRERENDER_ONLY_ROUTES, ...blogRoutes];
  console.log(
    `[prerender] Routes to prerender: ${routes.length} (${STATIC_ROUTES.length} static + ${PRERENDER_ONLY_ROUTES.length} app-shell + ${blogRoutes.length} blog)`,
  );

  // Snapshot the pristine SPA shell NOW, before the loop writes any route. The
  // '/' route's prerender output overwrites dist/index.html with Home's
  // metadata, so the shell MUST be captured up front and served from memory —
  // otherwise every route crawled after '/' inherits Home's <title>/canonical/og.
  const shellHtml = readFileSync(join(DIST, 'index.html'), 'utf-8');
  // Cloudflare Pages answers every unknown path with 404.html. Start it as the
  // bare shell, never a copy of dist/index.html (Home's markup once '/' is
  // written); prerenderNotFound() below replaces it with the NotFound page.
  writeFileSync(join(DIST, '404.html'), shellHtml, 'utf-8');

  const { server, port } = await startServer(shellHtml);
  const base = `http://127.0.0.1:${port}`;

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu'],
  });

  // Routes whose prerender failure silently degrades SEO/social cards to a CSR
  // shell (no per-page <title>/canonical/og). Tracked separately so an opt-in
  // CHECK_PRERENDER_CRITICAL_ROUTES / STRICT_PRERENDER run can make that otherwise
  // invisible degradation loud. Default: Home only.
  const CRITICAL_ROUTES = ['/'];

  let ok = 0;
  let failed = 0;
  let hydratable = 0;
  const skippedCritical = [];
  const written = [];
  try {
    for (const route of routes) {
      // One bad route must never abort the whole crawl — isolate each.
      try {
        const page = await browser.newPage();
        page.setDefaultTimeout(30000);
        // Proxy client-side Sanity fetches through Node to bypass the browser
        // CORS block on the 127.0.0.1:<port> origin (see attachSanityProxy).
        await attachSanityProxy(page);
        try {
          const url = `${base}${route}${route.includes('?') ? '&' : '?'}prerender=1`;
          // domcontentloaded only — we do NOT wait for network idle (3D never idles).
          await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
          // Wait for React commit + react-helmet-async flush (deterministic signal).
          await page.waitForFunction('window.__PRERENDER_READY__ === true', { timeout: 15000 });
          const swap = await page.evaluate(swapInStaticMarkup, { route, maxMissingWordShare: MAX_MISSING_WORD_SHARE });
          if (swap.swapped) hydratable += 1;
          else console.warn(`  [prerender] client snapshot kept for ${route} (boots with createRoot): ${swap.reason}`);
          for (const tag of swap.moved || []) console.log(`  [prerender] moved ${tag} into <head> for ${route}`);
          if (route.startsWith('/blog/')) {
            const embed = await page.evaluate(embedPostData, { route });
            if (embed.embedded) console.log(`  [prerender] embedded the post (${embed.bytes} bytes) for ${route}`);
            else
              console.warn(
                `  [prerender] no embedded post for ${route} (first paint shows the skeleton): ${embed.reason}`,
              );
          }
          await fenceEmailAddresses(page, route);
          const html = await page.content();
          // A blog slug is never legitimately noindex, so this snapshot is the
          // degraded "Article Not Found" shell rather than the post — the Sanity
          // fetch failed inside the headless browser. Throw into the catch below
          // so the route is counted failed and NO file is written: a CSR
          // fallback still renders the real article, whereas a prerendered
          // noindex page is what a crawler would cache.
          if (route.startsWith('/blog/') && NOINDEX_ROBOTS_META.test(html)) {
            throw new Error('prerendered snapshot carries a robots noindex meta (degraded BlogPost render)');
          }
          // Write the file form AND the directory form (see outPathsFor) so the
          // canonical bare URL returns 200 directly while the trailing-slash URL
          // keeps resolving — no 301 on the URL that crawlers actually index.
          const outFiles = outPathsFor(route);
          for (const outFile of outFiles) {
            mkdirSync(dirname(outFile), { recursive: true });
            writeFileSync(outFile, html, 'utf-8');
            if (route !== '/') written.push(outFile);
          }
          ok += 1;
          console.log(`  [prerender] ok ${route} -> ${outFiles.map((f) => f.replace(DIST, 'dist')).join(' , ')}`);
        } finally {
          await page.close();
        }
      } catch (routeErr) {
        failed += 1;
        if (CRITICAL_ROUTES.includes(route)) skippedCritical.push(route);
        console.warn(`  [prerender] WARN skipped ${route}: ${routeErr && routeErr.message}`);
      }
    }
    try {
      await prerenderNotFound(browser, base);
    } catch (notFoundErr) {
      console.warn(
        `  [prerender] WARN dist/404.html stays the bare shell (a dead link shows the spinner first): ${
          notFoundErr && notFoundErr.message
        }`,
      );
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (!skippedCritical.includes('/')) writeHomeScripts([...written, join(DIST, '404.html')]);

  console.log(
    `[prerender] Done: ${ok} prerendered (${hydratable} hydratable), ${failed} skipped (of ${routes.length}).`,
  );

  // Opt-in visibility: surface degraded CRITICAL routes prominently. Off by
  // default so normal-build output is unchanged; never fatal here (main() owns
  // the STRICT exit decision so the non-fatal default is preserved).
  const checkCritical =
    process.env.CHECK_PRERENDER_CRITICAL_ROUTES === 'true' || process.env.STRICT_PRERENDER === 'true';
  if (checkCritical && skippedCritical.length) {
    console.error(
      `[prerender] CRITICAL: ${skippedCritical.length} of ${CRITICAL_ROUTES.length} critical ` +
        `route(s) degraded to CSR: ${skippedCritical.join(', ')} — each ships without per-page ` +
        'title/canonical/og. Likely missing <SEO> or never reached __PRERENDER_READY__.' +
        (process.env.STRICT_PRERENDER === 'true'
          ? ' (STRICT_PRERENDER set — the build will fail.)'
          : ' (set STRICT_PRERENDER=true to fail the build on this.)'),
    );
  }

  return { ok, failed, skippedCritical };
}

// Entire crawl wrapped so ANY failure is non-fatal: warn and exit 0 so the
// "&&"-chained build still proceeds and the site deploys as CSR.
async function main() {
  let result;
  try {
    result = await crawl();
  } catch (err) {
    console.warn(
      '[prerender] WARN prerender step failed — continuing build as CSR (this is non-fatal):',
      err && err.message ? err.message : err,
    );
  }
  // STRICT opt-in: fail the build ONLY when explicitly requested AND a critical
  // route degraded. The default path remains strictly non-fatal (exit 0) so a
  // broken prerender never blocks the Amplify deploy — the #1 SAFETY CONSTRAINT.
  if (process.env.STRICT_PRERENDER === 'true' && result?.skippedCritical?.length) {
    console.error('[prerender] STRICT_PRERENDER: exiting 1 due to degraded critical route(s).');
    process.exit(1);
  }
  // Always succeed.
  process.exit(0);
}

// Crawl only when run as a script, so the test suite can import the helpers.
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) main();
