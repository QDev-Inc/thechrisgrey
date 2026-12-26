import { SITE_ORIGIN } from "lambda-shared/sanityQueries";

/**
 * get_contact_options and draft_contact_message: how an agent reaches
 * Christian on someone's behalf. Neither sends anything. The draft comes back
 * as a prefilled /contact link (a person completes the form's human check and
 * adds their own name and email) and a mailto link, so the message leaves
 * from the sender's own mail or browser, under their own name.
 *
 * The values mirror the site and are held to it by __tests__/contact.test.mjs:
 * the channels in src/data/contact.ts, the intents and the form's anchor in
 * src/data/contactIntents.ts, the field limits in src/hooks/useContactForm.ts
 * (CONTACT_FIELD_LIMITS) and the prefill parameters readContactPrefill reads.
 */

const CONTACT_PAGE_URL = `${SITE_ORIGIN}/contact`;
/** The form heading's id (CONTACT_FORM_ANCHOR): a link without it opens at the hero, a screen above the form. */
export const CONTACT_FORM_ANCHOR = "send-a-message";
const CONTACT_FORM_URL = `${CONTACT_PAGE_URL}#${CONTACT_FORM_ANCHOR}`;
export const DIRECT_EMAIL = "christian.perez@altivum.ai";
export const PHONE_DISPLAY = "(615) 219-9425";
export const PHONE_E164 = "+16152199425";
const REPLY_WINDOW = "24-48 hours";

/** Every direct channel the /contact page lists. */
export const CONTACT_CHANNELS = /** @type {const} */ ([
  { kind: "email", label: "Direct email (Christian Perez)", value: DIRECT_EMAIL, href: `mailto:${DIRECT_EMAIL}` },
  { kind: "phone", label: "Phone", value: PHONE_DISPLAY, href: `tel:${PHONE_E164}` },
  { kind: "email", label: "General inquiries (Altivum)", value: "info@altivum.ai", href: "mailto:info@altivum.ai" },
  {
    kind: "email",
    label: "Altivum Logic services",
    value: "logic@altivum.ai",
    href: "mailto:logic@altivum.ai",
  },
]);

/** The contact form's intents (src/data/contactIntents.ts), with their visible labels. */
export const CONTACT_INTENTS = /** @type {const} */ ([
  { value: "general", label: "General inquiry" },
  { value: "project", label: "Project / QDEV" },
  { value: "speaking", label: "Speaking engagement" },
  { value: "podcast", label: "Podcast invitation" },
  { value: "consulting", label: "Consulting inquiry" },
  { value: "collaboration", label: "Collaboration" },
  { value: "media", label: "Media / press" },
]);
const INTENT_VALUES = CONTACT_INTENTS.map((intent) => intent.value);

/** The form's limits (CONTACT_FIELD_LIMITS); the prefill is cut to them too. */
export const CONTACT_LIMITS = /** @type {const} */ ({ subjectMax: 200, messageMin: 10, messageMax: 5000 });
/** Mail clients truncate or refuse longer mailto links. */
export const MAILTO_MAX_CHARS = 2000;

/** Text without control characters other than line breaks (and none at all in a one-line field). */
function cleanText(/** @type {unknown} */ value, /** @type {boolean} */ multiline) {
  const text = String(value ?? "").replace(/\r\n?/g, "\n");
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const control = code < 0x20 || code === 0x7f;
    if (!control || (multiline && ch === "\n")) out += ch;
    else if (!multiline) out += " ";
  }
  return multiline ? out.trim() : out.replace(/\s+/g, " ").trim();
}

/**
 * The prefilled form link and, when short enough, the mailto link for a draft.
 * @param {{ intent: string, subject: string, message: string }} draft
 * @returns {{ formUrl: string, mailto: string | null }}
 */
export function buildContactLinks({ intent, subject, message }) {
  const params = new URLSearchParams({ intent, subject, message });
  const formUrl = `${CONTACT_PAGE_URL}?${params.toString()}#${CONTACT_FORM_ANCHOR}`;
  const mailto = `mailto:${DIRECT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
  return { formUrl, mailto: mailto.length <= MAILTO_MAX_CHARS ? mailto : null };
}

export function buildGetContactOptionsMcpTool({ metrics } = /** @type {{ metrics?: any }} */ ({})) {
  return {
    name: "get_contact_options",
    title: "Contact options",
    description:
      "How to reach Christian Perez: his direct email and phone, the other inboxes the contact page lists, " +
      "the reasons a message can be about (speaking, podcast, consulting, a project with QDEV, media, ...), " +
      "the contact form's limits, and the usual reply time. Use draft_contact_message to prepare a message. " +
      "No authentication required.",
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    handler: async () => {
      metrics?.record("McpCall_GetContactOptions");
      const lines = [
        "Contact Christian Perez",
        "",
        ...CONTACT_CHANNELS.map((channel) => `- ${channel.label}: ${channel.value}`),
        "",
        `Contact form: ${CONTACT_FORM_URL} (a person completes a human-verification step to send it).`,
        `Reasons to write: ${CONTACT_INTENTS.map((intent) => `${intent.value} (${intent.label})`).join(", ")}.`,
        `Form limits: subject up to ${CONTACT_LIMITS.subjectMax} characters, message ${CONTACT_LIMITS.messageMin}-${CONTACT_LIMITS.messageMax} characters.`,
        `He usually replies within ${REPLY_WINDOW}.`,
        "",
        "draft_contact_message returns a prefilled form link and a mailto link; nothing is sent until the sender sends it.",
      ];
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: {
          name: "Christian Perez",
          channels: CONTACT_CHANNELS,
          contactForm: { url: CONTACT_FORM_URL, humanVerification: true, limits: CONTACT_LIMITS },
          intents: CONTACT_INTENTS,
          replyWindow: REPLY_WINDOW,
        },
      };
    },
  };
}

export function buildDraftContactMessageMcpTool({ metrics } = /** @type {{ metrics?: any }} */ ({})) {
  return {
    name: "draft_contact_message",
    title: "Draft a contact message",
    description:
      "Prepare a message to Christian Perez without sending it. Returns a link to thechrisgrey.com/contact " +
      "with the reason, subject and message filled in (the sender adds their name and email and passes a " +
      `human check to send) and a mailto link to ${DIRECT_EMAIL} for sending from the sender's own mail. ` +
      "Never invent the sender's identity or details. No authentication required; nothing is sent.",
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        intent: {
          type: "string",
          enum: INTENT_VALUES,
          default: "general",
          description:
            "What the message is about. project: a project or product with QDEV INC; consulting: Altivum Logic services",
        },
        subject: {
          type: "string",
          minLength: 1,
          maxLength: CONTACT_LIMITS.subjectMax,
          description: "A short subject line",
        },
        message: {
          type: "string",
          minLength: CONTACT_LIMITS.messageMin,
          maxLength: CONTACT_LIMITS.messageMax,
          description: "The message body, in the sender's words",
        },
      },
      required: ["subject", "message"],
      additionalProperties: false,
    },
    handler: async (/** @type {{ arguments: any }} */ { arguments: args }) => {
      const intent = args?.intent === undefined ? "general" : args.intent;
      if (!(/** @type {readonly string[]} */ (INTENT_VALUES).includes(intent))) {
        return {
          isError: true,
          content: [{ type: "text", text: `intent must be one of: ${INTENT_VALUES.join(", ")}.` }],
        };
      }
      const subject = cleanText(args?.subject, false);
      const message = cleanText(args?.message, true);
      if (subject.length < 1 || subject.length > CONTACT_LIMITS.subjectMax) {
        return {
          isError: true,
          content: [{ type: "text", text: `subject must be 1-${CONTACT_LIMITS.subjectMax} characters.` }],
        };
      }
      if (message.length < CONTACT_LIMITS.messageMin || message.length > CONTACT_LIMITS.messageMax) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `message must be ${CONTACT_LIMITS.messageMin}-${CONTACT_LIMITS.messageMax} characters.`,
            },
          ],
        };
      }
      metrics?.record("McpCall_DraftContactMessage");
      const { formUrl, mailto } = buildContactLinks({ intent, subject, message });
      const label = CONTACT_INTENTS.find((entry) => entry.value === intent)?.label ?? intent;
      const lines = [
        `Draft prepared (${label}). Nothing has been sent.`,
        "",
        `Prefilled contact form: ${formUrl}`,
        "  The sender adds their name and email and completes the human check to send it.",
        mailto
          ? `Email instead: ${mailto}`
          : `Email instead: the message is too long for a mailto link; send it to ${DIRECT_EMAIL} from the sender's own mail.`,
        "",
        `Christian usually replies within ${REPLY_WINDOW}.`,
      ];
      return {
        content: [{ type: "text", text: lines.join("\n") }],
        structuredContent: { sent: false, intent, subject, message, formUrl, mailto, to: DIRECT_EMAIL },
      };
    },
  };
}
