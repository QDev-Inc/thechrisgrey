import { createLogger } from "lambda-shared/logger";
import { EMAIL_MAX_LENGTH, mailboxKey } from "lambda-shared/emailAddress";
import { CONTACT_LIMITS, validateContactBody } from "lambda-shared/contactMessage";
// The contact form's intents, the same list get_contact_options and
// draft_contact_message offer; __tests__/contact-options-drift.test.mjs holds
// this tool's choices to src/data/contactIntents.ts.
import { CONTACT_INTENTS } from "./contact.mjs";
import { spendActionLimits } from "./actionLimits.mjs";

/**
 * MCP `send_contact_message`: send Christian a message, as the /contact form
 * does, for a sender who then confirms it from their own inbox.
 *
 * Nothing reaches Christian when the tool is called. The message is stored as
 * pending and the stated sender is emailed a link to a page that shows it with
 * a Send button; only that press delivers it, with "[via AI agent]" in the
 * subject. So an agent cannot send under someone else's address, and since the
 * confirmation email holds no text from the request, the tool cannot carry
 * content to a stranger's inbox either. It applies the form's validation, and
 * limits per client IP, per sender inbox and per day (actionLimits.mjs).
 */

/** Mirror `AUDIENCE_SIZES` and `EVENT_FORMATS` in src/data/contact.ts (drift-tested). */
export const AUDIENCE_SIZES = Object.freeze(["Under 50", "50-200", "200-500", "500+"]);
export const EVENT_FORMATS = Object.freeze(["Keynote", "Panel discussion", "Workshop", "Podcast recording", "Other"]);

const ORGANIZATION_MAX = 200;
const EVENT_DATE_MAX = 100;

export const SEND_CONTACT_MESSAGE_LIMITS = Object.freeze({
  perIp: { prefix: "mcp-contact-ip-", maxRequests: 3, windowSeconds: 3600 },
  perAddress: { prefix: "mcp-contact-addr-", maxRequests: 2, windowSeconds: 86400 },
  daily: { prefix: "mcp-contact-daily-", maxRequests: 20, windowSeconds: 86400 },
});

const INPUT_SCHEMA = {
  type: "object",
  properties: {
    name: {
      type: "string",
      minLength: CONTACT_LIMITS.name.min,
      maxLength: CONTACT_LIMITS.name.max,
      description: "The sender's name.",
    },
    email: {
      type: "string",
      format: "email",
      maxLength: EMAIL_MAX_LENGTH,
      description:
        "The sender's own email address. They confirm the message from this inbox, and Christian replies to it.",
    },
    message: {
      type: "string",
      minLength: CONTACT_LIMITS.message.min,
      maxLength: CONTACT_LIMITS.message.max,
      description: "The message, in the sender's words.",
    },
    subject: { type: "string", maxLength: CONTACT_LIMITS.subject.max, description: "Optional subject line." },
    intent: {
      type: "string",
      enum: CONTACT_INTENTS.map((intent) => intent.value),
      default: "general",
      description: `What the message is about: ${CONTACT_INTENTS.map((i) => `'${i.value}' (${i.label})`).join(", ")}.`,
    },
    organization: {
      type: "string",
      maxLength: ORGANIZATION_MAX,
      description: "Speaking requests only: the organization hosting the event.",
    },
    eventDate: {
      type: "string",
      maxLength: EVENT_DATE_MAX,
      description: "Speaking requests only: the event date, e.g. 2027-03-14.",
    },
    audienceSize: { type: "string", enum: [...AUDIENCE_SIZES], description: "Speaking requests only." },
    eventFormat: { type: "string", enum: [...EVENT_FORMATS], description: "Speaking requests only." },
  },
  required: ["name", "email", "message"],
  additionalProperties: false,
};

/** @param {unknown} value @param {number} max */
const text = (value, max) => (typeof value === "string" ? value.trim().slice(0, max) : "");

/**
 * The `details` the form sends for the same choices (useContactForm's
 * contactDetailLines): the intent's label, except for a general inquiry, and a
 * speaking request's event fields. Null when an enumerated field is not one of
 * its values.
 * @param {any} args
 * @returns {{ details: string, intent: string, topic: string } | null}
 */
export function contactDetails(args) {
  const intentValue = args?.intent ?? "general";
  const intent = CONTACT_INTENTS.find((candidate) => candidate.value === intentValue);
  if (!intent) return null;
  if (args?.audienceSize !== undefined && !AUDIENCE_SIZES.includes(args.audienceSize)) return null;
  if (args?.eventFormat !== undefined && !EVENT_FORMATS.includes(args.eventFormat)) return null;
  const lines = [intent.value !== "general" ? `Intent: ${intent.label}` : ""];
  if (intent.value === "speaking") {
    const organization = text(args?.organization, ORGANIZATION_MAX);
    const eventDate = text(args?.eventDate, EVENT_DATE_MAX);
    lines.push(
      organization && `Organization: ${organization}`,
      eventDate && `Event date: ${eventDate}`,
      args?.audienceSize ? `Audience size: ${args.audienceSize}` : "",
      args?.eventFormat ? `Event format: ${args.eventFormat}` : "",
    );
  }
  return { details: lines.filter(Boolean).join("\n"), intent: intent.value, topic: intent.label };
}

/** What a refusal by each limit tells the agent. */
const REFUSALS = Object.freeze({
  perIp: "Too many messages from this client. Try again after retryAfterSeconds.",
  perAddress:
    "This sender already has the day's messages (UTC) waiting for confirmation. Ask them to check their " +
    "inbox (and spam folder); more can be sent after 00:00 UTC.",
  daily:
    "The site-wide daily limit on messages through agents is used up. Try again after 00:00 UTC, or use " +
    "the email address on https://thechrisgrey.com/contact.",
});

/** @param {string} message @param {Record<string, unknown>} [structuredContent] */
const failure = (message, structuredContent) => ({
  isError: true,
  content: [{ type: "text", text: message }],
  ...(structuredContent ? { structuredContent } : {}),
});

/**
 * @param {{
 *   checkLimit: import("./actionLimits.mjs").CheckLimit,
 *   releaseLimit: import("./actionLimits.mjs").ReleaseLimit,
 *   requestConfirmation: (input: { contact: import("lambda-shared/contactMessage").ContactMessage, topic: string }) => Promise<void>,
 *   limits?: typeof SEND_CONTACT_MESSAGE_LIMITS,
 *   metrics?: { record: (name: string, value?: number, unit?: string) => void },
 *   requestId: string,
 * }} deps
 */
export function buildSendContactMessageMcpTool({
  checkLimit,
  releaseLimit,
  requestConfirmation,
  limits = SEND_CONTACT_MESSAGE_LIMITS,
  metrics,
  requestId,
}) {
  const log = createLogger(requestId, { service: "mcp-server" });
  return {
    name: "send_contact_message",
    title: "Send Christian a message",
    description:
      "Send Christian Perez a message, as the contact form on thechrisgrey.com does, on behalf of the person " +
      "you are helping. Nothing is delivered when you call it: the sender's email address receives a link to " +
      "review the message and press Send, and only then is it delivered to Christian (marked as sent through " +
      "an AI agent), who replies to that address. Use the person's own name and address, and their own words. " +
      "Set intent to what the message is about; for a speaking request add organization, eventDate, " +
      "audienceSize and eventFormat when known. Limits: name 2-100 characters, message 10-5000, subject 200; " +
      "3 messages per hour per client, 2 per sender inbox per UTC day (addresses that differ only by a +tag, " +
      "or for Gmail by dots, are one inbox), and a site-wide daily cap. A refusal names the limit " +
      "(structuredContent.limit: perIp, perAddress or daily) and the seconds until it resets " +
      "(retryAfterSeconds). The link expires in 24 hours. No authentication required.",
    // It emails the sender, an inbox outside this server, and each call stores
    // a new pending message.
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    inputSchema: INPUT_SCHEMA,
    handler: async (/** @type {{ arguments: any, context?: any }} */ { arguments: args, context }) => {
      const extra = contactDetails(args);
      if (!extra) {
        return failure(
          "intent, audienceSize and eventFormat must each be one of the values listed in the input schema.",
        );
      }
      const contact = validateContactBody({
        name: args?.name,
        email: args?.email,
        message: args?.message,
        subject: args?.subject,
        details: extra.details,
      });
      if (!contact) {
        return failure(
          "Check the fields: name 2-100 characters, a valid email address, message 10-5000 characters, " +
            "subject at most 200 characters.",
        );
      }

      const spend = await spendActionLimits({
        checkLimit,
        releaseLimit,
        limits,
        sourceIp: context?.sourceIp,
        mailbox: mailboxKey(contact.email),
      });
      if (spend.refusal) {
        const { limit, unavailable, retryAfterSeconds } = spend.refusal;
        metrics?.record("McpRejection_SendContactMessage");
        if (unavailable) return failure("Sending is unavailable right now. Try again later.");
        metrics?.record(`McpRejection_SendContactMessage_${limit}`);
        log.info("mcp_contact_limited", { limit });
        return failure(REFUSALS[limit], { status: "rate_limited", limit, retryAfterSeconds });
      }

      try {
        await requestConfirmation({ contact, topic: extra.topic });
      } catch (error) {
        await spend.giveBack();
        metrics?.record("McpFailure_SendContactMessage");
        log.error("mcp_tool_error", {
          tool: "send_contact_message",
          error: error instanceof Error ? error.name : String(error),
          message: error instanceof Error ? error.message : "",
        });
        return failure(
          "The confirmation email could not be sent, so this request was not counted against the sender. " +
            "Try again in a few minutes.",
          { status: "delivery_failed" },
        );
      }

      metrics?.record("McpCall_SendContactMessage");
      log.info("mcp_contact_confirmation_requested", { intent: extra.intent });
      return {
        content: [
          {
            type: "text",
            text:
              `Nothing has been sent yet. A confirmation email went to ${contact.email}: the sender opens the ` +
              "link, reviews the message and presses Send, and only then is it delivered to Christian, who " +
              "replies to that address. The link expires in 24 hours.",
          },
        ],
        structuredContent: { status: "confirmation_sent", confirmationRequired: true, expiresInHours: 24 },
      };
    },
  };
}
