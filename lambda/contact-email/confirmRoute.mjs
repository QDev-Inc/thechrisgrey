import { contactDeliveryKey, isContactConfirmationToken } from "lambda-shared/contactConfirmation";
import {
  reviewPage,
  sentPage,
  goneLinkPage,
  rateLimitedPage,
  deliveryFailedPage,
  unavailablePage,
} from "./confirmPage.mjs";

/**
 * `/confirm`: where the sender of a message an AI agent wrote (MCP
 * `send_contact_message`) reviews it and sends it.
 *
 * - GET /confirm?token=... shows the pending message and a Send button. It
 *   never sends, so a mail scanner that follows the link changes nothing.
 * - POST /confirm with `token` (the review page's form) or JSON
 *   `{ "confirmationToken": "..." }` delivers it to Christian, tagged
 *   "[via AI agent]", once.
 *
 * The single-use 256-bit token from the sender's inbox is the authorisation,
 * so this route takes no Origin allowlist and no Turnstile; a per-IP limit
 * bounds attempts. JSON callers (a header asking for it) get JSON, everyone
 * else the HTML pages.
 */

/** @param {any} event @param {string} name */
function header(event, name) {
  const headers = event.headers || {};
  return String(headers[name] || headers[name.toLowerCase()] || "");
}

/** @param {any} event */
function rawBody(event) {
  if (typeof event.body !== "string") return "";
  return event.isBase64Encoded ? Buffer.from(event.body, "base64").toString("utf8") : event.body;
}

/** @param {any} event @returns {unknown} */
function postedToken(event) {
  const body = rawBody(event);
  if (header(event, "content-type").includes("application/json")) {
    try {
      const parsed = JSON.parse(body || "{}");
      return parsed?.confirmationToken ?? parsed?.token;
    } catch {
      return undefined;
    }
  }
  return new URLSearchParams(body).get("token") ?? undefined;
}

/** @param {any} event @param {string} method */
function wantsJson(event, method) {
  if (method === "POST") return header(event, "content-type").includes("application/json");
  const accept = header(event, "accept");
  return accept.includes("application/json") && !accept.includes("text/html");
}

/** @param {number} statusCode @param {unknown} body */
function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: JSON.stringify(body),
  };
}

/**
 * @param {{
 *   confirmations: ReturnType<typeof import("lambda-shared/contactConfirmation").createContactConfirmationStore> | null,
 *   checkConfirmRateLimitImpl: (ip: string, requestId: string) => Promise<{ allowed: boolean }>,
 *   getApiKey: () => Promise<string>,
 *   sendEmail: (input: any) => Promise<void>,
 *   config: { from: string, recipient: string },
 * }} deps
 */
export function createConfirmRoute({ confirmations, checkConfirmRateLimitImpl, getApiKey, sendEmail, config }) {
  /**
   * @param {any} event
   * @param {{ requestId: string, log: any }} context
   */
  return async function confirmRoute(event, { requestId, log }) {
    const method = event.requestContext?.http?.method;
    if (method !== "GET" && method !== "POST") return json(405, { error: "method_not_allowed" });
    const asJson = wantsJson(event, method);
    const respond = {
      unavailable: () => (asJson ? json(503, { error: "service_unavailable" }) : unavailablePage()),
      gone: () => (asJson ? json(410, { error: "confirmation_invalid" }) : goneLinkPage()),
      limited: () => (asJson ? json(429, { error: "rate_limited" }) : rateLimitedPage()),
    };

    if (!confirmations || !config.from || !config.recipient) {
      log.error("contact_confirm_misconfigured");
      return respond.unavailable();
    }

    const limit = await checkConfirmRateLimitImpl(event.requestContext?.http?.sourceIp || "unknown", requestId);
    if (!limit.allowed) {
      log.info("contact_confirm_rate_limited");
      return respond.limited();
    }

    const token = method === "GET" ? event.queryStringParameters?.token : postedToken(event);
    if (!isContactConfirmationToken(token)) return respond.gone();

    if (method === "GET") {
      try {
        const contact = await confirmations.read(token);
        if (!contact) return respond.gone();
        log.info("contact_confirm_viewed");
        return asJson ? json(200, { ok: true, pending: contact }) : reviewPage(contact, token);
      } catch (error) {
        log.error("contact_confirm_read_failed", { error: error instanceof Error ? error.name : "Unknown" });
        return respond.unavailable();
      }
    }

    let contact;
    try {
      contact = await confirmations.claim(token);
    } catch (error) {
      log.error("contact_confirm_claim_failed", { error: error instanceof Error ? error.name : "Unknown" });
      return respond.unavailable();
    }
    if (!contact) return respond.gone();

    try {
      await sendEmail({
        apiKey: await getApiKey(),
        from: config.from,
        recipient: config.recipient,
        contact,
        requestId,
        idempotencyKey: contactDeliveryKey(token),
        viaAgent: true,
      });
    } catch (error) {
      log.error("contact_agent_delivery_failed", { error: error instanceof Error ? error.name : "Unknown" });
      await confirmations.release(token).catch((/** @type {unknown} */ releaseError) => {
        log.error("contact_confirm_release_failed", {
          error: releaseError instanceof Error ? releaseError.name : "Unknown",
        });
      });
      return asJson ? json(502, { error: "delivery_unavailable" }) : deliveryFailedPage();
    }

    // Delivered. Dropping the stored copy is best effort: the record expires
    // with its TTL anyway, and the Resend idempotency key keeps a retry from
    // sending twice.
    await confirmations.complete(token).catch((/** @type {unknown} */ error) => {
      log.error("contact_confirm_complete_failed", { error: error instanceof Error ? error.name : "Unknown" });
    });
    log.info("contact_agent_delivered");
    return asJson ? json(200, { ok: true, status: "sent" }) : sentPage(contact.email);
  };
}
