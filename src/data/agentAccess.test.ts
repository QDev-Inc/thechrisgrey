import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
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

const ROOT = join(__dirname, '..', '..');
const read = (path: string) => readFileSync(join(ROOT, path), 'utf-8');

describe('agentAccess: the MCP server', () => {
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
    expect(MCP_TOOLS.length).toBeGreaterThan(0);
    for (const tool of MCP_TOOLS) expect(defined).toContain(tool.name);
    expect(new Set(MCP_TOOLS.map((tool) => tool.name)).size).toBe(MCP_TOOLS.length);
  });

  it('states the rate limit the Lambda enforces by default', () => {
    // The token tier's bucket (accessLimits in lambda/mcp-server/access.mjs).
    const access = read('lambda/mcp-server/access.mjs');
    expect(access).toMatch(new RegExp(`env\\.MCP_RATE_LIMIT_MAX, ${MCP_REQUESTS_PER_HOUR_PER_IP}\\)`));
  });

  it('states the anonymous limits the Lambda enforces by default', () => {
    // ask_alti has its own anonymous bucket; every other tool shares the read bucket.
    const access = read('lambda/mcp-server/access.mjs');
    const defaultOf = (envName: string) => {
      const match = new RegExp(`env\\.${envName}, (\\d+)\\)`).exec(access);
      expect(match, `${envName} default in access.mjs`).not.toBeNull();
      return Number(match![1]);
    };
    for (const tool of MCP_TOOLS) {
      if (tool.anonymousLimit === null) continue;
      const envName = tool.name === 'ask_alti' ? 'MCP_ASK_ANON_RATE_LIMIT_MAX' : 'MCP_READ_RATE_LIMIT_MAX';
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

  it('gives every tool an anonymous limit before the anonymous flag can claim one', () => {
    // While the flag is off nothing reads the limits. Once it is on, each tool
    // with a limit is advertised as needing no token, so its limit must be stated.
    if (MCP_ANONYMOUS_TOOL_CALLS_LIVE) {
      expect(MCP_TOOLS.some((tool) => tool.anonymousLimit !== null)).toBe(true);
    }
    for (const tool of MCP_TOOLS) {
      if (tool.anonymousLimit !== null) expect(tool.anonymousLimit).toMatch(/per hour per IP address$/);
    }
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
    expect(hrefs).toContain('mailto:christian.perez@altivum.ai');
    expect(hrefs.some((href) => href.startsWith('tel:'))).toBe(true);
    expect(hrefs.every((href) => /^(mailto|tel):/.test(href))).toBe(true);
  });
});
