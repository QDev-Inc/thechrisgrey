import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const robots = readFileSync(resolve(HERE, '../public/robots.txt'), 'utf8');

/**
 * Groups of public/robots.txt as RFC 9309 reads them: consecutive user-agent
 * lines open a group, and the rules after them belong to all of its agents.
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
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      if ((field === 'allow' || field === 'disallow') && current) current.rules.push(`${field}: ${value}`);
      lastWasAgent = false;
    }
  }
  return groups;
}

/** The group a crawler obeys: the one naming it, else the `*` group (RFC 9309 section 2.2.1). */
function rulesFor(agent, groups) {
  const named = groups.filter((group) => group.agents.includes(agent.toLowerCase()));
  const matched = named.length > 0 ? named : groups.filter((group) => group.agents.includes('*'));
  return matched.flatMap((group) => group.rules);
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
  ];

  it.each(crawlers)('applies the disallow rules to %s, not only to the group they follow', (agent) => {
    expect(rulesFor(agent, groups)).toEqual(['allow: /', 'disallow: /api/', 'disallow: /*.json$']);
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
