import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const robots = readFileSync(resolve(HERE, '../public/robots.txt'), 'utf8');

/**
 * Groups of public/robots.txt as RFC 9309 reads them: consecutive user-agent
 * lines open a group, and the rules (and other records, such as
 * Content-Signal) after them belong to all of its agents.
 * Comments and blank lines carry no meaning.
 */
function parseGroups(text) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*/, '').trim();
    if (!line) continue;
    const [key, ...rest] = line.split(':');
    const field = key.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (field === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [], records: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      if ((field === 'allow' || field === 'disallow') && current) current.rules.push(`${field}: ${value}`);
      else if (current) current.records.push([field, value]);
      lastWasAgent = false;
    }
  }
  return groups;
}

/** The groups a crawler obeys: the ones naming it, else the `*` group (RFC 9309 section 2.2.1). */
function groupsFor(agent, groups) {
  const named = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  return named.length > 0 ? named : groups.filter((group) => group.agents.includes('*'));
}

function rulesFor(agent, groups) {
  return groupsFor(agent, groups).flatMap((group) => group.rules);
}

/** Values of another record (e.g. Content-Signal) in the groups a crawler obeys. */
function recordFor(agent, field, groups) {
  return groupsFor(agent, groups).flatMap((group) =>
    group.records.filter(([name]) => name === field.toLowerCase()).map(([, value]) => value),
  );
}

/**
 * Whether a path may be fetched under `rules` (RFC 9309 section 2.2.2): the
 * longest matching pattern wins, `allow` wins a tie, `*` matches any run of
 * characters and a trailing `$` anchors the end. No match means allowed.
 */
function isAllowed(path, rules) {
  let best = null;
  for (const rule of rules) {
    const [kind, ...rest] = rule.split(':');
    const pattern = rest.join(':').trim();
    if (!pattern) continue;
    const anchored = pattern.endsWith('$');
    const body = anchored ? pattern.slice(0, -1) : pattern;
    const source = body
      .split('*')
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
      .join('.*');
    if (!new RegExp(`^${source}${anchored ? '$' : ''}`).test(path)) continue;
    const better =
      !best || pattern.length > best.pattern.length || (pattern.length === best.pattern.length && kind === 'allow');
    if (better) best = { kind, pattern };
  }
  return !best || best.kind === 'allow';
}

const groups = parseGroups(robots);

describe('public/robots.txt', () => {
  const crawlers = [
    'SomeNewBot',
    'Googlebot',
    'Bingbot',
    'GPTBot',
    'OAI-SearchBot',
    'ChatGPT-User',
    'ClaudeBot',
    'Claude-SearchBot',
    'Claude-User',
    'PerplexityBot',
    'Perplexity-User',
    'Applebot',
    'Amazonbot',
    'DuckAssistBot',
    'MistralAI-User',
    'meta-externalagent',
  ];

  it.each(crawlers)('applies the disallow rules to %s, not only to the group they follow', (agent) => {
    expect(rulesFor(agent, groups)).toEqual(['allow: /', 'disallow: /health.json']);
  });

  // The agent discovery documents and machine-readable copies must stay open to
  // every crawler; a JSON-wide disallow once hid them.
  const agentFiles = [
    '/',
    '/llms.txt',
    '/llms-full.txt',
    '/sitemap.xml',
    '/rss.xml',
    '/.well-known/api-catalog',
    '/.well-known/mcp/server-card.json',
    '/.well-known/security.txt',
    '/openapi/mcp.yaml',
    '/blog/x.md',
    '/blog/some-post',
  ];

  it.each(crawlers)('lets %s fetch every agent-facing file and keeps it out of /health.json', (agent) => {
    const rules = rulesFor(agent, groups);
    for (const path of agentFiles) expect(isAllowed(path, rules), `${agent} ${path}`).toBe(true);
    expect(isAllowed('/health.json', rules)).toBe(false);
  });

  it.each(crawlers)('declares the content signals to %s', (agent) => {
    expect(recordFor(agent, 'Content-Signal', groups)).toEqual(['search=yes, ai-input=yes, ai-train=yes']);
  });

  it('reads patterns the way RFC 9309 does (the matcher would catch the old JSON-wide disallow)', () => {
    const old = ['allow: /', 'disallow: /*.json$'];
    expect(isAllowed('/.well-known/mcp/server-card.json', old)).toBe(false);
    expect(isAllowed('/data.json?x=1', old)).toBe(true);
    expect(isAllowed('/private/a', ['allow: /private/a', 'disallow: /private/'])).toBe(true);
  });

  it('keeps every agent in one group', () => {
    expect(groups).toHaveLength(1);
  });

  it("names Anthropic's and OpenAI's current crawlers, not the retired Anthropic tokens", () => {
    const agents = groups.flatMap((group) => group.agents);
    for (const agent of ['claudebot', 'claude-searchbot', 'claude-user', 'oai-searchbot']) {
      expect(agents).toContain(agent);
    }
    expect(agents).not.toContain('claude-web');
    expect(agents).not.toContain('anthropic-ai');
  });

  it('declares the sitemap', () => {
    expect(robots).toMatch(/^Sitemap: https:\/\/thechrisgrey\.com\/sitemap\.xml$/m);
  });
});
