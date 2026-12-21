/**
 * Writes the documents an agent reads to find the site's machine interfaces:
 *
 *   dist/.well-known/api-catalog            RFC 9727 API catalog (a linkset)
 *   dist/.well-known/mcp/server-card.json   MCP server card (SEP-2127, an MCP
 *                                           extension still settling; its shape
 *                                           follows the registry's server.json)
 *   dist/openapi/mcp.yaml                   the MCP server's OpenAPI document
 *
 * SINGLE SOURCE: lambda/mcp-server/server.json (the file published to the MCP
 * registry) and lambda/mcp-server/openapi.yaml. Both name the live Function URL,
 * the one .github/workflows/deploy-pages.yml gives the site as VITE_MCP_ENDPOINT;
 * scripts/agent-discovery.test.mjs fails when any copy of that URL drifts.
 *
 * Nothing here says more than the deployed server does: the card names the
 * endpoint and protocol version, and leaves the tool list to the server's own
 * `tools/list` (open without a token), so a tool that is merged but not yet
 * deployed is never advertised. The OpenAPI document states which methods need a
 * session token.
 *
 * The response headers these files need (CORS, CORP, content types, the Link
 * header on every page) are written by scripts/generate-cf-headers.mjs from
 * AGENT_HEADER_RULES below. Runs after the sitemap, before the headers.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse as parseYaml } from 'yaml';
import { TRANSCRIPTS_PATH } from './generate-podcast-transcripts.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = resolve(ROOT, 'dist');
export const SITE_URL = 'https://thechrisgrey.com';

export const SERVER_JSON = resolve(ROOT, 'lambda/mcp-server/server.json');
export const OPENAPI_YAML = resolve(ROOT, 'lambda/mcp-server/openapi.yaml');
const SERVER_MJS = resolve(ROOT, 'lambda/mcp-server/server.mjs');

export const API_CATALOG_PATH = '/.well-known/api-catalog';
export const SERVER_CARD_PATH = '/.well-known/mcp/server-card.json';
export const OPENAPI_PATH = '/openapi/mcp.yaml';

/** RFC 9727 section 4.2: the catalog's media type names the RFC as its profile. */
export const API_CATALOG_CONTENT_TYPE = 'application/linkset+json; profile="https://www.rfc-editor.org/info/rfc9727"';

/**
 * The Link header on every response: where an agent that lands on any page finds
 * the plain-text guide, the API catalog (rel registered by RFC 9727) and the
 * sitemap. Cloudflare Pages cannot target only HTML (pages are served at
 * extensionless paths), so it rides on every response; it costs a few bytes.
 */
export const LINK_HEADER = [
  '</llms.txt>; rel="describedby"; type="text/plain"',
  `<${API_CATALOG_PATH}>; rel="api-catalog"; type="application/linkset+json"`,
  '</sitemap.xml>; rel="sitemap"; type="application/xml"',
].join(', ');

/**
 * Public machine-readable files a browser-hosted agent (an extension, a web IDE,
 * a client-side feed reader) must be able to fetch from another origin. Each one
 * answers with `Access-Control-Allow-Origin: *` and
 * `Cross-Origin-Resource-Policy: cross-origin` in place of the site-wide
 * same-origin policy. Static, public, credential-free files only.
 *
 * Every same-origin file llms.txt or llms-full.txt links to must match one of
 * these: generate-cf-headers.mjs fails the build on one that does not
 * (uncoveredMachineUrls below), so an agent that can read the guide can always
 * fetch what it points to.
 */
export const CROSS_ORIGIN_PATHS = [
  '/llms.txt',
  '/llms-full.txt',
  '/rss.xml',
  '/sitemap.xml',
  '/robots.txt',
  '/.well-known/*',
  '/openapi/*',
  '/blog/*.md',
  `${TRANSCRIPTS_PATH}/*`,
  '/og/*',
  '/press-kit/*',
  '/press-kit.zip',
];

/**
 * Whether a `_headers` pattern matches a path the way Cloudflare Pages matches
 * it: the whole path, with `*` (a splat) matching any run of characters,
 * slashes included.
 */
export function headerPatternMatches(pattern, path) {
  const source = pattern
    .split('*')
    .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`).test(path);
}

/**
 * A same-origin path that names a file rather than a page: one under
 * /.well-known/, or whose last segment has an extension. The site's pages are
 * served at extensionless paths (`/about`, `/blog/<slug>`), and stay same-origin.
 */
export function isMachineFilePath(path) {
  if (path.startsWith('/.well-known/')) return true;
  const last = path.slice(path.lastIndexOf('/') + 1);
  return /\.[A-Za-z0-9]+$/.test(last);
}

/** Every URL in a text: Markdown link targets and bare URLs, trailing sentence punctuation dropped. */
const URL_IN_TEXT = /https?:\/\/[^\s<>()"'`\]]+/g;

/**
 * The same-origin files a text links to that no cross-origin pattern covers,
 * as sorted, de-duplicated paths. Used on the built llms.txt and llms-full.txt.
 *
 * @param {string} text
 * @param {{ site?: string, patterns?: readonly string[] }} [options]
 * @returns {string[]}
 */
export function uncoveredMachineUrls(text, { site = SITE_URL, patterns = CROSS_ORIGIN_PATHS } = {}) {
  const origin = new URL(site).origin;
  const uncovered = new Set();
  for (const match of String(text).matchAll(URL_IN_TEXT)) {
    let url;
    try {
      url = new URL(match[0].replace(/[.,;:!?]+$/, ''));
    } catch {
      continue;
    }
    if (url.origin !== origin || !isMachineFilePath(url.pathname)) continue;
    if (!patterns.some((pattern) => headerPatternMatches(pattern, url.pathname))) uncovered.add(url.pathname);
  }
  return [...uncovered].sort();
}

/** Content types Cloudflare Pages would otherwise guess wrong (or not at all, for the extensionless catalog). */
export const CONTENT_TYPES = {
  [API_CATALOG_PATH]: API_CATALOG_CONTENT_TYPE,
  '/rss.xml': 'application/rss+xml; charset=utf-8',
  [OPENAPI_PATH]: 'application/yaml; charset=utf-8',
  // The essays' Markdown copies, in UTF-8 rather than whatever the host guesses for `.md`.
  '/blog/*.md': 'text/markdown; charset=utf-8',
};

/**
 * Header rules for dist/_headers, in the order they must apply (after the
 * site-wide `/*` rule). A cross-origin rule first detaches the site-wide
 * Cross-Origin-Resource-Policy, so the file carries one value, not
 * `same-origin, cross-origin`; Access-Control-Allow-Origin was detached by `/*`
 * (Pages adds `*` to every asset by default) and is set again here. A
 * Content-Type rule replaces the type Pages infers from the extension.
 *
 * @returns {Array<[string, string[]]>}
 */
export function agentHeaderRules() {
  return [
    ...CROSS_ORIGIN_PATHS.map((path) => [
      path,
      [
        '! Cross-Origin-Resource-Policy',
        'Access-Control-Allow-Origin: *',
        'Cross-Origin-Resource-Policy: cross-origin',
      ],
    ]),
    ...Object.entries(CONTENT_TYPES).map(([path, type]) => [path, [`Content-Type: ${type}`]]),
  ];
}

/** Strip one trailing slash so `https://host/` and `https://host` compare equal. */
export const normalizeUrl = (url) => String(url).replace(/\/$/, '');

/** The registry entry and the endpoint it names, checked. */
export function readServerJson(text = readFileSync(SERVER_JSON, 'utf8')) {
  const server = JSON.parse(text);
  const remote = (server.remotes || []).find((r) => r.type === 'streamable-http');
  if (!remote || !/^https:\/\/[^/]+/.test(remote.url || '')) {
    throw new Error('lambda/mcp-server/server.json: no streamable-http remote with an https URL');
  }
  for (const field of ['name', 'description', 'version']) {
    if (!server[field]) throw new Error(`lambda/mcp-server/server.json: missing ${field}`);
  }
  return { server, endpoint: normalizeUrl(remote.url) };
}

/** The OpenAPI document's first server URL. */
export function openApiServerUrl(text = readFileSync(OPENAPI_YAML, 'utf8')) {
  const url = parseYaml(text)?.servers?.[0]?.url;
  if (!url) throw new Error('lambda/mcp-server/openapi.yaml: no servers[0].url');
  return normalizeUrl(url);
}

/** The protocol version the deployed server answers `initialize` with (PROTOCOL_VERSION in server.mjs). */
export function protocolVersion(text = readFileSync(SERVER_MJS, 'utf8')) {
  const match = text.match(/export const PROTOCOL_VERSION = ["'](\d{4}-\d{2}-\d{2})["']/);
  if (!match) throw new Error('lambda/mcp-server/server.mjs: no PROTOCOL_VERSION');
  return match[1];
}

/** The MCP server card: the registry entry plus the protocol version, with absolute URLs. */
export function buildServerCard({ server, endpoint, protocol }) {
  return {
    name: server.name,
    title: 'Alti',
    description: server.description,
    version: server.version,
    websiteUrl: server.websiteUrl || SITE_URL,
    ...(server.repository ? { repository: server.repository } : {}),
    remotes: [{ type: 'streamable-http', url: endpoint, supportedProtocolVersions: [protocol] }],
    capabilities: { tools: {} },
    documentationUrl: `${SITE_URL}/llms.txt`,
  };
}

/**
 * The RFC 9727 catalog: the catalog's own entry lists each API (`item`) and the
 * site's plain-text guide (`describedby`); the MCP endpoint's entry points to its
 * OpenAPI description, its server card, the guide, and its health probe
 * (RFC 8631 relations).
 */
export function buildApiCatalog({ endpoint }) {
  const catalog = `${SITE_URL}${API_CATALOG_PATH}`;
  return {
    linkset: [
      {
        anchor: catalog,
        item: [
          { href: endpoint, title: 'Alti MCP server (Streamable HTTP, JSON-RPC 2.0)' },
          { href: `${SITE_URL}/rss.xml`, type: 'application/rss+xml', title: 'Essays feed' },
          { href: `${SITE_URL}/sitemap.xml`, type: 'application/xml', title: 'Sitemap' },
        ],
        describedby: [
          { href: `${SITE_URL}/llms.txt`, type: 'text/plain', title: 'Guide to the site for language models' },
          { href: `${SITE_URL}/llms-full.txt`, type: 'text/plain', title: 'The guide with every page FAQ' },
        ],
      },
      {
        anchor: endpoint,
        'service-desc': [{ href: `${SITE_URL}${OPENAPI_PATH}`, type: 'application/yaml' }],
        'service-meta': [{ href: `${SITE_URL}${SERVER_CARD_PATH}`, type: 'application/json' }],
        'service-doc': [{ href: `${SITE_URL}/llms.txt`, type: 'text/plain' }],
        status: [{ href: `${endpoint}/health`, type: 'application/json' }],
      },
    ],
  };
}

/** Every discovery file, as [dist-relative path, contents]. Throws when the sources disagree. */
export function discoveryFiles({
  serverJson = readFileSync(SERVER_JSON, 'utf8'),
  openapi = readFileSync(OPENAPI_YAML, 'utf8'),
  serverMjs = readFileSync(SERVER_MJS, 'utf8'),
} = {}) {
  const { server, endpoint } = readServerJson(serverJson);
  const openApiUrl = openApiServerUrl(openapi);
  if (openApiUrl !== endpoint) {
    throw new Error(`MCP endpoint drift: server.json names ${endpoint}, openapi.yaml names ${openApiUrl}`);
  }
  const protocol = protocolVersion(serverMjs);
  return [
    [API_CATALOG_PATH, `${JSON.stringify(buildApiCatalog({ endpoint }), null, 2)}\n`],
    [SERVER_CARD_PATH, `${JSON.stringify(buildServerCard({ server, endpoint, protocol }), null, 2)}\n`],
    [OPENAPI_PATH, openapi],
  ];
}

function main() {
  if (!existsSync(DIST)) throw new Error('dist/ not found - run the build first');
  const files = discoveryFiles();
  for (const [path, body] of files) {
    const out = resolve(DIST, `.${path}`);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, body);
  }
  console.log(`generate-agent-discovery: ${files.map(([path]) => path).join(', ')} -> dist/`);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) main();
