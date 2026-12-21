import { normalizeEmailAddress } from "./emailAddress.mjs";
import { RESEND_API_URL, escapeHtml } from "./resend.mjs";

/**
 * A contact message as it is delivered to Christian: the /contact form's
 * fields after validation. The contact Lambda (the form) and the MCP
 * `send_contact_message` tool both go through `validateContactBody`, so an
 * agent can send nothing the form would refuse.
 *
 * @typedef {{ name: string, email: string, message: string, subject?: string, details?: string }} ContactMessage
 */

export const CONTACT_LIMITS = Object.freeze({
  name: { min: 2, max: 100 },
  message: { min: 10, max: 5000 },
  subject: { max: 200 },
  details: { max: 1000 },
});

/**
 * The validated message, or null when any field breaks the form's limits.
 * @param {any} body
 * @returns {ContactMessage | null}
 */
export function validateContactBody(body) {
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = normalizeEmailAddress(body?.email);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (name.length < CONTACT_LIMITS.name.min || name.length > CONTACT_LIMITS.name.max) return null;
  if (!email) return null;
  if (message.length < CONTACT_LIMITS.message.min || message.length > CONTACT_LIMITS.message.max) return null;
  const subject = typeof body?.subject === "string" ? body.subject.trim().replace(/[\r\n]/g, " ") : "";
  const details = typeof body?.details === "string" ? body.details.trim() : "";
  if (subject.length > CONTACT_LIMITS.subject.max || details.length > CONTACT_LIMITS.details.max) return null;
  return { name, email, message, ...(subject ? { subject } : {}), ...(details ? { details } : {}) };
}

/** The subject tag on every message an AI agent sent for its sender. */
export const AGENT_SUBJECT_TAG = "[via AI agent]";

/**
 * Deliver a contact message to Christian through Resend, with the sender as
 * Reply-To. `viaAgent` marks a message an AI agent sent and its sender then
 * confirmed from their inbox: the subject is tagged and the body says so.
 *
 * @param {{
 *   apiKey: string,
 *   from: string,
 *   recipient: string,
 *   contact: ContactMessage,
 *   requestId: string,
 *   idempotencyKey?: string,
 *   viaAgent?: boolean,
 *   fetchImpl?: typeof fetch,
 * }} options
 */
export async function sendContactEmail({
  apiKey,
  from,
  recipient,
  contact,
  requestId,
  idempotencyKey = `contact-${requestId}`,
  viaAgent = false,
  fetchImpl = fetch,
}) {
  const baseSubject = contact.subject || `Website inquiry from ${contact.name}`;
  const provenance = viaAgent
    ? "Sent through an AI agent with thechrisgrey.com's MCP server. The sender confirmed it from their inbox.\n"
    : "";
  const response = await fetchImpl(`${RESEND_API_URL}/emails`, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify({
      from,
      to: [recipient],
      reply_to: contact.email,
      subject: viaAgent ? `${AGENT_SUBJECT_TAG} ${baseSubject}` : baseSubject,
      text: `${provenance}Name: ${contact.name}\nEmail: ${contact.email}\n${contact.details || ""}\n\n${contact.message}`,
      html: `${provenance ? `<p><em>${escapeHtml(provenance.trim())}</em></p>` : ""}<p><strong>Name:</strong> ${escapeHtml(contact.name)}</p><p><strong>Email:</strong> ${escapeHtml(contact.email)}</p><hr><pre style="white-space:pre-wrap;font:inherit">${escapeHtml(contact.details || "")}\n\n${escapeHtml(contact.message)}</pre>`,
      tags: [{ name: "source", value: viaAgent ? "thechrisgrey-contact-agent" : "thechrisgrey-contact" }],
    }),
  });
  if (!response.ok) throw new Error(`resend_email_${response.status}`);
}
