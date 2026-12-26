/**
 * Build-time SEO validation gate for the PRERENDERED HTML.
 *
 * Runs AFTER scripts/prerender.js, BEFORE generate-sitemap. The unit tests
 * (SEO.test.tsx / schemas.test.ts) validate the JSON-LD generation logic in
 * jsdom, but nothing validated the actual dist/*.html that Google and social
 * crawlers read — the exact gap behind the #170 canonical/indexing-decay bug.
 * This step parses each prerendered route's <head> and asserts:
 *   - exactly one <script type="application/ld+json"> that is valid JSON with a
 *     non-empty @graph,
 *   - exactly one <link rel="canonical"> equal to the route's own URL
 *     (trailing-slash-insensitive),
 *   - any same-origin og:image (a share card, /og/<name>.jpg) and any
 *     same-origin `image` in the JSON-LD resolve to a file in dist/,
 *   - #root sits inside an <!--email_off--> fence, so Cloudflare's email
 *     obfuscation leaves the addresses readable (scripts/lib/email-off-fence.js).
 *
 * AEO assertions (VAL-AEO-001 through VAL-AEO-006, VAL-CROSS-009):
 *   - every content route has a [data-aio-summary] element with non-empty text
 *     that appears BEFORE the first <h2> in source order,
 *   - every <h2> and <h3> on content routes has a non-empty slug-form id,
 *   - routes with a FAQPage JSON-LD node have a visible [data-aio-faq] section
 *     whose Q/A text matches the JSON-LD mainEntity text.
 *
 * Every HTML file in dist/ is also checked for a reference to the
 * prerender-only react-dom/server chunk and for a heading inside a link, a
 * prerendered /blog for a card link to every post of the build-time listing,
 * a prerendered /podcast for every episode's row, notes and YouTube link, the
 * prerendered /aws and /claude for the text version of their diagram, and
 * every prerendered essay for a code block without its source.
 * Those checks are always fatal (see prerenderChunkViolations,
 * headingInLinkViolations, blogListingLinkViolations, podcastEpisodeViolations,
 * diagramTextViolations and emptyCodeBlockViolations).
 *
 * #1 SAFETY CONSTRAINT (mirrors prerender.js): the SEO checks are NON-FATAL by
 * default. A route that degraded to a CSR shell (no prerendered file) is
 * reported but never fails the build, and violations only set a non-zero exit
 * when STRICT_PRERENDER=true (or STRICT_SEO_VALIDATION=true) — so a broken
 * crawl/validation never blocks the Amplify deploy. The route set is the SAME
 * SSOT as the sitemap/prerender (STATIC_ROUTES) so it can never drift.
 */
import { readFileSync, existsSync, readdirSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { fileForPath } from './generate-og-images.mjs';
import { STATIC_ROUTES } from './generate-sitemap.js';
import { emailOffFenceProblem } from './lib/email-off-fence.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIST = resolve(__dirname, '../dist');
const SITE_URL = 'https://thechrisgrey.com';
/** The site card, which is the Person's image on every page (OG_FALLBACK_IMAGE in src/utils/ogCards.ts). */
const SITE_CARD_URL = `${SITE_URL}/og/${fileForPath('/')}`;

// Content routes that must carry a direct-answer summary (VAL-AEO-001).
// Excludes app-shell / non-content routes: /chat, /admin, /privacy.
const CONTENT_ROUTES = new Set([
  '/',
  '/about',
  '/altivum',
  '/foundation',
  '/podcast',
  '/aws',
  '/claude',
  '/beyond-the-assessment',
  '/blog',
  '/links',
  '/contact',
]);

// Routes where every H2/H3 must carry a stable, slug-form id (VAL-AEO-005).
// Superset of CONTENT_ROUTES: /privacy is a policy page (no direct-answer
// summary) but its headings still need fragment-linkable ids so AI crawlers
// and readers can deep-link to a section (e.g. /privacy#cookies-tracking).
const HEADING_ID_ROUTES = new Set([...CONTENT_ROUTES, '/privacy']);

// Routes that must emit a robots noindex meta (VAL-SEO-010). These are routes
// in the prerendered static set that should NOT be indexed. Currently empty
// because all STATIC_ROUTES are indexable — /chat and /admin are noindex but
// are NOT in STATIC_ROUTES, and the 404 page (dist/404.html) is checked on its
// own by notFoundPageViolations. If a
// noindex route is ever added to STATIC_ROUTES, list it here so the validator
// expects its robots meta instead of flagging it as a violation.
const NOINDEX_ROUTES = new Set([]);

// Per-route expected JSON-LD @graph @type entries (VAL-SD-003..VAL-SD-007,
// VAL-SD-009). The validator asserts each listed type is present in the
// prerendered @graph for that route. Routes not listed here have no
// page-specific schema requirement beyond the global Person/Organization/WebSite
// nodes already checked by the JSON-LD block assertions.
const EXPECTED_SCHEMA_TYPES_BY_ROUTE = {
  '/blog': ['CollectionPage'],
  '/podcast': ['PodcastSeries', 'PodcastEpisode'],
  '/aws': ['EducationalOccupationalCredential', 'FAQPage'],
  '/claude': ['EducationalOccupationalCredential', 'FAQPage'],
  '/links': ['FAQPage'],
};

// Routes whose page-specific schema node must carry a hasPart array with post
// references (VAL-SD-004). The /blog CollectionPage must reference the visible
// post collection so AI crawlers and search engines see the collection's
// members in the prerendered HTML.
const HASPART_ROUTES = new Set(['/blog']);

/**
 * Parse the single JSON-LD block from a prerendered HTML string and return the
 * @graph array (or [] when the block is missing/invalid). The caller already
 * asserts the block is unique and valid JSON; this helper is for per-type
 * schema assertions only and degrades to [] on any parse error.
 */
function graphFromHtml(html) {
  const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (ldMatches.length !== 1) return [];
  try {
    const graph = JSON.parse(ldMatches[0][1]);
    return Array.isArray(graph['@graph']) ? graph['@graph'] : [];
  } catch {
    return [];
  }
}

/** An absolute https URL with no path glued onto a query string (`?v=abc/#x`). */
function isCleanAbsoluteUrl(id) {
  try {
    return new URL(id).protocol === 'https:' && !/\?[^#]*\/#/.test(id);
  } catch {
    return false;
  }
}

/** Every @id string anywhere in a JSON-LD graph, nested nodes included. */
function jsonLdIds(node) {
  if (Array.isArray(node)) return node.flatMap(jsonLdIds);
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) =>
    key === '@id' && typeof value === 'string' ? [value] : jsonLdIds(value),
  );
}

/**
 * Schema-specific violations for a single prerendered HTML string
 * (VAL-SD-003..VAL-SD-007, VAL-SD-009). Exported so the test suite can
 * exercise it against fixture HTML without reading dist/.
 */
export function schemaViolations(html, route) {
  const violations = [];
  const graph = graphFromHtml(html);
  if (graph.length === 0) return violations;

  const types = graph.map((n) => n['@type']);

  // Per-route expected @types.
  const expected = EXPECTED_SCHEMA_TYPES_BY_ROUTE[route];
  if (expected) {
    for (const t of expected) {
      if (!types.includes(t)) {
        violations.push(`expected JSON-LD @type "${t}" missing from @graph (VAL-SD)`);
      }
    }
  }

  // VAL-SD-009: the WebSite node declares no SearchAction. The /blog search
  // filters only in the browser (the prerendered /blog ignores ?q=), so an
  // advertised search URL would hand a fetch-only agent the whole listing.
  const website = graph.find((n) => n['@type'] === 'WebSite');
  if (website) {
    const actions = [website.potentialAction].flat().filter(Boolean);
    if (actions.some((action) => action['@type'] === 'SearchAction')) {
      violations.push(
        'WebSite node declares a SearchAction, but the site has no search that works without JavaScript (VAL-SD-009)',
      );
    }
  }

  // Every @id is an absolute https URL, never a query string with a path glued
  // onto it (`watch?v=abc/#episode` once named every podcast episode).
  for (const id of jsonLdIds(graph)) {
    if (!isCleanAbsoluteUrl(id)) violations.push(`JSON-LD @id "${id}" is not a clean absolute https URL`);
  }

  // A PodcastEpisode is named by its row on /podcast (episodeHref), the
  // episode's own URL on this site; the YouTube recording is its sameAs.
  for (const episode of graph.filter((n) => n['@type'] === 'PodcastEpisode')) {
    if (typeof episode['@id'] !== 'string' || !episode['@id'].startsWith(`${SITE_URL}/podcast#`)) {
      violations.push(`PodcastEpisode "${episode.name || '(unnamed)'}" @id must be its /podcast# anchor (VAL-SD-005)`);
    }
  }

  // A breadcrumb trail is named after its own page. One shared @id gave every
  // page's different trail the same identity, so a consumer that merges by @id
  // got a single list with contradictory entries.
  const pageBreadcrumbId = `${SITE_URL}${route === '/' ? '' : route}/#breadcrumb`;
  for (const node of graph) {
    const id = node['@type'] === 'BreadcrumbList' ? node['@id'] : node.breadcrumb?.['@id'];
    if (id !== undefined && id !== pageBreadcrumbId) {
      violations.push(`${node['@type']} names its breadcrumb trail "${id}", expected "${pageBreadcrumbId}"`);
    }
  }

  // VAL-SD-004: CollectionPage on /blog must include hasPart references to the
  // visible post collection (at least one BlogPosting reference). Without hasPart
  // the collection node does not describe its members.
  if (HASPART_ROUTES.has(route)) {
    const collection = graph.find((n) => n['@type'] === 'CollectionPage');
    if (collection) {
      const hasPart = Array.isArray(collection.hasPart) ? collection.hasPart : null;
      if (!hasPart || hasPart.length === 0) {
        violations.push('CollectionPage missing hasPart post references (VAL-SD-004)');
      }
    }
  }

  // VAL-SD-006: EducationalOccupationalCredential nodes should carry a url
  // field where available. /aws and /claude emit page-specific credentials.
  if (route === '/aws' || route === '/claude') {
    const creds = graph.filter((n) => n['@type'] === 'EducationalOccupationalCredential');
    for (const cred of creds) {
      if (!cred.url) {
        violations.push(
          `EducationalOccupationalCredential "${cred.name || '(unnamed)'}" missing url field (VAL-SD-006)`,
        );
      }
    }
  }

  return violations;
}

// A prerendered blog POST, not the /blog listing. Blog posts are the only
// checked routes that are articles rather than pages, so several assertions
// (og:type, JSON-LD @type) branch on this.
function isBlogPostRoute(route) {
  return route.startsWith('/blog/');
}

// File form written by prerender.js (outPathsFor): '/' -> dist/index.html,
// '/aws' -> dist/aws.html (the bare-URL artifact that returns 200, no redirect).
function fileForRoute(route) {
  if (route === '/') return join(DIST, 'index.html');
  return join(DIST, `${route.replace(/^\//, '')}.html`);
}

// Compare two absolute URLs ignoring a trailing slash (Home's canonical is the
// bare origin; Amplify serves some routes with a trailing slash). Stripping is
// unconditional — no real canonical is short enough for it to matter.
function sameUrl(a, b) {
  const norm = (u) => u.replace(/\/+$/, '');
  return norm(a) === norm(b);
}

/**
 * Extract the FAQPage mainEntity Q/A pairs from a parsed JSON-LD @graph.
 * Returns an array of { question, answer } or [] when no FAQPage node exists.
 */
function extractFaqFromGraph(graph) {
  if (!Array.isArray(graph['@graph'])) return [];
  for (const node of graph['@graph']) {
    if (node['@type'] === 'FAQPage' && Array.isArray(node.mainEntity)) {
      return node.mainEntity.map((q) => ({
        question: q.name || '',
        answer: q.acceptedAnswer?.text || '',
      }));
    }
  }
  return [];
}

/**
 * Decode HTML entities in a text snippet extracted from raw HTML so the DOM
 * text and JSON-LD text can be compared byte-for-byte. Covers the entities
 * Sanity / react-helmet-async emit most often.
 */
function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&rsquo;/g, '\u2019')
    .replace(/&lsquo;/g, '\u2018')
    .replace(/&ldquo;/g, '\u201C')
    .replace(/&rdquo;/g, '\u201D')
    .replace(/&nbsp;/g, ' ');
}

/**
 * AEO-specific violations for a single prerendered HTML string (VAL-AEO-001,
 * VAL-AEO-002, VAL-AEO-004, VAL-AEO-005). Exported so the test suite can
 * exercise it against fixture HTML without reading dist/.
 *
 * The direct-answer summary (VAL-AEO-001/002) and FAQ DOM cross-check
 * (VAL-AEO-004) only apply to CONTENT_ROUTES. The heading-id check
 * (VAL-AEO-005) applies to the broader HEADING_ID_ROUTES superset, which
 * adds /privacy — a policy page without a direct-answer summary whose
 * headings still need stable fragment-linkable ids.
 */
export function aeoViolations(html, route) {
  const violations = [];
  const isContentRoute = CONTENT_ROUTES.has(route);
  const isHeadingIdRoute = HEADING_ID_ROUTES.has(route);
  if (!isContentRoute && !isHeadingIdRoute) return violations;

  // --- VAL-AEO-001 / VAL-AEO-002: direct-answer summary before the first H2 ---
  // Only content routes are required to carry a direct-answer summary.
  if (isContentRoute) {
    const summaryMatch = html.match(/data-aio-summary="[^"]*"[^>]*>([\s\S]*?)<\//);
    const firstH2Index = html.search(/<h2[\s>]/);
    const summaryTagIndex = html.search(/data-aio-summary=/);
    if (summaryTagIndex === -1) {
      violations.push('missing [data-aio-summary] direct-answer element (VAL-AEO-001)');
    } else {
      const summaryText = decodeEntities((summaryMatch?.[1] || '').replace(/<[^>]+>/g, '').trim());
      if (!summaryText) {
        violations.push('[data-aio-summary] element has empty text (VAL-AEO-001)');
      } else {
        const words = summaryText.split(/\s+/).filter(Boolean).length;
        if (words < 40 || words > 80) {
          violations.push(`[data-aio-summary] is ${words} words; expected 40-80 (VAL-AEO-001)`);
        }
      }
      if (firstH2Index !== -1 && summaryTagIndex > firstH2Index) {
        violations.push('[data-aio-summary] appears AFTER the first <h2> in source order (VAL-AEO-002)');
      }
    }
  }

  // --- VAL-AEO-005: every H2/H3 has a non-empty slug-form id ---
  // Applies to HEADING_ID_ROUTES (CONTENT_ROUTES plus /privacy).
  if (isHeadingIdRoute) {
    const headingMatches = [...html.matchAll(/<(h[23])(\s[^>]*)?>/g)];
    for (const m of headingMatches) {
      const tag = m[1];
      const attrs = m[2] || '';
      const idMatch = attrs.match(/id="([^"]*)"/);
      if (!idMatch || !idMatch[1]) {
        violations.push(`<${tag}> without an id attribute (VAL-AEO-005)`);
      } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(idMatch[1])) {
        violations.push(`<${tag}> id "${idMatch[1]}" is not slug-form (VAL-AEO-005)`);
      }
    }
  }

  // --- VAL-AEO-004: FAQ content visible in DOM and matches JSON-LD ---
  // Self-gates on faqFromJsonLd.length > 0, so it is safe to run on any route.
  const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  let faqFromJsonLd = [];
  if (ldMatches.length === 1) {
    try {
      const graph = JSON.parse(ldMatches[0][1]);
      faqFromJsonLd = extractFaqFromGraph(graph);
    } catch {
      // JSON-LD validity is checked by the caller; skip FAQ cross-check on parse error.
    }
  }
  if (faqFromJsonLd.length > 0) {
    const faqSectionMatch = html.match(/data-aio-faq/);
    if (!faqSectionMatch) {
      violations.push('FAQPage JSON-LD present but no visible [data-aio-faq] section in DOM (VAL-AEO-004)');
    } else {
      // Extract the text content of each visible FAQ question (<h3>) and answer
      // ([data-aio-answer]) from the DOM. We decode HTML entities so the
      // comparison against the JSON-LD text (which carries raw `&`, `'`, etc.)
      // is byte-for-byte rather than being thrown off by entity encoding.
      const visibleQuestions = [...html.matchAll(/<h3[^>]*id="[^"]*"[^>]*>([\s\S]*?)<\/h3>/g)].map((m) =>
        decodeEntities(m[1].replace(/<[^>]+>/g, '').trim()),
      );
      const visibleAnswers = [...html.matchAll(/data-aio-answer="[^"]*"[^>]*>([\s\S]*?)<\/p>/g)].map((m) =>
        decodeEntities(m[1].replace(/<[^>]+>/g, '').trim()),
      );
      for (const qa of faqFromJsonLd) {
        if (!visibleQuestions.includes(qa.question)) {
          violations.push(`FAQ question "${qa.question.slice(0, 50)}..." not visible in DOM (VAL-AEO-004)`);
        }
        if (!visibleAnswers.includes(qa.answer)) {
          violations.push(`FAQ answer for "${qa.question.slice(0, 50)}..." not visible in DOM (VAL-AEO-004)`);
        }
      }
    }
  }

  return violations;
}

/**
 * Per-route SEO meta-tag violations (VAL-SEO-001, VAL-SEO-004, VAL-SEO-006,
 * VAL-SEO-007, VAL-SEO-008, VAL-SEO-010, VAL-SEO-011). Exported so the test
 * suite can exercise it against fixture HTML without reading dist/.
 *
 * Checks that are per-route (not cross-route):
 *   - exactly one <title> ending with "| Christian Perez" and under 70 chars
 *   - exactly one <meta name="description">, 70–160 chars
 *   - exactly one <h1>
 *   - OG tags: og:title, og:description, og:type, og:url, og:image, og:image:alt
 *   - Twitter tags: twitter:card, twitter:title, twitter:description,
 *     twitter:image, twitter:creator, twitter:site
 *   - robots meta: present on NOINDEX_ROUTES, absent on indexable routes
 *   - no hreflang tags (single-language site — VAL-SEO-004)
 *   - RSS feed <link rel="alternate" type="application/rss+xml"> on indexable
 *     pages (VAL-SEO-009)
 *   - every content <img> has a non-empty alt or explicit decorative marker
 *     (alt="" + role="presentation" or aria-hidden — VAL-SEO-011)
 *
 * Cross-route uniqueness (title/description) is handled by the caller in main().
 */

// --- VAL-SEO-006: exactly one per-page <title> ---
// The static shell no longer carries a <title> (it was removed from index.html
// to avoid a duplicate <title> in every prerendered page — VAL-SEO-006). The
// shell title constant is retained as a safety net in case a stale shell is
// ever served; it is filtered out before counting so the check targets the
// per-page title emitted by react-helmet-async.
const SHELL_TITLE = 'Christian Perez - thechrisgrey';

function titleViolations(html) {
  const violations = [];
  const titleMatches = [...html.matchAll(/<title[^>]*>([\s\S]*?)<\/title>/g)];
  const perPageTitles = titleMatches.map((m) => decodeEntities(m[1].trim())).filter((t) => t !== SHELL_TITLE);
  if (perPageTitles.length !== 1) {
    violations.push(`expected exactly 1 per-page <title>, found ${perPageTitles.length} (VAL-SEO-006)`);
    return violations;
  }
  const title = perPageTitles[0];
  if (!title) {
    violations.push('<title> is empty (VAL-SEO-006)');
    return violations;
  }
  if (!title.endsWith('| Christian Perez') && title !== 'Christian Perez | thechrisgrey') {
    violations.push(`<title> "${title.slice(0, 50)}..." does not end with "| Christian Perez" (VAL-SEO-006)`);
  }
  if (title.length > 70) {
    violations.push(`<title> is ${title.length} chars; expected <= 70 (VAL-SEO-006)`);
  }
  return violations;
}

// --- VAL-SEO-006: exactly one <meta name="description">, 70–160 chars ---
function descriptionViolations(html) {
  const violations = [];
  const descMatches = [...html.matchAll(/<meta\s+name="description"\s+content="([^"]*)"/g)];
  if (descMatches.length !== 1) {
    violations.push(`expected exactly 1 <meta name="description">, found ${descMatches.length} (VAL-SEO-006)`);
    return violations;
  }
  const desc = decodeEntities(descMatches[0][1].trim());
  if (!desc) {
    violations.push('<meta name="description"> is empty (VAL-SEO-006)');
  } else if (desc.length < 70 || desc.length > 160) {
    violations.push(`<meta name="description"> is ${desc.length} chars; expected 70-160 (VAL-SEO-006)`);
  }
  return violations;
}

// --- VAL-SEO-006: exactly one <h1> ---
function h1Violations(html) {
  const violations = [];
  const h1Matches = [...html.matchAll(/<h1(\s[^>]*)?>([\s\S]*?)<\/h1>/g)];
  if (h1Matches.length !== 1) {
    violations.push(`expected exactly 1 <h1>, found ${h1Matches.length} (VAL-SEO-006)`);
    return violations;
  }
  const h1Text = decodeEntities(h1Matches[0][2].replace(/<[^>]+>/g, '').trim());
  if (!h1Text) {
    violations.push('<h1> has empty text (VAL-SEO-006)');
  }
  return violations;
}

// --- VAL-SEO-007/008: check a list of meta tags for presence and non-empty content ---
function metaTagViolations(html, tagList, attr, valRef) {
  const violations = [];
  for (const name of tagList) {
    const m = html.match(new RegExp(`<meta[^>]*${attr}="${name}"[^>]*content="([^"]*)"`, 'i'));
    if (!m) {
      violations.push(`missing ${name} (${valRef})`);
    } else if (!m[1].trim()) {
      violations.push(`${name} is empty (${valRef})`);
    }
  }
  return violations;
}

// --- VAL-SEO-008: twitter:card must be summary_large_image ---
function twitterCardViolations(html) {
  const violations = [];
  const cardMatch = html.match(/<meta[^>]*name="twitter:card"[^>]*content="([^"]*)"/i);
  if (cardMatch && cardMatch[1] !== 'summary_large_image') {
    violations.push(`twitter:card is "${cardMatch[1]}"; expected "summary_large_image" (VAL-SEO-008)`);
  }
  return violations;
}

// --- VAL-SEO-010: robots meta ---
function robotsMetaViolations(html, route) {
  const violations = [];
  const robotsMatch = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  if (NOINDEX_ROUTES.has(route)) {
    if (!robotsMatch || !robotsMatch[1].includes('noindex')) {
      violations.push(`${route} should have robots noindex meta but does not (VAL-SEO-010)`);
    }
  } else if (robotsMatch && robotsMatch[1].includes('noindex')) {
    // Indexable routes must NOT carry noindex
    violations.push(`${route} is indexable but carries robots noindex meta (VAL-SEO-010)`);
  }
  return violations;
}

// --- VAL-SEO-004: no hreflang, html lang, og:locale ---
function hreflangAndLocaleViolations(html) {
  const violations = [];
  const hreflangMatches = [...html.matchAll(/<link[^>]*rel="alternate"[^>]*hreflang=/gi)];
  if (hreflangMatches.length > 0) {
    violations.push(
      `found ${hreflangMatches.length} hreflang link tag(s); expected 0 on single-language site (VAL-SEO-004)`,
    );
  }
  const htmlLangMatch = html.match(/<html\s+[^>]*lang="([^"]*)"/i);
  if (!htmlLangMatch) {
    violations.push('<html> tag missing lang attribute (VAL-SEO-004)');
  } else if (htmlLangMatch[1] !== 'en' && htmlLangMatch[1] !== 'en-US') {
    violations.push(`<html lang="${htmlLangMatch[1]}">; expected "en" or "en-US" (VAL-SEO-004)`);
  }
  const ogLocaleMatch = html.match(/<meta[^>]*property="og:locale"[^>]*content="([^"]*)"/i);
  if (!ogLocaleMatch) {
    violations.push('missing og:locale (VAL-SEO-004)');
  } else if (ogLocaleMatch[1] !== 'en_US') {
    violations.push(`og:locale is "${ogLocaleMatch[1]}"; expected "en_US" (VAL-SEO-004)`);
  }
  return violations;
}

// --- VAL-SEO-009: RSS feed link on indexable pages ---
function rssLinkViolations(html, route) {
  if (NOINDEX_ROUTES.has(route)) return [];
  // The RSS <link> is in the static shell (index.html) with attributes in
  // any order (rel, type, title, href). Match flexibly across newlines.
  const rssMatch = html.match(/<link\s+[^>]*rel="alternate"[^>]*type="application\/rss\+xml"[^>]*>/i);
  if (!rssMatch) {
    return ['missing RSS <link rel="alternate" type="application/rss+xml"> (VAL-SEO-009)'];
  }
  return [];
}

// --- VAL-SEO-011: content images have descriptive alt or decorative marker ---
function imageAltViolations(html) {
  const violations = [];
  // Skip images inside <script> blocks (JSON-LD can contain <img> in strings).
  // We look at <img> tags in the body, excluding those inside JSON-LD scripts.
  const bodyStart = html.search(/<body/i);
  const bodyHtml = bodyStart !== -1 ? html.slice(bodyStart) : html;
  const imgMatches = [...bodyHtml.matchAll(/<img\s+([^>]*)>/gi)];
  for (const m of imgMatches) {
    const attrs = m[1];
    const altMatch = attrs.match(/alt="([^"]*)"/i);
    const alt = altMatch ? altMatch[1] : null;
    if (alt === null) {
      violations.push('<img> missing alt attribute (VAL-SEO-011)');
    } else if (alt === '') {
      // Decorative image — must have role="presentation" or aria-hidden="true"
      const hasPresentation = /role="presentation"/i.test(attrs);
      const hasAriaHidden = /aria-hidden="true"/i.test(attrs);
      if (!hasPresentation && !hasAriaHidden) {
        violations.push('<img> with empty alt lacks role="presentation" or aria-hidden="true" (VAL-SEO-011)');
      }
    }
  }
  return violations;
}

// --- VAL-SEO-007: og:type matches the route's kind ---
// Static routes must emit og:type=website — this catches the prior /about
// (profile), /beyond-the-assessment (book), and /blog (article)
// misconfigurations. A prerendered blog POST is the one route kind that is
// genuinely an article, and those are now part of the checked set (see
// prerenderedBlogRoutes), so they are held to og:type=article instead.
function ogTypeViolations(html, route) {
  const violations = [];
  const m = html.match(/<meta[^>]*property="og:type"[^>]*content="([^"]*)"/i);
  if (!m) return violations; // missing og:type is flagged by metaTagViolations
  const expected = isBlogPostRoute(route) ? 'article' : 'website';
  if (m[1] !== expected) {
    violations.push(`og:type is "${m[1]}"; expected "${expected}" for ${route} (VAL-SEO-007)`);
  }
  return violations;
}

// --- VAL-SD-010: JSON-LD images name the right picture ---
// The Person has one @id on every page, so its image is the site card on every
// page, never the page's own og:image (which once made each essay's cover the
// picture of Christian). A node that describes the page itself must match
// og:image when it carries an image; it need not carry one.
const PAGE_NODE_TYPES = new Set(['BlogPosting', 'PodcastSeries', 'WebPage', 'CollectionPage', 'ProfilePage']);

function schemaImageMatchViolations(html) {
  const violations = [];
  const graph = graphFromHtml(html);
  const person = graph.find((n) => n['@type'] === 'Person');
  if (person && person.image !== SITE_CARD_URL) {
    violations.push(`Person.image (${person.image}) is not the site card (${SITE_CARD_URL}) (VAL-SD-010)`);
  }
  const ogMatch = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]*)"/i);
  if (!ogMatch) return violations; // missing og:image is flagged elsewhere
  // The attribute value is raw serialized HTML; the JSON-LD side came out of
  // JSON.parse with entities already resolved. Decoding here is what makes the
  // two comparable for any image URL carrying a query string (`?w=1200&h=630`
  // serializes as `&amp;`) — every Sanity-hosted blog og:image does.
  const ogImage = decodeEntities(ogMatch[1]);
  for (const node of graph) {
    if (PAGE_NODE_TYPES.has(node['@type']) && node.image && node.image !== ogImage) {
      violations.push(`${node['@type']}.image (${node.image}) does not match og:image (${ogImage}) (VAL-SD-010)`);
    }
  }
  return violations;
}

/**
 * Every same-origin `image` in the JSON-LD graph (a string, an ImageObject's
 * `url`, or an array of either, at any depth) must name a file the build
 * ships. The og:image check covers the meta tag only; this keeps a schema image
 * from pointing at a retired card (the PodcastSeries image once named
 * /og/podcast.png, which no build produced). `fileExists` takes the path below
 * the site root, so tests can pass a fake.
 */
export function schemaImageFileViolations(html, fileExists) {
  const urls = new Set();
  const collect = (value) => {
    if (typeof value === 'string') urls.add(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === 'object' && typeof value.url === 'string') urls.add(value.url);
  };
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (!node || typeof node !== 'object') return;
    for (const [key, value] of Object.entries(node)) {
      if (key === 'image' || key === 'logo') collect(value);
      walk(value);
    }
  };
  walk(graphFromHtml(html));
  const violations = [];
  for (const url of urls) {
    if (!url.startsWith(`${SITE_URL}/`)) continue;
    const rel = new URL(url).pathname;
    if (!fileExists(rel)) violations.push(`JSON-LD image ${rel} does not exist in dist/`);
  }
  return violations;
}

export function seoMetaViolations(html, route) {
  const OG_TAGS = ['og:title', 'og:description', 'og:type', 'og:url', 'og:image', 'og:image:alt'];
  const TWITTER_TAGS = [
    'twitter:card',
    'twitter:title',
    'twitter:description',
    'twitter:image',
    'twitter:creator',
    'twitter:site',
  ];

  return [
    ...titleViolations(html),
    ...descriptionViolations(html),
    ...h1Violations(html),
    ...metaTagViolations(html, OG_TAGS, 'property', 'VAL-SEO-007'),
    ...metaTagViolations(html, TWITTER_TAGS, 'name', 'VAL-SEO-008'),
    ...twitterCardViolations(html),
    ...ogTypeViolations(html, route),
    ...robotsMetaViolations(html, route),
    ...hreflangAndLocaleViolations(html),
    ...rssLinkViolations(html, route),
    ...imageAltViolations(html),
    ...schemaImageMatchViolations(html),
  ];
}

function validateRoute(route) {
  const file = fileForRoute(route);
  if (!existsSync(file)) {
    return { route, degraded: true, violations: [] };
  }
  const html = readFileSync(file, 'utf-8');
  const violations = [];

  // --- JSON-LD ---
  const ldMatches = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (ldMatches.length !== 1) {
    violations.push(`expected exactly 1 JSON-LD block, found ${ldMatches.length}`);
  } else {
    try {
      const graph = JSON.parse(ldMatches[0][1]);
      if (graph['@context'] !== 'https://schema.org') {
        violations.push('JSON-LD @context is not https://schema.org');
      }
      if (!Array.isArray(graph['@graph']) || graph['@graph'].length === 0) {
        violations.push('JSON-LD has no non-empty @graph array');
      }
    } catch (err) {
      violations.push(`JSON-LD is not valid JSON: ${err && err.message}`);
    }
  }

  // --- canonical ---
  const canonMatches = [...html.matchAll(/<link[^>]*rel="canonical"[^>]*href="([^"]+)"/g)];
  if (canonMatches.length !== 1) {
    violations.push(`expected exactly 1 canonical link, found ${canonMatches.length}`);
  } else {
    const expected = `${SITE_URL}${route === '/' ? '' : route}`;
    if (!sameUrl(canonMatches[0][1], expected)) {
      violations.push(`canonical ${canonMatches[0][1]} != expected ${expected}`);
    }
  }

  // --- og:image (only validate same-origin generated cards) ---
  const og = html.match(/<meta[^>]*property="og:image"[^>]*content="([^"]+)"/);
  if (!og) {
    violations.push('missing og:image');
  } else {
    const ogUrl = og[1];
    if (ogUrl.startsWith(`${SITE_URL}/og/`)) {
      const rel = ogUrl.slice(SITE_URL.length); // /og/<name>.jpg
      if (!existsSync(join(DIST, rel))) {
        violations.push(`og:image ${rel} does not exist in dist/`);
      }
    }
  }

  // --- JSON-LD images (same-origin only) ---
  violations.push(...schemaImageFileViolations(html, (rel) => existsSync(join(DIST, rel))));

  // --- og:image:alt (VAL-SEO-007) ---
  const ogAlt = html.match(/<meta[^>]*property="og:image:alt"[^>]*content="([^"]+)"/);
  if (!ogAlt) {
    violations.push('missing og:image:alt (VAL-SEO-007)');
  } else if (!ogAlt[1].trim()) {
    violations.push('og:image:alt is empty (VAL-SEO-007)');
  }

  // --- Expanded SEO meta assertions (VAL-SEO-001/004/006/007/008/009/010/011) ---
  violations.push(...seoMetaViolations(html, route));

  // --- AEO assertions (VAL-AEO-001/002/004/005) ---
  violations.push(...aeoViolations(html, route));

  // --- Schema assertions (VAL-SD-003..007, VAL-SD-009) ---
  violations.push(...schemaViolations(html, route));

  // --- Email addresses readable to agents (see "Email addresses stay readable" in prerender.js) ---
  const fence = emailOffFenceProblem(html);
  if (fence) violations.push(`email_off fence: ${fence}`);

  return { route, degraded: false, violations };
}

// --- The prerendered 404 page (dist/404.html) --------------------------------
//
// Cloudflare Pages serves 404.html for every path with no file. The crawl
// renders the NotFound page into it (prerenderNotFound in prerender.js), so a
// dead link shows the page, not a blank shell and a spinner. It is checked on
// its own terms: a noindex page with its own title and heading, whose markup a
// visitor's browser boots with createRoot rather than hydrating (it was
// rendered at another path than the visitor's).

/** True when the HTML is the bare SPA shell: an empty #root. */
export function isBareShell(html) {
  return /<div id="root"[^>]*>\s*<\/div>/.test(html);
}

/**
 * Violations for a prerendered dist/404.html.
 *
 * @param {string} html
 * @returns {string[]}
 */
export function notFoundPageViolations(html) {
  const violations = [...titleViolations(html), ...h1Violations(html)];
  const robots = html.match(/<meta\s+name="robots"\s+content="([^"]*)"/i);
  if (!robots || !robots[1].includes('noindex')) {
    violations.push('404.html must carry a robots noindex meta (VAL-SEO-010)');
  }
  return violations;
}

// --- What 404.html ships (always fatal) --------------------------------------
//
// Two defects in a prerendered 404.html are not a crawl that degraded but a page
// that misbehaves on every visit, so, like the checks below, they fail the build
// whatever STRICT_* says:
// - markup marked for hydration: it was rendered at /404, not at the visitor's
//   path, so hydrating it would mismatch on every dead link;
// - a snapshot theme-init.js cannot hide: the host serves 404.html for paths
//   the app routes too (/admin, a post published after the build), and those
//   would open on "Page Not Found" (see prerenderNotFound in prerender.js).

/**
 * Violations that make a prerendered 404.html unshippable.
 *
 * @param {string} html
 * @returns {string[]}
 */
export function notFoundShipViolations(html) {
  const violations = [];
  if (/<div id="root"[^>]*\bdata-ssr=/.test(html)) {
    violations.push('404.html is marked for hydration; it must boot with createRoot');
  }
  const meta = html.search(/<meta[^>]*\bname="tcg-app-routes"[^>]*\bcontent="[^"]+"/);
  const init = html.indexOf('<script src="/theme-init.js"');
  if (meta === -1 || init === -1 || meta > init) {
    violations.push(
      '404.html lacks a tcg-app-routes meta ahead of theme-init.js; it would show on pages the app routes',
    );
  }
  if (!/<div id="root"[^>]*>\s*<[a-z][^>]*\bdata-not-found-snapshot\b/i.test(html)) {
    violations.push('404.html snapshot nodes lack data-not-found-snapshot; it would show on pages the app routes');
  }
  return violations;
}

function checkNotFoundShippable() {
  const file = join(DIST, '404.html');
  if (!existsSync(file)) return;
  const html = readFileSync(file, 'utf-8');
  if (isBareShell(html)) return;
  const violations = notFoundShipViolations(html);
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error('[seo-gate] dist/404.html cannot ship as written: exiting 1. See prerenderNotFound in prerender.js.');
  process.exit(1);
}

/** { degraded, violations } for dist/404.html; degraded when it is missing or the bare shell. */
function validateNotFoundPage() {
  const file = join(DIST, '404.html');
  if (!existsSync(file)) return { degraded: true, violations: [] };
  const html = readFileSync(file, 'utf-8');
  if (isBareShell(html)) return { degraded: true, violations: [] };
  const fence = emailOffFenceProblem(html);
  return {
    degraded: false,
    violations: [...notFoundPageViolations(html), ...(fence ? [`email_off fence: ${fence}`] : [])],
  };
}

/**
 * Prerendered blog-post routes, enumerated from dist/ rather than re-queried
 * from Sanity: this gate runs offline, after prerender.js, and must check
 * exactly the snapshots that shipped — including any post prerender.js wrote
 * that the sitemap no longer lists.
 *
 * `dist/blog/index.html` is the DIRECTORY form of the /blog listing (see
 * outPathsFor in prerender.js), not a post, so it is excluded — /blog is
 * already covered as a STATIC_ROUTE via dist/blog.html.
 *
 * The point of including these at all: a post whose Sanity fetch degraded
 * renders BlogPost's "Article Not Found" shell, which carries a robots
 * noindex meta. robotsMetaViolations() flags that (the route is not in
 * NOINDEX_ROUTES), so a degraded post snapshot now fails the gate instead of
 * shipping a de-indexed article.
 */
function prerenderedBlogRoutes() {
  const blogDir = join(DIST, 'blog');
  if (!existsSync(blogDir)) return [];
  return readdirSync(blogDir)
    .filter((f) => f.endsWith('.html') && f !== 'index.html')
    .map((f) => `/blog/${f.slice(0, -'.html'.length)}`)
    .sort();
}

// --- Prerender-only chunk in shipped HTML (always fatal) ---------------------
//
// The crawl renders each page a second time with react-dom/server, from a chunk
// built for the crawl alone (src/ssr/renderStatic.tsx). No visitor may fetch it.
// vite-plugins/server-renderer-guard.ts checks the chunk graph during
// `vite build`, but the HTML is written afterwards, by the crawl, from the live
// page: the modulepreload link Vite's preload helper added for the crawl's own
// import of that chunk was saved into every page, and every visitor downloaded
// the server renderer. Unlike the checks above, this is not a crawl that
// degraded but a defect in what ships, the same on every run, so it fails the
// build whatever STRICT_* says.

/** Same pattern as PRERENDER_CHUNK_FILE in vite-plugins/server-renderer-guard.ts, on a bare file name. */
const PRERENDER_CHUNK_FILE = /^renderStatic(?:-[\w-]+)?\.js$/;

/**
 * Violations for HTML that references the prerender-only chunk.
 *
 * @param {string[]} assetNames file names in dist/assets
 * @param {{ file: string, html: string }[]} pages every HTML file in dist/
 * @returns {string[]}
 */
export function prerenderChunkViolations(assetNames, pages) {
  const chunks = assetNames.filter((name) => PRERENDER_CHUNK_FILE.test(name));
  // The guard plugin fails the build without this chunk, so finding none means
  // it was renamed and this check would pass having compared nothing.
  if (chunks.length === 0) {
    return ['no renderStatic chunk in dist/assets: update PRERENDER_CHUNK_FILE if the prerender chunk was renamed'];
  }
  const violations = [];
  for (const { file, html } of pages) {
    for (const chunk of chunks) {
      if (html.includes(chunk)) violations.push(`${file} references the prerender-only chunk ${chunk}`);
    }
  }
  return violations;
}

function checkPrerenderChunkNotShipped() {
  const assetsDir = join(DIST, 'assets');
  const assetNames = existsSync(assetsDir) ? readdirSync(assetsDir) : [];
  const pages = readdirSync(DIST, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.html'))
    .sort()
    .map((file) => ({ file: join('dist', file), html: readFileSync(join(DIST, file), 'utf-8') }));
  const violations = prerenderChunkViolations(assetNames, pages);
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] react-dom/server must never reach visitors: exiting 1. ' +
      'Check skipPrerenderChunkPreload in vite.config.ts and any new import of src/ssr/renderStatic.tsx.',
  );
  process.exit(1);
}

// --- Home chunk preloaded by the homepage (always fatal) ----------------------
//
// Home is a lazy page like the others (HOME_CONTEXT.importer in src/routes.ts),
// and main.tsx waits for its chunk before hydrating. The crawl saves the
// modulepreload link Vite's preload helper adds for it; without that link the
// browser finds the chunk only after the entry has run, a round trip later.
// The build decides this the same way on every run, so it fails the build
// whatever STRICT_* says.

/** The chunk rolldown names after src/pages/Home.tsx. */
const HOME_CHUNK_FILE = /^Home-[\w-]+\.js$/;

/**
 * Violations for a prerendered homepage that does not preload its page chunk.
 *
 * @param {string[]} assetNames file names in dist/assets
 * @param {string} html dist/index.html
 * @returns {string[]}
 */
export function homeChunkPreloadViolations(assetNames, html) {
  const chunks = assetNames.filter((name) => HOME_CHUNK_FILE.test(name));
  if (chunks.length === 0) {
    return ['no Home chunk in dist/assets: Home is back in a shared chunk, or HOME_CHUNK_FILE needs its new name'];
  }
  const preloads = (html.match(/<link\b[^>]*>/gi) ?? []).filter((tag) => /\brel="modulepreload"/i.test(tag));
  return chunks.some((chunk) => preloads.some((tag) => tag.includes(`/${chunk}"`)))
    ? []
    : [`dist/index.html does not modulepreload the Home chunk (${chunks.join(', ')})`];
}

function checkHomeChunkPreloaded() {
  const html = readFileSync(join(DIST, 'index.html'), 'utf-8');
  if (isBareShell(html)) return; // a degraded crawl, reported by validateRoute
  const assetsDir = join(DIST, 'assets');
  const violations = homeChunkPreloadViolations(existsSync(assetsDir) ? readdirSync(assetsDir) : [], html);
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] the homepage would wait an extra round trip before it hydrates: exiting 1. ' +
      'Check HOME_CONTEXT.importer in src/routes.ts and preloadPage in src/main.tsx.',
  );
  process.exit(1);
}

// --- No heading inside a link (always fatal) ---------------------------------
//
// A link that wraps a heading is named by everything it wraps ("01Phone(615)
// 219-9425"), and HTML-to-Markdown converters (Cloudflare's Markdown for Agents
// among them) emit it as a link around raw <h3> markup. A card's link is its
// title inside the heading instead, stretched over the card (the stretched-link
// utility in src/index.css), which reads as "### [Title](url)". Every page
// carries the same components on every build, so a heading inside a link is a
// defect in what ships, not a crawl that degraded: fatal whatever STRICT_* says.

/**
 * One violation per h1-h6 found inside an <a> in a page, naming the link's
 * href and the heading's text. Script, style and template contents are skipped.
 *
 * @param {string} html a prerendered page
 * @returns {string[]}
 */
export function headingInLinkViolations(html) {
  const violations = [];
  const tags = /<(\/?)(a|h[1-6]|script|style|template)\b([^>]*)>/gi;
  const lower = html.toLowerCase();
  let link = null;
  let match;
  while ((match = tags.exec(html))) {
    const [, closing, rawName, attrs] = match;
    const name = rawName.toLowerCase();
    if (!closing && (name === 'script' || name === 'style' || name === 'template')) {
      const end = lower.indexOf(`</${name}`, tags.lastIndex);
      tags.lastIndex = end === -1 ? html.length : end;
      continue;
    }
    if (name === 'a') {
      link = closing ? null : (attrs.match(/\bhref="([^"]*)"/i)?.[1] ?? '');
      continue;
    }
    if (closing || link === null) continue;
    const close = lower.indexOf(`</${name}`, tags.lastIndex);
    const text = decodeEntities(html.slice(tags.lastIndex, close === -1 ? undefined : close).replace(/<[^>]*>/g, ''))
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    violations.push(`<${name}> "${text}" is inside <a href="${link}">`);
  }
  return violations;
}

function checkNoHeadingsInLinks() {
  const violations = readdirSync(DIST, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.html'))
    .sort()
    .flatMap((file) =>
      headingInLinkViolations(readFileSync(join(DIST, file), 'utf-8')).map((v) => `dist/${file}: ${v}`),
    );
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] a heading inside a link reads as a run-on link name: exiting 1. ' +
      'Put the link inside the heading and stretch it over the card (stretched-link in src/index.css).',
  );
  process.exit(1);
}

// --- Blog index cards in the prerendered /blog (always fatal) ----------------
//
// /blog renders its cards from build-time data (src/data/generatedBlogPreviews.json,
// written by scripts/generate-blog-previews.js before the bundle is built), not
// from a fetch, so the server render, the crawl and the first client render all
// carry every card. A prerendered /blog without a link to each of those posts in
// <main> is therefore not a crawl that degraded but a defect in what ships (the
// page went back to fetching before rendering, or dropped the seed), the same on
// every run, so it fails the build whatever STRICT_* says. A /blog that was not
// prerendered at all is a degraded crawl, reported by validateRoute and non-fatal.

const BLOG_PREVIEWS_PATH = resolve(__dirname, '../src/data/generatedBlogPreviews.json');
const BLOG_INDEX_FILES = ['blog.html', join('blog', 'index.html')];

/** The markup inside the page's <main> landmark, or null when there is none. */
export function mainContent(html) {
  const match = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i);
  return match ? match[1] : null;
}

/**
 * Violations for a prerendered /blog that does not link, inside <main>, to every
 * post of the build-time listing.
 *
 * @param {string} html the prerendered /blog page
 * @param {string[]} slugs every post slug in the build-time listing
 * @returns {string[]}
 */
export function blogListingLinkViolations(html, slugs) {
  if (slugs.length === 0) return [];
  const main = mainContent(html);
  if (main === null) return ['no <main> landmark, so no post cards'];
  const linked = new Set([...main.matchAll(/href="\/blog\/([^"?#/]+)"/g)].map((m) => m[1]));
  const missing = slugs.filter((slug) => !linked.has(slug));
  if (missing.length === 0) return [];
  const shown = missing.slice(0, 5).join(', ') + (missing.length > 5 ? ', ...' : '');
  return [`${missing.length} of ${slugs.length} build-time posts have no card link in <main>: ${shown}`];
}

/** Slugs of the build-time listing, as the page shows it (the file holds only renderable cards). */
function buildTimeBlogSlugs() {
  if (!existsSync(BLOG_PREVIEWS_PATH)) return [];
  const posts = JSON.parse(readFileSync(BLOG_PREVIEWS_PATH, 'utf-8'));
  return Array.isArray(posts)
    ? posts.map((post) => post?.slug?.current).filter((slug) => typeof slug === 'string')
    : [];
}

function checkBlogListingPrerendered() {
  const slugs = buildTimeBlogSlugs();
  const violations = BLOG_INDEX_FILES.filter((file) => existsSync(join(DIST, file))).flatMap((file) =>
    blogListingLinkViolations(readFileSync(join(DIST, file), 'utf-8'), slugs).map((v) => `dist/${file}: ${v}`),
  );
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] the prerendered blog index must carry every build-time post: exiting 1. ' +
      'Check that src/pages/Blog.tsx renders BLOG_LISTING_SEED on its first render.',
  );
  process.exit(1);
}

// --- Podcast transcript links resolve (always fatal) --------------------------
//
// The /podcast episode rows link each episode's plain-text transcript, from the
// list scripts/generate-podcast-transcripts.js writes before the bundle
// (src/data/generatedPodcastTranscripts.json); the same script writes the files
// into dist/ after it. A transcript link with no file behind it, or a listed
// transcript that was not written, is a defect in what ships (the host would
// answer with the 404 page), the same on every run, so it fails the build
// whatever STRICT_* says.

const TRANSCRIPTS_MANIFEST_PATH = resolve(__dirname, '../src/data/generatedPodcastTranscripts.json');
const TRANSCRIPT_HREF = /href="(\/podcast\/transcripts\/[^"?#]+)"/g;

/**
 * Violations for transcript paths that have no file in dist/.
 *
 * @param {{ file: string, html: string }[]} pages every HTML file in dist/
 * @param {string[]} listed every path in the build-time transcript list
 * @param {(path: string) => boolean} fileExists whether a site path has a file in dist/
 * @returns {string[]}
 */
export function transcriptLinkViolations(pages, listed, fileExists) {
  const violations = [];
  for (const path of listed) {
    if (!fileExists(path)) violations.push(`listed transcript ${path} was not written to dist/`);
  }
  for (const { file, html } of pages) {
    for (const [, path] of html.matchAll(TRANSCRIPT_HREF)) {
      if (!fileExists(path)) violations.push(`${file} links ${path}, which is not in dist/`);
    }
  }
  return [...new Set(violations)];
}

function checkTranscriptLinksResolve() {
  const listed = existsSync(TRANSCRIPTS_MANIFEST_PATH)
    ? JSON.parse(readFileSync(TRANSCRIPTS_MANIFEST_PATH, 'utf-8')).map((entry) => entry.path)
    : [];
  const pages = readdirSync(DIST, { recursive: true })
    .map(String)
    .filter((file) => file.endsWith('.html'))
    .sort()
    .map((file) => ({ file: join('dist', file), html: readFileSync(join(DIST, file), 'utf-8') }));
  const violations = transcriptLinkViolations(pages, listed, (path) =>
    existsSync(join(DIST, ...path.split('/').filter(Boolean))),
  );
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] every podcast transcript link must resolve: exiting 1. ' +
      'Run node scripts/generate-podcast-transcripts.js --dist after vite build.',
  );
  process.exit(1);
}

// --- Podcast episodes in the prerendered /podcast (always fatal) -------------
//
// Every episode row on /podcast, with its notes and listen links, is in the
// markup (src/components/EpisodeCard.tsx keeps a closed row's panel in the DOM,
// hidden), built from src/data/generatedEpisodes.json, so a reader or agent that
// never clicks still gets every episode. A prerendered /podcast that lacks an
// episode's row, title, description or YouTube link inside <main> is a defect in
// what ships (rows sliced again, a panel rendered only when open), the same on
// every run, so it fails the build whatever STRICT_* says.

const EPISODES_PATH = resolve(__dirname, '../src/data/generatedEpisodes.json');
const PODCAST_FILES = ['podcast.html', join('podcast', 'index.html')];

/** Text as a reader sees it: HTML entities decoded (named, decimal, hex). */
function decodeHtml(text) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' };
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
    }
    return named[body.toLowerCase()] ?? entity;
  });
}

/**
 * The fragment id of a numbered episode's row, as src/utils/episodeAnchor.ts
 * builds it (season 1 is `episode-N`, a later season `season-S-episode-N`), or
 * null for an episode without a number (its id is a title slug, not repeated
 * here).
 */
export function episodeRowId({ episodeNumber, seasonNumber }) {
  const isCount = (n) => Number.isInteger(n) && n > 0;
  if (!isCount(episodeNumber)) return null;
  return isCount(seasonNumber) && seasonNumber > 1
    ? `season-${seasonNumber}-episode-${episodeNumber}`
    : `episode-${episodeNumber}`;
}

/**
 * Violations for a prerendered /podcast that does not carry, inside <main>,
 * every episode's row with its title, description and YouTube watch link. A
 * numbered episode is looked for inside its own row (the <article> with its
 * fragment id), so the latest episode's hero and notes band cannot stand in
 * for its row; an unnumbered one anywhere in <main>.
 *
 * @param {string} html the prerendered /podcast page
 * @param {{ title: string, description?: string, episodeNumber?: number, seasonNumber?: number, links?: { youtube?: string } }[]} episodes
 * @returns {string[]}
 */
export function podcastEpisodeViolations(html, episodes) {
  if (episodes.length === 0) return [];
  const main = mainContent(html);
  if (main === null) return ['no <main> landmark, so no episode rows'];
  const rows = new Map(
    [...main.matchAll(/<article\b[^>]*\sid="([^"]+)"[^>]*>([\s\S]*?)<\/article>/g)].map((m) => [
      decodeHtml(m[1]),
      m[2],
    ]),
  );
  const squash = (text) => text.replace(/\s+/g, ' ').trim();
  const textOf = (markup) =>
    squash(decodeHtml(markup.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')));
  const hrefsOf = (markup) => new Set([...markup.matchAll(/\shref="([^"]+)"/g)].map((m) => decodeHtml(m[1])));
  const violations = [];
  for (const episode of episodes) {
    const label = `episode ${episode.episodeNumber ?? `"${episode.title}"`}`;
    const id = episodeRowId(episode);
    if (id && !rows.has(id)) {
      violations.push(`${label} has no row (<article id="${id}">) in <main>`);
      continue;
    }
    const scope = id ? rows.get(id) : main;
    const text = textOf(scope);
    const missing = [];
    if (!text.includes(squash(episode.title))) missing.push('title');
    if (episode.description && !text.includes(squash(episode.description))) missing.push('description');
    if (episode.links?.youtube && !hrefsOf(scope).has(episode.links.youtube)) missing.push('YouTube link');
    if (missing.length) violations.push(`${label} lacks its ${missing.join(', ')} in ${id ? 'its row' : '<main>'}`);
  }
  return violations;
}

/** The episodes of the build (written by scripts/generate-podcast-episodes.js before the bundle). */
function buildTimeEpisodes() {
  if (!existsSync(EPISODES_PATH)) return [];
  const data = JSON.parse(readFileSync(EPISODES_PATH, 'utf-8'));
  return Array.isArray(data?.episodes) ? data.episodes : [];
}

function checkPodcastEpisodesPrerendered() {
  const episodes = buildTimeEpisodes();
  const violations = PODCAST_FILES.filter((file) => existsSync(join(DIST, file))).flatMap((file) =>
    podcastEpisodeViolations(readFileSync(join(DIST, file), 'utf-8'), episodes).map((v) => `dist/${file}: ${v}`),
  );
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] the prerendered /podcast must carry every episode, with its notes and listen links: exiting 1. ' +
      'Check that src/pages/Podcast.tsx renders every PODCAST_EPISODES row and EpisodeCard keeps closed panels in the DOM.',
  );
  process.exit(1);
}

// --- Diagrams as text in the prerendered /aws and /claude (always fatal) -----
//
// The /aws topology and the /claude pipeline show one part's details at a time,
// after a click. Under each diagram a text version (src/components/diagram/
// DiagramAsText.tsx) holds every part's description, from the same data, in the
// server render, so a reader or agent that never clicks still gets them. A
// prerendered page without one of those descriptions inside <main> is a defect
// in what ships, so it fails the build whatever STRICT_* says.

/**
 * Violations for a prerendered page whose <main> lacks any of the given texts.
 *
 * @param {string} html the prerendered page
 * @param {string[]} texts every description the page's text version must carry
 * @returns {string[]}
 */
export function diagramTextViolations(html, texts) {
  if (texts.length === 0) return [];
  const main = mainContent(html);
  if (main === null) return ['no <main> landmark, so no diagram text'];
  const squash = (text) => text.replace(/\s+/g, ' ').trim();
  const text = squash(decodeHtml(main.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')));
  const missing = texts.filter((entry) => !text.includes(squash(entry)));
  if (missing.length === 0) return [];
  const shown = missing
    .slice(0, 3)
    .map((entry) => `"${entry.slice(0, 50)}..."`)
    .join(', ');
  return [`${missing.length} of ${texts.length} diagram descriptions are not in <main>: ${shown}`];
}

/** Each diagram page and the descriptions its text version carries, from the TypeScript data. */
async function diagramDescriptions() {
  // The data is TypeScript, so it is loaded through Vite's module runner, as
  // scripts/generate-llms.js loads the route table.
  const { runnerImport } = await import('vite');
  const options = { configFile: false, logLevel: 'error' };
  const [{ module: topology }, { module: pipeline }] = await Promise.all([
    runnerImport(resolve(__dirname, '../src/data/infrastructureTopology.ts'), options),
    runnerImport(resolve(__dirname, '../src/data/architectureNodes.ts'), options),
  ]);
  return [
    { route: '/aws', texts: topology.clusters.flatMap((cluster) => cluster.services.map((s) => s.description)) },
    { route: '/claude', texts: pipeline.pipelineNodes.map((node) => node.description) },
  ];
}

async function checkDiagramTextPrerendered() {
  const violations = [];
  for (const { route, texts } of await diagramDescriptions()) {
    const file = fileForRoute(route);
    if (!existsSync(file)) continue; // a degraded crawl, reported by validateRoute
    for (const v of diagramTextViolations(readFileSync(file, 'utf-8'), texts)) violations.push(`${route}: ${v}`);
  }
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] each interactive diagram must carry its text version in the prerendered HTML: exiting 1. ' +
      'Check TopologyText (src/components/aws) and PipelineText (src/components/claude).',
  );
  process.exit(1);
}

// --- Code blocks with their source in prerendered essays (always fatal) ------
//
// An essay's code blocks are drawn by HighlightedCodeBlock, whose frame carries
// `data-code-block`. The dataset stores a code block in two shapes
// (`codeBlockSource` in src/sanity/PortableTextComponents.tsx reads both); when
// the page read only one, an essay stored in the other shipped eight empty
// frames, on screen, on paper and in its Markdown, and nothing failed. A frame
// without source is a defect in what ships (a stored shape the reader does not
// know, or a block published empty), not a crawl that degraded, so it fails the
// build whatever STRICT_* says.

/** The opening of a frame's tag, up to its `data-code-block` attribute. */
const CODE_BLOCK_FRAME = /<[a-z][\w-]*\b[^>]*?\sdata-code-block(?=[\s=>/])/gi;

/**
 * Violations for a prerendered page with a code block frame (`data-code-block`)
 * whose <code> holds no text, or that holds no <code> at all. Script contents
 * (the embedded post, JSON-LD) are skipped.
 *
 * @param {string} html a prerendered page
 * @returns {string[]}
 */
export function emptyCodeBlockViolations(html) {
  const page = html.replace(/<script\b[\s\S]*?<\/script>/gi, '');
  const frames = [...page.matchAll(CODE_BLOCK_FRAME)].map((match) => match.index);
  const empty = frames.filter((start, index) => {
    // A frame's markup runs to the next frame: code blocks do not nest.
    const frame = page.slice(start, frames[index + 1]);
    const code = frame.match(/<code\b[^>]*>([\s\S]*?)<\/code>/i);
    return !code || !decodeHtml(code[1].replace(/<[^>]*>/g, '')).trim();
  });
  if (empty.length === 0) return [];
  const which = empty.map((start) => frames.indexOf(start) + 1).join(', ');
  return [`${empty.length} of ${frames.length} code blocks have no source (block ${which} in page order)`];
}

function checkCodeBlocksHaveSource() {
  const violations = [];
  for (const route of prerenderedBlogRoutes()) {
    for (const v of emptyCodeBlockViolations(readFileSync(fileForRoute(route), 'utf-8'))) {
      violations.push(`${route}: ${v}`);
    }
  }
  if (violations.length === 0) return;
  for (const v of violations) console.error(`  [seo-gate] ${v}`);
  console.error(
    '[seo-gate] an essay must not ship an empty code block: exiting 1. ' +
      'Check the block in Sanity, and that codeBlockSource (src/sanity/PortableTextComponents.tsx and ' +
      'scripts/lib/portable-text.js) reads the shape it is stored in.',
  );
  process.exit(1);
}

async function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.warn('[seo-gate] dist/index.html not found — skipping (run the build first). Non-fatal.');
    process.exit(0);
  }

  checkPrerenderChunkNotShipped();
  checkHomeChunkPreloaded();
  checkNoHeadingsInLinks();
  checkBlogListingPrerendered();
  checkTranscriptLinksResolve();
  checkPodcastEpisodesPrerendered();
  await checkDiagramTextPrerendered();
  checkCodeBlocksHaveSource();
  checkNotFoundShippable();

  const blogRoutes = prerenderedBlogRoutes();
  const routes = [...STATIC_ROUTES, ...blogRoutes];
  const results = [...routes.map(validateRoute), { route: '404.html', ...validateNotFoundPage() }];
  const degraded = results.filter((r) => r.degraded).map((r) => r.route);
  const withViolations = results.filter((r) => r.violations.length > 0);
  const totalViolations = withViolations.reduce((n, r) => n + r.violations.length, 0);

  // --- Cross-route uniqueness: titles (VAL-SEO-006) ---
  // Filter out the invariant shell title so we compare per-page titles only.
  // SHELL_TITLE is the module-level constant shared with titleViolations().
  const titleMap = new Map(); // title -> [routes]
  for (const r of results) {
    if (r.degraded || r.route === '404.html') continue;
    const file = fileForRoute(r.route);
    const html = readFileSync(file, 'utf-8');
    const tm = html.match(/<title[^>]*>([\s\S]*?)<\/title>/);
    if (tm) {
      const title = decodeEntities(tm[1].trim());
      if (title === SHELL_TITLE) continue; // skip the invariant shell title
      if (!titleMap.has(title)) titleMap.set(title, []);
      titleMap.get(title).push(r.route);
    }
  }
  const duplicateTitles = [];
  for (const [title, routes] of titleMap) {
    if (routes.length > 1) {
      duplicateTitles.push({ title: title.slice(0, 60), routes });
    }
  }

  // --- Cross-route uniqueness: descriptions (VAL-SEO-006) ---
  const descMap = new Map(); // desc -> [routes]
  for (const r of results) {
    if (r.degraded || r.route === '404.html') continue;
    const file = fileForRoute(r.route);
    const html = readFileSync(file, 'utf-8');
    const dm = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
    if (dm) {
      const desc = decodeEntities(dm[1].trim());
      if (!descMap.has(desc)) descMap.set(desc, []);
      descMap.get(desc).push(r.route);
    }
  }
  const duplicateDescs = [];
  for (const [desc, routes] of descMap) {
    if (routes.length > 1) {
      duplicateDescs.push({ desc: desc.slice(0, 60), routes });
    }
  }

  // VAL-SEO-009 / VAL-CROSS-005 (RSS items match the sitemap's blog set) is NOT
  // checked here. This step runs BEFORE generate-sitemap.js and generate-rss.js
  // on a dist/ vite has just emptied, so the check that used to live here was
  // guarded by an existsSync() that was false on every build: it reported clean
  // having compared nothing. It now runs inside scripts/generate-rss.js, the
  // last build step, where both artifacts exist and a mismatch is fatal.

  console.log(
    `[seo-gate] ${STATIC_ROUTES.length} static routes + ${blogRoutes.length} prerendered blog posts + 404.html checked; ` +
      `${totalViolations} violation(s); ${degraded.length} degraded to CSR` +
      (degraded.length ? `: ${degraded.join(', ')}` : ''),
  );
  for (const r of withViolations) {
    for (const v of r.violations) console.error(`  [seo-gate] ${r.route}: ${v}`);
  }
  for (const dup of duplicateTitles) {
    console.error(`  [seo-gate] DUPLICATE TITLE "${dup.title}" on: ${dup.routes.join(', ')} (VAL-SEO-006)`);
  }
  for (const dup of duplicateDescs) {
    console.error(`  [seo-gate] DUPLICATE DESCRIPTION "${dup.desc}" on: ${dup.routes.join(', ')} (VAL-SEO-006)`);
  }

  const crossRouteViolations = duplicateTitles.length + duplicateDescs.length;
  const strict = process.env.STRICT_PRERENDER === 'true' || process.env.STRICT_SEO_VALIDATION === 'true';
  if (strict && (totalViolations > 0 || crossRouteViolations > 0)) {
    console.error(
      `[seo-gate] STRICT mode: exiting 1 due to ${totalViolations + crossRouteViolations} SEO violation(s) in prerendered HTML.`,
    );
    process.exit(1);
  }
  // Default: strictly non-fatal so a broken prerender/validation never blocks the deploy.
  process.exit(0);
}

// Only run main() when executed directly (not when imported by the test suite).
// The test suite imports `aeoViolations` and should not trigger the dist scan.
const isDirectInvocation = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectInvocation) {
  main().catch((err) => {
    console.error('[seo-gate] failed:', err);
    process.exit(1);
  });
}
