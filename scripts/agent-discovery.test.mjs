import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import {
  API_CATALOG_CONTENT_TYPE,
  API_CATALOG_PATH,
  CROSS_ORIGIN_PATHS,
  LINK_HEADER,
  OPENAPI_PATH,
  SERVER_CARD_PATH,
  discoveryFiles,
  normalizeUrl,
  openApiServerUrl,
  protocolVersion,
  readServerJson,
} from './generate-agent-discovery.mjs';
import { buildRules, mergeSamePattern, renderHeaders } from './generate-cf-headers.mjs';
import { MCP_ENDPOINT as AGENT_ACCESS_ENDPOINT } from '../src/data/agentAccess';
import { MCP_ENDPOINT as BADGE_FALLBACK_ENDPOINT } from '../src/data/mcpEndpoint';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(resolve(ROOT, path), 'utf8');

/** VITE_MCP_ENDPOINT as the production build step sets it. */
function deployedMcpEndpoint() {
  const workflow = parseYaml(read('.github/workflows/deploy-pages.yml'));
  const build = workflow.jobs.deploy.steps.find((step) => step.name === 'Build');
  return build.env.VITE_MCP_ENDPOINT;
}

describe('every copy of the MCP endpoint names the same live Function URL', () => {
  const { endpoint } = readServerJson();

  it('server.json (the registry entry) matches the endpoint the site is built with', () => {
    expect(endpoint).toBe(normalizeUrl(deployedMcpEndpoint()));
  });

  it('llms.txt (agentAccess.ts) and the /claude install badge fallback match it', () => {
    expect(normalizeUrl(AGENT_ACCESS_ENDPOINT)).toBe(endpoint);
    expect(normalizeUrl(BADGE_FALLBACK_ENDPOINT)).toBe(endpoint);
    expect(read('src/components/McpInstallBadge.tsx')).not.toContain('mcp.thechrisgrey.com');
  });

  it('openapi.yaml servers[0] matches it', () => {
    expect(openApiServerUrl()).toBe(endpoint);
  });

  it('the CSP lets the site connect to it', () => {
    const csp = read('customHttp.yml')
      .match(/value: "[^"]*\bconnect-src ([^;]+);/)[1]
      .split(/\s+/);
    expect(csp).toContain(new URL(endpoint).origin);
  });

  it('is a Lambda Function URL over https, never the hostname that does not resolve', () => {
    expect(endpoint).toMatch(/^https:\/\/[a-z0-9]+\.lambda-url\.us-east-1\.on\.aws$/);
    for (const file of ['lambda/mcp-server/server.json', 'lambda/mcp-server/openapi.yaml']) {
      expect(read(file)).not.toContain('mcp.thechrisgrey.com');
    }
  });

  it('the build refuses sources that disagree', () => {
    const openapi = read('lambda/mcp-server/openapi.yaml').replace(
      /url: https:\/\/[a-z0-9]+\.lambda-url/,
      'url: https://other.lambda-url',
    );
    expect(() => discoveryFiles({ openapi })).toThrow(/drift/);
  });
});

describe('generated discovery documents', () => {
  const files = Object.fromEntries(discoveryFiles());
  const { endpoint, server } = readServerJson();

  it('writes the API catalog, the MCP server card and the OpenAPI copy', () => {
    expect(Object.keys(files)).toEqual([API_CATALOG_PATH, SERVER_CARD_PATH, OPENAPI_PATH]);
    expect(files[OPENAPI_PATH]).toBe(read('lambda/mcp-server/openapi.yaml'));
  });

  it('the API catalog is an RFC 9727 linkset that lists the MCP endpoint and describes it', () => {
    const { linkset } = JSON.parse(files[API_CATALOG_PATH]);
    const catalog = linkset.find((entry) => entry.anchor === `https://thechrisgrey.com${API_CATALOG_PATH}`);
    expect(catalog.item.map((link) => link.href)).toEqual([
      endpoint,
      'https://thechrisgrey.com/rss.xml',
      'https://thechrisgrey.com/sitemap.xml',
    ]);
    expect(catalog.describedby.map((link) => link.href)).toContain('https://thechrisgrey.com/llms.txt');
    const api = linkset.find((entry) => entry.anchor === endpoint);
    expect(api['service-desc'][0].href).toBe(`https://thechrisgrey.com${OPENAPI_PATH}`);
    expect(api['service-meta'][0].href).toBe(`https://thechrisgrey.com${SERVER_CARD_PATH}`);
    expect(api.status[0].href).toBe(`${endpoint}/health`);
    // Every link target is absolute, and every relation value is an array of target objects.
    for (const entry of linkset) {
      for (const [rel, targets] of Object.entries(entry)) {
        if (rel === 'anchor') continue;
        expect(Array.isArray(targets)).toBe(true);
        for (const target of targets) expect(new URL(target.href).protocol).toBe('https:');
      }
    }
  });

  it('the server card carries the registry entry, the endpoint and the deployed protocol version, and no tool list', () => {
    const card = JSON.parse(files[SERVER_CARD_PATH]);
    expect(card.name).toBe(server.name);
    expect(card.description).toBe(server.description);
    expect(card.version).toBe(server.version);
    expect(card.remotes).toEqual([
      { type: 'streamable-http', url: endpoint, supportedProtocolVersions: [protocolVersion()] },
    ]);
    // Tools come from the server's own tools/list, so an undeployed tool is never advertised.
    expect(card).not.toHaveProperty('tools');
  });
});

/**
 * dist/_headers applied the way Cloudflare Pages applies it: every matching
 * rule, top to bottom; within a rule, `! Name` removes the header first, then
 * the first rule to set a name replaces any default and later rules append to
 * it (comma-joined). The defaults stand in for what Pages sends unprompted.
 * This is `attachHeaders` in @cloudflare/pages-shared's asset-server/handler.ts
 * (the code Pages runs), as of 0.13.232.
 *
 * Before that, Pages reads the file into rules keyed by pattern, so a second
 * block with the same pattern replaces the first: on 2026-12-21 the live
 * /rss.xml, written as three `/rss.xml` blocks (cache, cross-origin, content
 * type), carried only the last block's Content-Type. The replay keeps the
 * first block's position and the last block's headers.
 */
function served(path, text) {
  const rules = [];
  let current = null;
  for (const line of text.split('\n')) {
    if (!line.trim() || line.startsWith('#')) continue;
    if (!line.startsWith(' ')) {
      const pattern = line.trim();
      const earlier = rules.findIndex((rule) => rule.pattern === pattern);
      current = { pattern, unset: [], set: [] };
      if (earlier === -1) rules.push(current);
      else rules[earlier] = current;
    } else if (line.trim().startsWith('!')) {
      current.unset.push(line.trim().slice(1).trim().toLowerCase());
    } else {
      const [name, ...rest] = line.trim().split(':');
      current.set.push([name.trim().toLowerCase(), rest.join(':').trim()]);
    }
  }
  const headers = new Map([
    ['access-control-allow-origin', '*'],
    ['content-type', 'application/octet-stream'],
  ]);
  const setByRules = new Set();
  for (const rule of rules) {
    const source = rule.pattern
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    if (!new RegExp(`^${source}$`).test(path)) continue;
    for (const name of rule.unset) headers.delete(name);
    for (const [name, value] of rule.set) {
      if (setByRules.has(name) && headers.has(name)) headers.set(name, `${headers.get(name)}, ${value}`);
      else headers.set(name, value);
      setByRules.add(name);
    }
  }
  return headers;
}

describe('the page shell for agents that read only HTML', () => {
  const shell = read('index.html');
  const head = shell.slice(0, shell.indexOf('</head>'));

  it('links the guide and the API catalog from <head>, as the Link header does', () => {
    // Every page is built from this shell, so an agent that reads the HTML and
    // never sees a response header still finds them.
    expect(head).toMatch(/<link\s+rel="describedby"\s+type="text\/plain"\s+href="\/llms\.txt"/);
    expect(head).toMatch(
      new RegExp(`<link\\s+rel="api-catalog"\\s+type="application/linkset\\+json"\\s+href="${API_CATALOG_PATH}"`),
    );
    expect(LINK_HEADER).toContain('</llms.txt>; rel="describedby"; type="text/plain"');
    expect(LINK_HEADER).toContain(`<${API_CATALOG_PATH}>; rel="api-catalog"; type="application/linkset+json"`);
  });
});

describe('dist/_headers for agents', () => {
  const text = renderHeaders(buildRules());

  it('sends the Link header on pages', () => {
    for (const path of ['/', '/about', '/blog/some-post']) {
      const link = served(path, text).get('link');
      expect(link).toContain('</llms.txt>; rel="describedby"');
      expect(link).toContain(`<${API_CATALOG_PATH}>; rel="api-catalog"`);
      expect(link).toContain('</sitemap.xml>; rel="sitemap"');
    }
  });

  it('keeps pages and assets same-origin, with no CORS header', () => {
    for (const path of ['/', '/contact', '/assets/index-abc.js', '/health.json']) {
      const headers = served(path, text);
      expect(headers.get('cross-origin-resource-policy')).toBe('same-origin');
      expect(headers.has('access-control-allow-origin')).toBe(false);
    }
  });

  it.each([
    '/llms.txt',
    '/llms-full.txt',
    '/rss.xml',
    '/sitemap.xml',
    '/robots.txt',
    API_CATALOG_PATH,
    SERVER_CARD_PATH,
    '/.well-known/security.txt',
    OPENAPI_PATH,
    '/blog/some-post.md',
    '/og/home.jpg',
    '/press-kit/bios/bio-short.txt',
  ])('lets any origin read %s, with one CORP value rather than two joined', (path) => {
    const headers = served(path, text);
    expect(headers.get('access-control-allow-origin')).toBe('*');
    expect(headers.get('cross-origin-resource-policy')).toBe('cross-origin');
  });

  it('gives each machine file its media type', () => {
    expect(served(API_CATALOG_PATH, text).get('content-type')).toBe(API_CATALOG_CONTENT_TYPE);
    expect(served('/rss.xml', text).get('content-type')).toBe('application/rss+xml; charset=utf-8');
    expect(served(OPENAPI_PATH, text).get('content-type')).toBe('application/yaml; charset=utf-8');
    expect(served('/blog/some-post.md', text).get('content-type')).toBe('text/markdown; charset=utf-8');
  });

  it('writes one block per pattern, since Pages keeps only the last block it reads for one', () => {
    const patterns = buildRules().map(([pattern]) => pattern);
    expect(new Set(patterns).size).toBe(patterns.length);
    expect(() =>
      renderHeaders([
        ['/a', ['X-One: 1']],
        ['/a', ['X-Two: 2']],
      ]),
    ).toThrow(/\/a named by more than one block/);
  });

  it("merges blocks that share a pattern at the first one's place, headers in order", () => {
    expect(
      mergeSamePattern([
        ['/a', ['X-One: 1']],
        ['/b', ['X-B: b']],
        ['/a', ['! X-Two', 'X-Two: 2']],
      ]),
    ).toEqual([
      ['/a', ['X-One: 1', '! X-Two', 'X-Two: 2']],
      ['/b', ['X-B: b']],
    ]);
  });

  it.each([
    ['/rss.xml', 'application/rss+xml; charset=utf-8'],
    ['/blog/some-post.md', 'text/markdown; charset=utf-8'],
  ])('gives %s its cache rule, cross-origin access and media type together', (path, type) => {
    const headers = served(path, text);
    expect(headers.get('cache-control')).toBe('public, max-age=3600');
    expect(headers.get('access-control-allow-origin')).toBe('*');
    expect(headers.get('content-type')).toBe(type);
  });

  it('keeps the sitemap cache rule beside its cross-origin access', () => {
    expect(served('/sitemap.xml', text).get('cache-control')).toBe('public, max-age=3600');
  });

  it('lists every cross-origin path once', () => {
    expect(new Set(CROSS_ORIGIN_PATHS).size).toBe(CROSS_ORIGIN_PATHS.length);
  });
});
