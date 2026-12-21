import { createLogger } from "lambda-shared/logger";
import { mailboxKey, normalizeEmailAddress, EMAIL_MAX_LENGTH } from "lambda-shared/emailAddress";
import { spendActionLimits } from "./actionLimits.mjs";

/**
 * MCP `subscribe_newsletter`: start a double opt-in signup to Christian's
 * newsletter or the Blueprint waitlist for an address the agent's person
 * gives. It runs the same confirmation as the site's forms (the address is
 * emailed a single-use link, and nothing is subscribed until its owner
 * confirms), with a line saying the request came through an AI agent.
 *
 * It has no Turnstile, so its limits are what stand between it and a
 * confirmation-email flood to someone else's inbox: per client IP, per inbox
 * (keyed by the SHA-256 of the address's mailboxKey, never the address), and a
 * global daily cap (actionLimits.mjs).
 */

const NEWSLETTER_LISTS = Object.freeze(["newsletter", "blueprint"]);

export const SUBSCRIBE_NEWSLETTER_LIMITS = Object.freeze({
  perIp: { prefix: "mcp-newsletter-ip-", maxRequests: 3, windowSeconds: 3600 },
  perAddress: { prefix: "mcp-newsletter-addr-", maxRequests: 1, windowSeconds: 86400 },
  daily: { prefix: "mcp-newsletter-daily-", maxRequests: 50, windowSeconds: 86400 },
});

const INPUT_SCHEMA = {
  type: "object",
  properties: {
    email: {
      type: "string",
      format: "email",
      maxLength: EMAIL_MAX_LENGTH,
      description: "The subscriber's own email address. Its owner must confirm from their inbox.",
    },
    list: {
      type: "string",
      enum: [...NEWSLETTER_LISTS],
      default: "newsletter",
      description: "'newsletter' for Christian Perez's newsletter, 'blueprint' for the Blueprint waitlist.",
    },
  },
  required: ["email"],
  additionalProperties: false,
};

/** What a refusal by each limit tells the agent. */
const REFUSALS = Object.freeze({
  perIp: "Too many subscription requests from this client. Try again after retryAfterSeconds.",
  perAddress:
    "A confirmation was already sent to this address today (UTC). Ask its owner to check their inbox " +
    "(and spam folder) for it; another can be requested after 00:00 UTC.",
  daily:
    "The site-wide daily limit on subscriptions through agents is used up. Try again after 00:00 UTC, " +
    "or subscribe with the form at https://thechrisgrey.com.",
});

/** @param {string} text @param {Record<string, unknown>} [structuredContent] */
const failure = (text, structuredContent) => ({
  isError: true,
  content: [{ type: "text", text }],
  ...(structuredContent ? { structuredContent } : {}),
});

/**
 * @param {{
 *   checkLimit: import("./actionLimits.mjs").CheckLimit,
 *   releaseLimit: import("./actionLimits.mjs").ReleaseLimit,
 *   requestConfirmation: (input: { email: string, list: "newsletter" | "blueprint" }) => Promise<void>,
 *   limits?: typeof SUBSCRIBE_NEWSLETTER_LIMITS,
 *   metrics?: { record: (name: string, value?: number, unit?: string) => void },
 *   requestId: string,
 * }} deps
 */
export function buildSubscribeNewsletterMcpTool({
  checkLimit,
  releaseLimit,
  requestConfirmation,
  limits = SUBSCRIBE_NEWSLETTER_LIMITS,
  metrics,
  requestId,
}) {
  const log = createLogger(requestId, { service: "mcp-server" });
  return {
    name: "subscribe_newsletter",
    title: "Subscribe to the newsletter",
    description:
      "Start a subscription to Christian Perez's newsletter (list 'newsletter') or the Blueprint waitlist " +
      "(list 'blueprint') for an email address. This is double opt-in: the address is sent a confirmation " +
      "email that says the request came through an AI agent, and nothing is subscribed until the owner of " +
      "that inbox opens the link and confirms within 24 hours. Call it only when the person asks to " +
      "subscribe, with their own address. Limits: 3 requests per hour per client, one request per inbox " +
      "per UTC day (addresses that differ only by a +tag, or for Gmail by dots, are one inbox), and a " +
      "site-wide daily cap. A refusal names the limit (structuredContent.limit: perIp, perAddress or daily) " +
      "and the seconds until it resets (retryAfterSeconds). No authentication required.",
    // It sends an email to an inbox outside this server, and a repeat on the
    // same UTC day is refused rather than repeated.
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: INPUT_SCHEMA,
    handler: async (/** @type {{ arguments: any, context?: any }} */ { arguments: args, context }) => {
      const email = normalizeEmailAddress(args?.email);
      if (!email) return failure("Give a valid email address (at most 254 characters).");
      const list = args?.list ?? "newsletter";
      if (!NEWSLETTER_LISTS.includes(list)) return failure("list must be 'newsletter' or 'blueprint'.");

      const spend = await spendActionLimits({
        checkLimit,
        releaseLimit,
        limits,
        sourceIp: context?.sourceIp,
        mailbox: mailboxKey(email),
      });
      if (spend.refusal) {
        const { limit, unavailable, retryAfterSeconds } = spend.refusal;
        metrics?.record("McpRejection_SubscribeNewsletter");
        if (unavailable) return failure("Subscriptions are unavailable right now. Try again later.");
        metrics?.record(`McpRejection_SubscribeNewsletter_${limit}`);
        log.info("mcp_newsletter_limited", { limit });
        return failure(REFUSALS[limit], { status: "rate_limited", limit, retryAfterSeconds });
      }

      try {
        await requestConfirmation({ email, list });
      } catch (error) {
        await spend.giveBack();
        metrics?.record("McpFailure_SubscribeNewsletter");
        log.error("mcp_tool_error", {
          tool: "subscribe_newsletter",
          error: error instanceof Error ? error.name : String(error),
          message: error instanceof Error ? error.message : "",
        });
        return failure(
          "The confirmation email could not be sent, so this request was not counted against the address. " +
            "Try again in a few minutes.",
          { status: "delivery_failed" },
        );
      }

      metrics?.record("McpCall_SubscribeNewsletter");
      log.info("mcp_newsletter_confirmation_requested", { list });
      const purpose = list === "blueprint" ? "the Blueprint waitlist" : "Christian Perez's newsletter";
      return {
        content: [
          {
            type: "text",
            text:
              `A confirmation email for ${purpose} is on its way to ${email}. Nothing is subscribed yet: ` +
              "the owner of that inbox has to open the link in it and confirm within 24 hours. " +
              "Ask them to check their inbox (and spam folder).",
          },
        ],
        structuredContent: { status: "confirmation_sent", confirmationRequired: true, list, expiresInHours: 24 },
      };
    },
  };
}
