/**
 * The one email-address check the contact form, the newsletter form and the
 * MCP action tools share, so an address one path accepts is never refused by
 * another.
 *
 * It accepts a bare address (addr-spec) only: a local part and a domain of at
 * least two non-empty labels, with none of the characters that make a header
 * value more than one address or a display name (quotes, angle brackets,
 * parentheses, comma, semicolon, colon, backslash, square brackets),
 * whitespace or control characters. So a value it returns can be used as an
 * email's `to` as it is, and never carries a name or a second recipient the
 * caller chose.
 */
export const EMAIL_PATTERN =
  /^[^\s@"<>(),;:\\[\]\p{Cc}]+@[^\s@"<>(),;:\\[\]\p{Cc}.]+(?:\.[^\s@"<>(),;:\\[\]\p{Cc}.]+)+$/u;
export const EMAIL_MAX_LENGTH = 254;

/** Domains whose mailboxes ignore dots in the local part (one Google inbox). */
const GOOGLE_MAIL_DOMAINS = new Set(["gmail.com", "googlemail.com"]);

/**
 * The address trimmed and lowercased, or "" when it is not a plausible address.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeEmailAddress(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return email.length <= EMAIL_MAX_LENGTH && EMAIL_PATTERN.test(email) ? email : "";
}

/**
 * The inbox an address delivers to, for counting requests per person rather
 * than per spelling: the normalized address without a `+tag` (every domain),
 * and for Gmail without the dots in the local part and with googlemail.com
 * folded into gmail.com. So `v.i.c.t.i.m+1@googlemail.com` and
 * `victim@gmail.com` are one inbox. It is a key, never a recipient: mail still
 * goes to the address the person gave. "" when the address is not plausible.
 * @param {unknown} value
 * @returns {string}
 */
export function mailboxKey(value) {
  const email = normalizeEmailAddress(value);
  if (!email) return "";
  const at = email.lastIndexOf("@");
  let local = email.slice(0, at);
  let domain = email.slice(at + 1);
  const plus = local.indexOf("+");
  if (plus > 0) local = local.slice(0, plus);
  if (GOOGLE_MAIL_DOMAINS.has(domain)) {
    local = local.replaceAll(".", "");
    domain = "gmail.com";
  }
  return `${local}@${domain}`;
}
