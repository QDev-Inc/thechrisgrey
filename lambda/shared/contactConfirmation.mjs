import { createHash, randomBytes } from "node:crypto";
import { RESEND_API_URL, escapeHtml } from "./resend.mjs";

/**
 * Sender confirmation for contact messages an AI agent sends through the MCP
 * `send_contact_message` tool.
 *
 * The tool stores the message as pending (keyed by the SHA-256 of a single-use
 * 256-bit token, with a 24-hour TTL, in the newsletter confirmation table) and
 * emails the stated sender a link. The email carries no text from the request
 * (only the topic label from a fixed list), so the tool cannot be used to
 * relay content to a third party's inbox. The link opens a review page on the
 * contact Lambda, which shows the message; only the sender's press of Send
 * delivers it to Christian. Delivery claims the record with a short lease, so
 * a failed send can be retried from the same link and a double press sends
 * once; a delivered record keeps no message or address.
 *
 * @typedef {import("./contactMessage.mjs").ContactMessage} ContactMessage
 * @typedef {{ send: (command: any) => Promise<any> }} DocClient
 * @typedef {new (input: any) => any} CommandConstructor
 */

export const CONTACT_CONFIRMATION_TTL_SECONDS = 86400;
const CLAIM_LEASE_SECONDS = 60;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const MESSAGE_FIELDS = ["name", "email", "message", "subject", "details"];

/** @param {unknown} value @returns {value is string} */
export const isContactConfirmationToken = (value) => typeof value === "string" && TOKEN_PATTERN.test(value);

/** @param {string} token */
const recordKey = (token) => `contact-confirmation-${createHash("sha256").update(token).digest("hex")}`;

/** The Resend idempotency key for delivering one confirmed message. @param {string} token */
export const contactDeliveryKey = (token) => recordKey(token);

/** @param {Record<string, any> | undefined} record @returns {ContactMessage | null} */
function toContactMessage(record) {
  if (!record || typeof record.email !== "string" || typeof record.message !== "string") return null;
  /** @type {Record<string, string>} */
  const contact = {};
  for (const field of MESSAGE_FIELDS) {
    if (typeof record[field] === "string" && record[field]) contact[field] = record[field];
  }
  return /** @type {ContactMessage} */ (/** @type {unknown} */ (contact));
}

/** @param {unknown} error */
const isConditionFailure = (error) => /** @type {any} */ (error)?.name === "ConditionalCheckFailedException";

/**
 * @param {{
 *   client: DocClient,
 *   commands: { PutCommand?: CommandConstructor, GetCommand?: CommandConstructor, UpdateCommand?: CommandConstructor },
 *   table: string,
 *   nowSeconds?: () => number,
 * }} options
 */
export function createContactConfirmationStore({
  client,
  commands,
  table,
  nowSeconds = () => Math.floor(Date.now() / 1000),
}) {
  /** @param {"PutCommand" | "GetCommand" | "UpdateCommand"} name */
  const command = (name) => {
    const Command = commands[name];
    if (!table || !Command) throw new Error("contact_confirmation_configuration_missing");
    return Command;
  };

  return {
    /**
     * Store a validated message as pending and return its token.
     * @param {ContactMessage} contact
     * @returns {Promise<string>}
     */
    async create(contact) {
      const PutCommand = command("PutCommand");
      const token = randomBytes(32).toString("base64url");
      await client.send(
        new PutCommand({
          TableName: table,
          Item: {
            pk: recordKey(token),
            kind: "contact",
            ...contact,
            ttl: nowSeconds() + CONTACT_CONFIRMATION_TTL_SECONDS,
          },
          ConditionExpression: "attribute_not_exists(pk)",
        }),
      );
      return token;
    },

    /**
     * The pending message for review, or null when the token is unknown,
     * expired or already delivered. Reading does not consume it.
     * @param {unknown} token
     * @returns {Promise<ContactMessage | null>}
     */
    async read(token) {
      if (!isContactConfirmationToken(token)) return null;
      const GetCommand = command("GetCommand");
      const result = await client.send(
        new GetCommand({ TableName: table, Key: { pk: recordKey(token) }, ConsistentRead: true }),
      );
      const record = result?.Item;
      if (!record || record.deliveredAt || !(Number(record.ttl) > nowSeconds())) return null;
      return toContactMessage(record);
    },

    /**
     * Take the pending message for delivery. Null when it is unknown, expired,
     * delivered, or being delivered by another request right now.
     * @param {unknown} token
     * @returns {Promise<ContactMessage | null>}
     */
    async claim(token) {
      if (!isContactConfirmationToken(token)) return null;
      const UpdateCommand = command("UpdateCommand");
      const now = nowSeconds();
      try {
        const result = await client.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk: recordKey(token) },
            UpdateExpression: "SET claimedAt = :now",
            ConditionExpression:
              "attribute_exists(email) AND attribute_not_exists(deliveredAt) AND #ttl > :now AND " +
              "(attribute_not_exists(claimedAt) OR claimedAt < :stale)",
            ExpressionAttributeNames: { "#ttl": "ttl" },
            ExpressionAttributeValues: { ":now": now, ":stale": now - CLAIM_LEASE_SECONDS },
            ReturnValues: "ALL_NEW",
          }),
        );
        return toContactMessage(result?.Attributes);
      } catch (error) {
        if (isConditionFailure(error)) return null;
        throw error;
      }
    },

    /**
     * Mark a claimed message delivered and drop its content and address.
     * @param {string} token
     */
    async complete(token) {
      const UpdateCommand = command("UpdateCommand");
      /** @type {Record<string, string>} */
      const names = {};
      MESSAGE_FIELDS.forEach((field, index) => {
        names[`#f${index}`] = field;
      });
      await client.send(
        new UpdateCommand({
          TableName: table,
          Key: { pk: recordKey(token) },
          UpdateExpression: `SET deliveredAt = :now REMOVE claimedAt, ${Object.keys(names).join(", ")}`,
          ExpressionAttributeNames: names,
          ExpressionAttributeValues: { ":now": nowSeconds() },
        }),
      );
    },

    /**
     * Give a claim back after a failed delivery so the link works again.
     * @param {string} token
     */
    async release(token) {
      const UpdateCommand = command("UpdateCommand");
      try {
        await client.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk: recordKey(token) },
            UpdateExpression: "REMOVE claimedAt",
            ConditionExpression: "attribute_exists(pk) AND attribute_not_exists(deliveredAt)",
          }),
        );
      } catch (error) {
        if (!isConditionFailure(error)) throw error;
      }
    },
  };
}

/**
 * Email the stated sender the link that reviews and sends their message. The
 * email holds no text from the request: the topic is a label from the fixed
 * intent list, and the message itself appears only on the review page.
 *
 * @param {{
 *   apiKey: string,
 *   from: string,
 *   to: string,
 *   confirmUrl: string,
 *   token: string,
 *   topic?: string,
 *   fetchImpl?: typeof fetch,
 * }} options
 */
export async function sendContactConfirmationEmail({ apiKey, from, to, confirmUrl, token, topic, fetchImpl = fetch }) {
  const url = new URL(confirmUrl);
  url.searchParams.set("token", token);
  const topicLine = topic ? `Topic: ${topic}\n\n` : "";
  const intro =
    "An AI agent asked to send a message to Christian Perez through thechrisgrey.com, with this address as the sender. Nothing has been sent.";
  const expiry =
    "The link expires in 24 hours. If you did not ask an AI agent to contact Christian, ignore this email and nothing will be sent.";
  const response = await fetchImpl(`${RESEND_API_URL}/emails`, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": `confirm-${recordKey(token)}`,
    },
    body: JSON.stringify({
      from,
      to: [to],
      subject: "Confirm your message to Christian Perez",
      text: `${intro}\n\n${topicLine}Review the message and send it:\n${url.href}\n\n${expiry}`,
      html: `<p>${intro}</p>${topic ? `<p>Topic: ${escapeHtml(topic)}</p>` : ""}<p><a href="${url.href}">Review the message and send it</a></p><p>${expiry}</p>`,
      tags: [{ name: "source", value: "thechrisgrey-contact-agent-confirm" }],
    }),
  });
  if (!response.ok) throw new Error(`resend_email_${response.status}`);
}
