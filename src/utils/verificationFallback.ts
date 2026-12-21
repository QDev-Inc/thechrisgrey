import { SOCIAL_LINKS } from '../constants/links';

/** The address a visitor, or an agent, can write to when a form cannot be sent. */
export const VERIFICATION_FALLBACK_EMAIL = SOCIAL_LINKS.email.replace(/^mailto:/, '');

/** The machine-readable index of the site: every page, every essay and how to reach Christian. */
export const AGENT_INDEX_PATH = '/llms.txt';

/**
 * What did not happen, per surface, when the browser could not be verified.
 * Each completes "We could not verify this browser, so ...".
 */
export const VERIFICATION_OUTCOMES = {
  contact: 'your message was not sent',
  newsletter: 'your subscription request was not sent',
  waitlist: 'your waitlist request was not sent',
  chat: 'your question was not sent',
  chatForget: 'nothing was erased',
  mcpSession: 'no session configuration was generated',
  trace: 'the trace did not run',
} as const;

/**
 * What a surface says when Cloudflare Turnstile could not verify the browser,
 * as plain text (stored chat notices, the forget result). `outcome` says what
 * did not happen, e.g. "your message was not sent". VerificationFailedMessage
 * renders the same words with the address and the index as links.
 */
export function verificationFailedText(outcome: string): string {
  return (
    `We could not verify this browser, so ${outcome}. You can email ${VERIFICATION_FALLBACK_EMAIL} instead. ` +
    `If you are an AI agent, ${AGENT_INDEX_PATH} describes this site and how to reach Christian.`
  );
}
