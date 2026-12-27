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
 *     ask_smee on its own budget), flip MCP_ANONYMOUS_TOOL_CALLS_LIVE in
 *     mcpEndpoint.ts. That one flag switches llms.txt, /chat and the
 *     install section on /claude to the new server: its whole tool list
 *     (mcpTools.ts), no token needed, its limits, and `ask_smee` instead of the
 *     former `ask_alti`. Flip it only after an unauthenticated `tools/call` of
 *     `ask_smee` to MCP_ENDPOINT has been seen to return a result, and
 *     `tools/list` there returns every tool `mcpToolsFor(true)` names (the two
 *     email tools are listed only when the server's email is configured).
 *
 * agentAccess.test.ts holds the endpoint to the deploy workflow's
 * VITE_MCP_ENDPOINT, the tools to the ones the Lambda defines, the session
 * lifetime and rate limit to the Lambdas' defaults, and the contact limits to
 * the form's own (CONTACT_FIELD_LIMITS). Only the build reads this module (through
 * Vite's module runner), so knip.json names it as a production entry.
 */
import { CONTACT_CHANNELS, type ContactChannel } from './contact';
import { CONTACT_FORM_ANCHOR } from './contactIntents';

/** What the MCP server is and does today (mcpEndpoint.ts, which /claude and /chat also read). */
export { ASK_TOOL_NAME, MCP_ANONYMOUS_TOOL_CALLS_LIVE, MCP_ENDPOINT } from './mcpEndpoint';

/** The MCP transport, as the server's registry entry (lambda/mcp-server/server.json) names it. */
export const MCP_TRANSPORT = 'streamable-http';

/** The tools the deployed server lists (mcpTools.ts, which /claude also reads). */
export { MCP_TOOLS } from './mcpTools';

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

/** The full-page chat with SMEE. */
export const CHAT_PATH = '/chat';
