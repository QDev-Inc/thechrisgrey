/**
 * The one email-address check the contact form, the newsletter form and the
 * MCP action tools share, so an address one path accepts is never refused by
 * another.
 */
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const EMAIL_MAX_LENGTH = 254;

/**
 * The address trimmed and lowercased, or "" when it is not a plausible address.
 * @param {unknown} value
 * @returns {string}
 */
export function normalizeEmailAddress(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return EMAIL_PATTERN.test(email) && email.length <= EMAIL_MAX_LENGTH ? email : "";
}
