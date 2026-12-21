import { randomUUID } from "crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, GetCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { GetSecretValueCommand, SecretsManagerClient } from "@aws-sdk/client-secrets-manager";
import { checkRateLimit } from "lambda-shared/rateLimit";
import { createLogger } from "lambda-shared/logger";
import { readSecretString } from "lambda-shared/secrets";
import { verifyTurnstile, isTurnstileConfigured } from "lambda-shared/turnstile";
import { extractResendApiKey } from "lambda-shared/resend";
import { validateContactBody, sendContactEmail } from "lambda-shared/contactMessage";
import { createContactConfirmationStore } from "lambda-shared/contactConfirmation";
import { createConfirmRoute } from "./confirmRoute.mjs";

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

function getHeader(event, name) {
  return event.headers?.[name] || event.headers?.[name.toLowerCase()] || event.headers?.[name.toUpperCase()] || "";
}

function parseOrigins(value) {
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * Create the contact-form handler with injectable integrations for testing.
 * `/confirm` is the sender-confirmation step for messages an AI agent sent
 * through the MCP server (confirmRoute.mjs); every other path is the form.
 */
export function createContactEmailHandler({
  checkRateLimitImpl,
  checkConfirmRateLimitImpl = checkRateLimitImpl,
  verifyTurnstileImpl,
  getApiKey,
  sendEmail,
  confirmations = null,
  config,
}) {
  const confirmRoute = createConfirmRoute({ confirmations, checkConfirmRateLimitImpl, getApiKey, sendEmail, config });
  return async function contactEmailHandler(event) {
    const method = event.requestContext?.http?.method;
    if (method === "OPTIONS") return { statusCode: 204, body: "" };
    if (event.rawPath === "/confirm") {
      const requestId = getHeader(event, "x-request-id") || randomUUID();
      return confirmRoute(event, { requestId, log: createLogger(requestId, { service: "contact-email" }) });
    }
    if (!isTurnstileConfigured(config.turnstileSecret)) return reply(503, { error: "service_unavailable" });
    if (method === "GET") return reply(200, { ok: true, service: "contact-email", version: "1.0.0" });
    if (method !== "POST") return reply(405, { error: "method_not_allowed" });

    const requestId = getHeader(event, "x-request-id") || randomUUID();
    const log = createLogger(requestId, { service: "contact-email" });
    const origin = getHeader(event, "origin");
    if (config.allowedOrigins.length && !config.allowedOrigins.includes(origin)) {
      log.info("origin_rejected", { origin });
      return reply(403, { error: "forbidden_origin" });
    }

    let body;
    try {
      body = JSON.parse(event.body || "{}");
    } catch {
      return reply(400, { error: "invalid_json" });
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) return reply(400, { error: "invalid_request" });

    if (typeof body.website === "string" && body.website.trim()) return reply(202, { ok: true });

    const contact = validateContactBody(body);
    if (!contact) return reply(400, { error: "invalid_request" });

    const clientIp = event.requestContext?.http?.sourceIp || "unknown";
    const limit = await checkRateLimitImpl(clientIp, requestId);
    if (!limit.allowed) {
      log.info("rate_limited");
      return reply(429, { error: "rate_limited" });
    }

    if (config.turnstileSecret) {
      const isValid = await verifyTurnstileImpl(body.turnstileToken || "", config.turnstileSecret, clientIp);
      if (!isValid) {
        log.info("turnstile_failed");
        return reply(403, { error: "turnstile_failed" });
      }
    }

    if (!config.from || !config.recipient) {
      log.error("contact_service_misconfigured");
      return reply(503, { error: "service_unavailable" });
    }

    try {
      const apiKey = await getApiKey();
      await sendEmail({ apiKey, from: config.from, recipient: config.recipient, contact, requestId });
      log.info("contact_accepted");
      return reply(202, { ok: true });
    } catch (error) {
      log.error("contact_delivery_failed", { error: error instanceof Error ? error.name : "Unknown" });
      return reply(502, { error: "delivery_unavailable" });
    }
  };
}

const REGION = process.env.AWS_REGION || "us-east-1";
const rateLimitClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region: REGION }));
const secretsClient = new SecretsManagerClient({ region: REGION });
const RATE_LIMIT_TABLE = process.env.CONTACT_RATE_LIMIT_TABLE || "thechrisgrey-chat-ratelimit";
const RESEND_SECRET_ARN = process.env.RESEND_API_KEY_SECRET_ARN || "";
const CONFIRMATION_TABLE = process.env.CONTACT_CONFIRMATION_TABLE || "";

export const handler = createContactEmailHandler({
  checkRateLimitImpl: (ip, requestId) =>
    checkRateLimit(rateLimitClient, UpdateCommand, {
      table: RATE_LIMIT_TABLE,
      ip,
      prefix: "contact-",
      maxRequests: Number(process.env.CONTACT_RATE_LIMIT_MAX || 5),
      windowSeconds: 3600,
      requestId,
    }),
  checkConfirmRateLimitImpl: (ip, requestId) =>
    checkRateLimit(rateLimitClient, UpdateCommand, {
      table: RATE_LIMIT_TABLE,
      ip,
      prefix: "contact-confirm-",
      maxRequests: Number(process.env.CONTACT_CONFIRM_RATE_LIMIT_MAX || 20),
      windowSeconds: 3600,
      requestId,
    }),
  verifyTurnstileImpl: (token, secret, ip) => verifyTurnstile(token, secret, ip, fetch, { action: "contact" }),
  getApiKey: async () =>
    extractResendApiKey(await readSecretString(secretsClient, GetSecretValueCommand, RESEND_SECRET_ARN)),
  sendEmail: sendContactEmail,
  confirmations: CONFIRMATION_TABLE
    ? createContactConfirmationStore({
        client: rateLimitClient,
        commands: { GetCommand, UpdateCommand },
        table: CONFIRMATION_TABLE,
      })
    : null,
  config: {
    allowedOrigins: parseOrigins(process.env.CORS_ORIGIN || "https://thechrisgrey.com"),
    turnstileSecret: process.env.TURNSTILE_SECRET || "",
    from: process.env.RESEND_FROM_EMAIL || "",
    recipient: process.env.CONTACT_RECIPIENT_EMAIL || "",
  },
});
