import { escapeHtml } from "lambda-shared/resend";

/**
 * The pages a sender sees on the contact Lambda when they open the link in a
 * message an AI agent sent for them: a review page with one Send button, and
 * the outcome pages. They load nothing: no script, image, font or stylesheet
 * leaves the page (the CSP forbids it), so the token in the URL cannot leak
 * through a Referer, and the only request the page can make is the form's
 * POST back to this same Lambda.
 *
 * @typedef {import("lambda-shared/contactMessage").ContactMessage} ContactMessage
 */

const PAGE_HEADERS = Object.freeze({
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
});

const STYLE = `
  :root { color-scheme: light dark; --ink: #0a0a0a; --paper: #f3f2ee; --accent: #cc1709; }
  body { margin: 0; background: var(--paper); color: var(--ink); font: 17px/1.55 system-ui, -apple-system, "Segoe UI", Arial, sans-serif; }
  main { max-width: 40rem; margin: 0 auto; padding: 3rem 1rem 4rem; }
  h1 { font-size: 1.75rem; line-height: 1.15; margin: 0 0 1rem; text-transform: uppercase; letter-spacing: 0.01em; }
  .notice { border-left: 4px solid var(--accent); padding: 0.25rem 0 0.25rem 1rem; }
  dl { border-top: 1px solid currentColor; margin: 1.5rem 0; }
  dt { font: 600 0.75rem/1.4 ui-monospace, Menlo, monospace; text-transform: uppercase; letter-spacing: 0.08em; margin-top: 1rem; }
  dd { margin: 0.25rem 0 0; white-space: pre-wrap; overflow-wrap: anywhere; }
  button { font: inherit; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; background: var(--accent); color: #fff; border: 0; padding: 0.9rem 1.4rem; min-height: 48px; cursor: pointer; }
  button:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
  a { color: var(--accent); }
  @media (prefers-color-scheme: dark) {
    :root { --ink: #f3f2ee; --paper: #0a0a0a; --accent: #ff3120; }
    button { color: #0a0a0a; }
  }
`;

/**
 * @param {number} statusCode
 * @param {string} title
 * @param {string} body - trusted HTML; every value in it is escaped by the caller
 */
function page(statusCode, title, body) {
  return {
    statusCode,
    headers: { ...PAGE_HEADERS },
    body: `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main><h1>${escapeHtml(title)}</h1>${body}</main></body></html>`,
  };
}

/** @param {string} label @param {string | undefined} value */
const row = (label, value) => (value ? `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>` : "");

/**
 * The review page: the message as it will be delivered, and Send.
 *
 * Whoever called the agent wrote every value on it, and anyone can name any
 * address as the sender, so the page never presents the text as the reader's
 * or as anyone's identity: it says first, above the text, that someone asked
 * an agent to send it using this address and that ignoring it sends nothing,
 * and it labels the name as the one the request gives, not as "From".
 * @param {ContactMessage} contact
 * @param {string} token
 */
export function reviewPage(contact, token) {
  return page(
    200,
    "Review a message to Christian Perez",
    `<p class="notice"><strong>Someone asked an AI agent to send the message below to Christian Perez, giving your email address (${escapeHtml(contact.email)}) as the sender.</strong> If that was not you, ignore it: close this page and nothing is sent. The request expires in 24 hours.</p>
<p>Nothing has been sent yet. Send it only if you asked for it and it says what you mean. Christian will reply to your address.</p>
<dl>${row("Name in the request", contact.name)}${row("Subject", contact.subject)}${row("Details", contact.details)}${row("Message to Christian Perez", contact.message)}</dl>
<form method="post" action="/confirm"><input type="hidden" name="token" value="${escapeHtml(token)}"><button type="submit">Send this message</button></form>`,
  );
}

/** @param {string} email */
export function sentPage(email) {
  return page(
    200,
    "Message sent",
    `<p>Your message is on its way to Christian Perez. He will reply to ${escapeHtml(email)}.</p><p><a href="https://thechrisgrey.com/">thechrisgrey.com</a></p>`,
  );
}

export function goneLinkPage() {
  return page(
    410,
    "This link no longer works",
    `<p>The message was already sent, or the link expired (links last 24 hours). Ask the agent to send it again, or write to Christian from <a href="https://thechrisgrey.com/contact">thechrisgrey.com/contact</a>.</p>`,
  );
}

export function rateLimitedPage() {
  return page(429, "Too many attempts", "<p>Wait a few minutes, then open the link from your email again.</p>");
}

export function deliveryFailedPage() {
  return page(
    502,
    "Your message was not sent",
    "<p>The email service did not accept it. Nothing was lost: open the link from your email again in a few minutes and press Send.</p>",
  );
}

export function unavailablePage() {
  return page(
    503,
    "Sending is unavailable",
    `<p>Try again later, or write to Christian from <a href="https://thechrisgrey.com/contact">thechrisgrey.com/contact</a>.</p>`,
  );
}
