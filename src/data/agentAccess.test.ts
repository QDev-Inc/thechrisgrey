import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ASK_TOOL_NAME,
  CONTACT_PREFILL,
  DIRECT_CHANNELS,
  MCP_ANONYMOUS_TOOL_CALLS_LIVE,
  MCP_ENDPOINT,
  MCP_REQUESTS_PER_HOUR_PER_IP,
  MCP_SESSION,
  MCP_TOOLS,
  MCP_TRANSPORT,
} from './agentAccess';
import { CONTACT_FIELD_LIMITS } from '../hooks/useContactForm';
import { CONTACT_FORM_HREF } from './contactIntents';
import { ROUTES } from '../routes';
import { askToolName } from './mcpEndpoint';
import { mcpToolsFor } from './mcpTools';

const ROOT = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf-8');

describe('agentAccess: the MCP server', () => {
  // Both servers are checked, whichever the flag says is live, so flipping it is
  // a one-line change.
  it("names SMEE's tool as each server knows it", () => {
    expect(askToolName(false)).toBe('ask_alti');
    expect(askToolName(true)).toBe('ask_smee');
    expect(ASK_TOOL_NAME).toBe(askToolName(MCP_ANONYMOUS_TOOL_CALLS_LIVE));
    expect(MCP_TOOLS).toEqual(mcpToolsFor(MCP_ANONYMOUS_TOOL_CALLS_LIVE));
  });

  it('advertises the endpoint the deploy workflow builds with', () => {
    const workflow = read('.github/workflows/deploy-pages.yml');
    const built = /VITE_MCP_ENDPOINT:\s*(\S+)/.exec(workflow)?.[1];
    expect(built).toBeDefined();
    expect(MCP_ENDPOINT.replace(/\/+$/, '')).toBe(built!.replace(/\/+$/, ''));
  });

  it('names the transport of the server registry entry', () => {
    const server = JSON.parse(read('lambda/mcp-server/server.json')) as { remotes: { type: string }[] };
    expect(server.remotes.map((remote) => remote.type)).toContain(MCP_TRANSPORT);
  });

  it('lists only tools the Lambda defines', () => {
    const toolsDir = join(ROOT, 'lambda/mcp-server/tools');
    const defined = readdirSync(toolsDir)
      .filter((file) => file.endsWith('.mjs'))
      .flatMap((file) => [...readFileSync(join(toolsDir, file), 'utf-8').matchAll(/\bname:\s*"([a-z_]+)"/g)])
      .map((match) => match[1]);
    // The server also takes a tool's former name (access.mjs), which is the only
    // one a server deployed before the rename knows.
    const former = /FORMER_TOOL_NAMES = new Map\(\[\["([a-z_]+)", "([a-z_]+)"\]\]\)/.exec(
      read('lambda/mcp-server/access.mjs'),
    );
    expect(former?.slice(1)).toEqual(['ask_alti', 'ask_smee']);
    // The open server's list is the Lambda's, whole; the older one had fewer tools.
    const named = (live: boolean) => mcpToolsFor(live).map((tool) => tool.name);
    expect([...named(true)].sort()).toEqual([...new Set(defined)].sort());
    expect(named(false)).toEqual(['search_blog', 'get_blog_post', former![1]]);
  });

  it('states the rate limit the Lambda enforces by default', () => {
    // The token tier's bucket (accessLimits in lambda/mcp-server/access.mjs).
    const access = read('lambda/mcp-server/access.mjs');
    expect(access).toMatch(new RegExp(`env\\.MCP_RATE_LIMIT_MAX, ${MCP_REQUESTS_PER_HOUR_PER_IP}\\)`));
  });

  it('states the anonymous limits the Lambda enforces by default', () => {
    // ask_smee has its own anonymous bucket; every other tool shares the read bucket.
    const access = read('lambda/mcp-server/access.mjs');
    const defaultOf = (envName: string) => {
      const match = new RegExp(`env\\.${envName}, (\\d+)\\)`).exec(access);
      expect(match, `${envName} default in access.mjs`).not.toBeNull();
      return Number(match![1]);
    };
    const emailTools: Record<string, string> = {
      subscribe_newsletter: 'subscribeNewsletter.mjs',
      send_contact_message: 'sendContactMessage.mjs',
    };
    for (const tool of [...mcpToolsFor(false), ...mcpToolsFor(true)]) {
      if (tool.name in emailTools) {
        const source = read(`lambda/mcp-server/tools/${emailTools[tool.name]}`);
        const limitOf = (key: string, seconds: number) =>
          new RegExp(`${key}: \\{ prefix: "[^"]+", maxRequests: (\\d+), windowSeconds: ${seconds} \\}`).exec(
            source,
          )?.[1];
        expect(tool.anonymousLimit).toBe(
          `${limitOf('perIp', 3600)} calls per hour per IP address, ${limitOf('perAddress', 86400)} per day per inbox`,
        );
        continue;
      }
      const envName = /^ask_/.test(tool.name) ? 'MCP_ASK_ANON_RATE_LIMIT_MAX' : 'MCP_READ_RATE_LIMIT_MAX';
      expect(tool.anonymousLimit).toBe(`${defaultOf(envName)} calls per hour per IP address`);
    }
  });

  it('states the session-token lifetime the issuer uses by default', () => {
    const issuer = read('lambda/session-token/index.mjs');
    expect(issuer).toMatch(/scope: "mcp" \}, signingKey, chatTtl\)/);
    expect(issuer).toMatch(new RegExp(`SESSION_CHAT_TTL \\|\\| "${MCP_SESSION.lifetimeMinutes * 60}"`));
  });

  it('sends people for a token to a page that exists and carries the install section', () => {
    expect(ROUTES.some((route) => route.path === MCP_SESSION.path)).toBe(true);
    expect(read('src/pages/Claude.tsx')).toContain('<McpInstallBadge');
  });
});

describe('agentAccess: contact', () => {
  it('states the form limits the form itself enforces', () => {
    expect(CONTACT_PREFILL.limits.subject.max).toBe(CONTACT_FIELD_LIMITS.subject.max);
    expect(CONTACT_PREFILL.limits.message).toEqual(CONTACT_FIELD_LIMITS.message);
  });

  it('names the form itself, as the links on the pages do', () => {
    expect(`${CONTACT_PREFILL.path}#${CONTACT_PREFILL.anchor}`).toBe(CONTACT_FORM_HREF);
  });

  it('lists the phone number and the email addresses /contact shows', () => {
    const hrefs = DIRECT_CHANNELS.map((channel) => channel.href);
    expect(hrefs).toContain('mailto:contact@thechrisgrey.com');
    expect(hrefs.some((href) => href.startsWith('tel:'))).toBe(true);
    expect(hrefs.every((href) => /^(mailto|tel):/.test(href))).toBe(true);
  });
});
