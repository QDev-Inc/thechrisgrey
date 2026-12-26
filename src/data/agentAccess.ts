/**
 * What an AI agent can read and do on this site, and how: the one source for
 * the "Agent access" and "Contact and actions" sections of llms.txt and
 * llms-full.txt (scripts/generate-llms.js reads this module at build time).
 *
 * Everything here must describe what is DEPLOYED, not what is planned. The
 * MCP server's state is a statement about the live Function URL:
 *
 *   - today, `initialize`, `tools/list` and `ping` answer without credentials,
 *     and every `tools/call` needs a session token, which a person gets on
 *     /claude after the browser's human-verification check;
 *   - once the anonymous tool tiers are deployed (the read tools, then
 *     ask_alti on its own budget), flip MCP_ANONYMOUS_TOOL_CALLS_LIVE. That one
 *     flag moves every tool with an `anonymousLimit` to "no token needed" in
 *     llms.txt. Flip it only after an unauthenticated `tools/call` to
 *     MCP_ENDPOINT has been seen to return a result, and check each
 *     `anonymousLimit` against the limits the deployed Lambda enforces.
 *
 * agentAccess.test.ts holds the endpoint to the deploy workflow's
 * VITE_MCP_ENDPOINT, the tools to the ones the Lambda defines, the session
 * lifetime and rate limit to the Lambdas' defaults, and the contact limits to
 * the form's own (CONTACT_FIELD_LIMITS). Only the build reads this module (through
 * Vite's module runner), so knip.json names it as a production entry.
 */
import { CONTACT_CHANNELS, type ContactChannel } from './contact';
import { CONTACT_FORM_ANCHOR } from './contactIntents';

/** The MCP server's URL (mcpEndpoint.ts, which the /claude install badge also reads). */
export { MCP_ENDPOINT } from './mcpEndpoint';

/** The MCP transport, as the server's registry entry (lambda/mcp-server/server.json) names it. */
export const MCP_TRANSPORT = 'streamable-http';

/**
 * Whether the deployed server runs `tools/call` without a session token for
 * the tools that name an `anonymousLimit`. See the module comment before
 * changing it.
 */
export const MCP_ANONYMOUS_TOOL_CALLS_LIVE = false;

export interface AgentTool {
  /** The tool's name in `tools/list`. */
  name: string;
  /** What it does, in a line. `tools/list` carries the full description and input schema. */
  summary: string;
  /**
   * The per-IP limit of the tool's anonymous tier, stated once
   * MCP_ANONYMOUS_TOOL_CALLS_LIVE is true, or null for a tool that always needs
   * a session token.
   */
  anonymousLimit: string | null;
}

/** The tools the deployed server lists, in its order. */
export const MCP_TOOLS: readonly AgentTool[] = [
  {
    name: 'search_blog',
    summary:
      "Search Christian's essays by keyword or short phrase; returns up to 5 posts with titles, excerpts and URLs.",
    anonymousLimit: '120 calls per hour per IP address',
  },
  {
    name: 'get_blog_post',
    summary: 'The full text of one essay by its slug, with its date, tags and series.',
    anonymousLimit: '120 calls per hour per IP address',
  },
  {
    name: 'ask_alti',
    summary:
      'Ask Alti, Christian’s AI agent, one question about Christian, his companies, The Vector Podcast, his book or his service; returns a short answer grounded in his published writing.',
    anonymousLimit: '10 calls per hour per IP address',
  },
];

/** How a person gets a session token for `tools/call`, and how long it lasts. */
export const MCP_SESSION = {
  /** The page whose MCP section issues the token ("Generate session config"). */
  path: '/claude',
  /** Session-token lifetime: SESSION_CHAT_TTL's default in lambda/session-token (1800 s). */
  lifetimeMinutes: 30,
  header: 'Authorization: Bearer <token>',
} as const;

/** Token-holding tool calls count against this per IP (MCP_RATE_LIMIT_MAX's default, accessLimits in lambda/mcp-server/access.mjs). */
export const MCP_REQUESTS_PER_HOUR_PER_IP = 60;

/** The phone number and email addresses on /contact, which need no form and no verification. */
export const DIRECT_CHANNELS: readonly ContactChannel[] = CONTACT_CHANNELS.filter(
  (channel) => channel.href.startsWith('mailto:') || channel.href.startsWith('tel:'),
);

/**
 * The /contact form's prefill: `?intent=&subject=&message=` (readContactPrefill
 * in src/hooks/useContactForm.ts). The intents are CONTACT_INTENTS. `anchor` is
 * the fragment that opens the page at the form: a link without it opens at the
 * hero, a screen above the fields it filled in.
 */
export const CONTACT_PREFILL = {
  path: '/contact',
  anchor: CONTACT_FORM_ANCHOR,
  limits: {
    subject: { max: 200 },
    message: { min: 10, max: 5000 },
  },
} as const;

/** The reply window /contact and its success dialog state. */
export const CONTACT_REPLY_WINDOW = '24-48 hours';

/** A page with the newsletter sign-up form (NewsletterForm, double opt-in). */
export const NEWSLETTER_PATH = '/blog';

/** The Blueprint waitlist (the page is in development; only the waitlist is open). */
export const BLUEPRINT_PATH = '/blueprint';

/** The full-page chat with Alti. */
export const CHAT_PATH = '/chat';
