/**
 * Generates dist/_headers and dist/404.html for Cloudflare Pages.
 *
 * SINGLE SOURCE OF TRUTH: the security headers come from customHttp.yml's
 * `**\/*` rule, the same block Amplify Hosting reads. Editing the CSP there
 * updates both hosts. Do not hand-edit dist/_headers.
 *
 * WHY THE CACHE RULES ARE NOT COPIED FROM customHttp.yml
 * Amplify matches the on-disk file (`*.html`). Pages serves prerendered HTML at
 * its EXTENSIONLESS path (`/about.html` is served as `/about`), so an `*.html`
 * pattern never matches a real request. Pages also MERGES every matching rule
 * and comma-joins duplicate header names, so a broad `/*` Cache-Control plus a
 * narrow `/assets/*` one would emit the nonsense value
 * `no-cache, must-revalidate, public, max-age=31536000, immutable`.
 * Instead we let Pages' own HTML default stand (`public, max-age=0,
 * must-revalidate` — equivalent to the intended `no-cache, must-revalidate`,
 * and likewise bfcache-safe because it is not `no-store`) and only override
 * caching on content-hashed or static asset paths. Where those overlap
 * (`/assets/x.webp` matches `/*.webp` and `/assets/*`), the more specific rule
 * comes later and detaches Cache-Control before setting its own, so each path
 * gets one value.
 *
 * AGENT DISCOVERY HEADERS (scripts/generate-agent-discovery.mjs owns them)
 * Every response carries a Link header to /llms.txt, the API catalog and the
 * sitemap. The public machine files (llms.txt, the feeds, /.well-known/*, ...)
 * answer cross-origin requests: their rule comes AFTER `/*`, detaches the
 * site-wide Cross-Origin-Resource-Policy before setting `cross-origin` (else
 * Pages would comma-join the two values), and sets Access-Control-Allow-Origin
 * again after `/*` detached Pages' default. That order is how Pages applies
 * the file, as its asset server's source shows (`attachHeaders` in
 * asset-server/handler.ts of @cloudflare/pages-shared, the package that runs
 * Pages and `wrangler pages dev`; read at 0.13.232): it starts from its
 * defaults (`access-control-allow-origin: *`, Referrer-Policy, nosniff), then
 * walks every rule whose pattern matches, in file order, deleting the rule's
 * `!` names before setting its headers; the first rule to set a name replaces
 * it and later rules append. So a detach removes only what came before it:
 * `/*`'s `! Access-Control-Allow-Origin` cannot strip the value a later rule
 * sets. scripts/agent-discovery.test.mjs replays the file with that algorithm,
 * and the deploy's smoke test still checks the live edge.
 *
 * ONE BLOCK PER PATTERN. Pages reads the file into rules keyed by pattern, so a
 * second block with the same pattern replaces the first instead of adding to
 * it. Seen live on 2026-12-21: /rss.xml, written as three blocks (cache,
 * cross-origin, content type), was served with only the content type.
 * buildRules() therefore merges the blocks that share a pattern into the first
 * one's place, keeping their headers in order, and renderHeaders() refuses a
 * file that still names a pattern twice.
 */
import { readFileSync, writeFileSync, existsSync, copyFileSync, realpathSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LINK_HEADER, agentHeaderRules, uncoveredMachineUrls } from './generate-agent-discovery.mjs';
import { TRANSCRIPTS_PATH } from './generate-podcast-transcripts.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
const MAX_LINE = 2000; // Cloudflare Pages: per-line limit in _headers
const MAX_RULES = 100; // Cloudflare Pages: max header rules

/** Pull the `pattern: '**\/*'` header block out of customHttp.yml. */
function readSecurityHeaders() {
  const yml = readFileSync(resolve(ROOT, 'customHttp.yml'), 'utf8');
  const block = yml.split(/- pattern:/).find((b) => /^\s*'\*\*\/\*'/.test(b));
  if (!block) throw new Error('customHttp.yml: no `**/*` rule found');
  const out = [];
  const re = /- key: '([^']+)'\s*\n\s*value: (?:'([^']*)'|"([\s\S]*?)")\s*\n/g;
  let m;
  while ((m = re.exec(block)) !== null) out.push([m[1], m[2] ?? m[3]]);
  if (!out.some(([k]) => k === 'Content-Security-Policy')) {
    throw new Error('customHttp.yml: `**/*` rule is missing Content-Security-Policy');
  }
  return out;
}

const IMMUTABLE = 'public, max-age=31536000, immutable';
const WEEK = 'public, max-age=604800';

/**
 * Merge rules that share a pattern into one, at the first one's position, with
 * their headers in order: Pages keeps only the last block it reads for a
 * pattern (see ONE BLOCK PER PATTERN above).
 *
 * @param {Array<[string, string[]]>} rules
 * @returns {Array<[string, string[]]>}
 */
export function mergeSamePattern(rules) {
  const merged = new Map();
  for (const [pattern, headers] of rules) merged.set(pattern, [...(merged.get(pattern) ?? []), ...headers]);
  return [...merged];
}

/** The rules of dist/_headers, in order: Pages applies every rule a path matches, top to bottom. */
export function buildRules(security = readSecurityHeaders()) {
  return mergeSamePattern([
    // Pages adds `Access-Control-Allow-Origin: *` to every asset by default.
    // Amplify does not, and it contradicts Cross-Origin-Resource-Policy:
    // same-origin, so detach it rather than silently loosening the origin policy.
    // The public machine files set it again in agentHeaderRules() below.
    ['/*', [...security.map(([k, v]) => `${k}: ${v}`), `Link: ${LINK_HEADER}`, '! Access-Control-Allow-Origin']],
    ['/fonts/*', [`Cache-Control: ${IMMUTABLE}`]],
    ['/*.glb', [`Cache-Control: ${WEEK}`]],
    ['/*.png', [`Cache-Control: ${WEEK}`]],
    ['/*.webp', [`Cache-Control: ${WEEK}`]],
    ['/*.jpeg', [`Cache-Control: ${WEEK}`]],
    // Content-hashed js/css/img/fonts: after the image wildcards, whose week it replaces.
    ['/assets/*', ['! Cache-Control', `Cache-Control: ${IMMUTABLE}`]],
    // public/assets/documents: PDFs under names that carry no hash.
    ['/assets/documents/*', ['! Cache-Control', `Cache-Control: ${WEEK}`]],
    ['/sitemap.xml', ['Cache-Control: public, max-age=3600']],
    ['/rss.xml', ['Cache-Control: public, max-age=3600']],
    // The essays' Markdown copies (scripts/generate-llms.js); agentHeaderRules()
    // gives them their Markdown content type and cross-origin access.
    ['/blog/*.md', ['Cache-Control: public, max-age=3600']],
    // The podcast transcripts (scripts/generate-podcast-transcripts.js), rewritten
    // by each build like the essays' copies; agentHeaderRules() opens them to
    // other origins.
    [`${TRANSCRIPTS_PATH}/*`, ['Cache-Control: public, max-age=3600']],
    ...agentHeaderRules(),
  ]);
}

/** The text of dist/_headers; throws on a rule set Cloudflare would silently truncate. */
export function renderHeaders(rules) {
  const body = rules.map(([p, hs]) => `${p}\n${hs.map((h) => `  ${h}`).join('\n')}`).join('\n\n');
  const text = `# GENERATED by scripts/generate-cf-headers.mjs - do not edit.\n# Security headers are sourced from customHttp.yml.\n\n${body}\n`;

  // Fail the build rather than let Cloudflare silently drop an over-long line.
  const tooLong = text.split('\n').filter((l) => l.length > MAX_LINE);
  if (tooLong.length) {
    throw new Error(
      `_headers: ${tooLong.length} line(s) exceed Cloudflare's ${MAX_LINE}-char limit ` +
        `(longest ${Math.max(...tooLong.map((l) => l.length))}). Shorten the CSP in customHttp.yml.`,
    );
  }
  if (rules.length > MAX_RULES) throw new Error(`_headers: ${rules.length} rules exceed ${MAX_RULES}`);
  const patterns = rules.map(([pattern]) => pattern);
  const repeated = [...new Set(patterns.filter((pattern, i) => patterns.indexOf(pattern) !== i))];
  if (repeated.length) {
    throw new Error(
      `_headers: ${repeated.join(', ')} named by more than one block; Pages keeps only the last, ` +
        'so merge them (mergeSamePattern).',
    );
  }
  return text;
}

/** The plain-text guides whose same-origin links must all be readable from another origin. */
const AGENT_GUIDES = ['llms.txt', 'llms-full.txt'];

/**
 * The files the built guides link to that would be served same-origin only,
 * by guide. An agent that can read llms.txt from another origin must be able
 * to fetch what it points to, so the build fails on any.
 *
 * @param {Record<string, string>} guides guide file name -> its text
 * @returns {string[]} one line per guide with uncovered links
 */
export function guideCorsGaps(guides) {
  return Object.entries(guides)
    .map(([name, text]) => [name, uncoveredMachineUrls(text)])
    .filter(([, paths]) => paths.length > 0)
    .map(([name, paths]) => `${name}: ${paths.join(', ')}`);
}

function main() {
  const security = readSecurityHeaders();
  const rules = buildRules(security);
  const text = renderHeaders(rules);
  if (!existsSync(DIST)) throw new Error('dist/ not found - run the build first');

  const guides = Object.fromEntries(
    AGENT_GUIDES.map((name) => {
      const file = resolve(DIST, name);
      if (!existsSync(file)) throw new Error(`dist/${name} not found - run scripts/generate-llms.js first`);
      return [name, readFileSync(file, 'utf8')];
    }),
  );
  const gaps = guideCorsGaps(guides);
  if (gaps.length) {
    throw new Error(
      `same-origin files linked from the agent guides have no cross-origin rule (add them to ` +
        `CROSS_ORIGIN_PATHS in scripts/generate-agent-discovery.mjs):\n  ${gaps.join('\n  ')}`,
    );
  }

  writeFileSync(resolve(DIST, '_headers'), text);

  // Without a top-level 404.html, Pages switches into SPA mode and answers EVERY
  // unknown path with index.html and a 200, turning typos and dead links into
  // indexable soft-404s. The shell renders the NotFound route client-side; Pages
  // serves it with a real 404 status. scripts/prerender.js writes it from the
  // bare shell before it prerenders Home into index.html; when the prerender did
  // not run, index.html is still that shell.
  const notFoundPage = resolve(DIST, '404.html');
  if (!existsSync(notFoundPage)) copyFileSync(resolve(DIST, 'index.html'), notFoundPage);

  const cspLen = security.find(([k]) => k === 'Content-Security-Policy')[1].length;
  console.log(
    `generate-cf-headers: ${rules.length} rules, ${security.length} security headers, ` +
      `CSP ${cspLen} chars -> dist/_headers + dist/404.html`,
  );
}

// Write only when run as a script, so the tests can build the rules.
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) main();
