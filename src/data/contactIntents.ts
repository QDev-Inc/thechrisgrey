/**
 * What a visitor can be reaching out about: the "I'm Reaching Out About"
 * select on /contact, the label on Alti's message-draft card, and the
 * `?intent=` a contextual CTA preselects.
 *
 * Alti's `draft_message` tool hard-codes the same values in its zod enum
 * (`lambda/chat-stream/tools/draftMessage.mjs`). The Lambda cannot import this
 * TypeScript module, so `lambda/chat-stream/__tests__/contact-intents-drift.test.mjs`
 * reads this file as text and fails if the two lists differ. Add or remove an
 * intent in both places. The contact backend carries the chosen intent's label
 * in its free-text `details`, so it needs no change.
 */
export const CONTACT_INTENTS = [
  { value: 'general', label: 'General inquiry' },
  { value: 'project', label: 'Project / QDEV' },
  { value: 'speaking', label: 'Speaking engagement' },
  { value: 'podcast', label: 'Podcast invitation' },
  { value: 'consulting', label: 'Consulting inquiry' },
  { value: 'collaboration', label: 'Collaboration' },
  { value: 'media', label: 'Media / press' },
] as const;

export type ContactIntent = (typeof CONTACT_INTENTS)[number]['value'];

export const isContactIntent = (value: unknown): value is ContactIntent =>
  typeof value === 'string' && CONTACT_INTENTS.some((intent) => intent.value === value);

/** The visible label for an intent, or undefined for a value outside the list. */
export const contactIntentLabel = (value: unknown): string | undefined =>
  CONTACT_INTENTS.find((intent) => intent.value === value)?.label;

/** The /contact URL with `intent` preselected in the form. */
export const contactHref = (intent: ContactIntent): string => `/contact?intent=${intent}`;
