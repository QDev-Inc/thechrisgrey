import { randomBytes, createHash } from "node:crypto";
import { RESEND_API_URL } from "./resend.mjs";

/**
 * Double opt-in for the newsletter and the Blueprint waitlist. `request`
 * stores a single-use token (only its SHA-256 hash, with a 24-hour TTL) and
 * emails the address a link; `confirm` consumes the token and only then
 * subscribes the address. The newsletter Lambda (the site's forms) and the MCP
 * `subscribe_newsletter` tool share it, so an agent can subscribe no one
 * without the inbox owner's click.
 *
 * Tokens are 32 random bytes (256 bits) in base64url, so they cannot be
 * guessed; the TTL and the single-use condition bound a leaked one.
 */

export const NEWSLETTER_CONFIRMATION_TTL_SECONDS = 86400;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

/** @param {string} token */
const tokenKey = (token) => `confirmation-${createHash("sha256").update(token).digest("hex")}`;

/**
 * @typedef {{ send: (command: any) => Promise<any> }} DocClient
 * @typedef {new (input: any) => any} CommandConstructor
 */

/**
 * @param {{
 *   client: DocClient,
 *   commands: { PutCommand: CommandConstructor, UpdateCommand: CommandConstructor },
 *   table: string,
 *   from: string,
 *   subscribe?: (input: { apiKey: string, email: string, segmentId: string }) => Promise<void>,
 *   fetchImpl?: typeof fetch,
 * }} options
 */
export function createNewsletterConfirmationService({ client, commands, table, from, subscribe, fetchImpl = fetch }) {
  const { PutCommand, UpdateCommand } = commands;
  return {
    /**
     * Store a token and email the confirmation link. `via: "agent"` adds a
     * line saying the request came through an AI agent.
     * @param {{ apiKey: string, email: string, source: string, segmentId: string, origin: string, via?: "site" | "agent" }} input
     */
    async request({ apiKey, email, source, segmentId, origin, via = "site" }) {
      if (!table || !from || !segmentId) throw new Error("confirmation_configuration_missing");
      const token = randomBytes(32).toString("base64url");
      await client.send(
        new PutCommand({
          TableName: table,
          Item: {
            pk: tokenKey(token),
            email,
            source,
            segmentId,
            via,
            ttl: Math.floor(Date.now() / 1000) + NEWSLETTER_CONFIRMATION_TTL_SECONDS,
          },
          ConditionExpression: "attribute_not_exists(pk)",
        }),
      );
      const url = new URL("/newsletter/confirm", origin);
      url.hash = token;
      const purpose = source === "blueprint" ? "the Blueprint waitlist" : "Christian Perez's newsletter";
      const agentNote =
        via === "agent" ? "This request came through an AI agent using thechrisgrey.com's MCP server. " : "";
      const response = await fetchImpl(`${RESEND_API_URL}/emails`, {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "Idempotency-Key": tokenKey(token),
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: "Confirm your subscription",
          text: `Confirm that you want to join ${purpose}:\n\n${url.href}\n\n${agentNote}This link expires in 24 hours. If you did not request this, ignore this email. Your subscription will not change.`,
          html: `<p>Confirm that you want to join ${purpose}.</p><p><a href="${url.href}">Review and confirm your subscription</a></p><p>${agentNote}This link expires in 24 hours. If you did not request this, ignore this email. Your subscription will not change.</p>`,
        }),
      });
      if (!response.ok) throw new Error("confirmation_delivery_failed");
    },

    /**
     * Consume a token and subscribe its address. A token is good once, for
     * 24 hours; anything else is `{ ok: false }`.
     * @param {{ apiKey: string, token: unknown }} input
     */
    async confirm({ apiKey, token }) {
      if (typeof token !== "string" || !TOKEN_PATTERN.test(token)) return { ok: false };
      if (!subscribe) throw new Error("confirmation_subscriber_missing");
      let record;
      try {
        const result = await client.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk: tokenKey(token) },
            UpdateExpression: "SET consumedAt = :now",
            ConditionExpression: "attribute_exists(email) AND attribute_not_exists(consumedAt) AND #ttl > :now",
            ExpressionAttributeNames: { "#ttl": "ttl" },
            ExpressionAttributeValues: { ":now": Math.floor(Date.now() / 1000) },
            ReturnValues: "ALL_OLD",
          }),
        );
        record = result.Attributes;
      } catch (error) {
        if (/** @type {any} */ (error)?.name === "ConditionalCheckFailedException") return { ok: false };
        throw error;
      }
      if (!record?.email || !record?.segmentId) return { ok: false };
      await subscribe({ apiKey, email: record.email, segmentId: record.segmentId });
      return { ok: true, source: record.source };
    },
  };
}
