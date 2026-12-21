/** Resend's REST API, used by the contact, newsletter and MCP Lambdas. */
export const RESEND_API_URL = "https://api.resend.com";

/**
 * The Resend API key from its Secrets Manager value: either a JSON object with
 * `RESEND_API_KEY` or, for a minimal setup, the plaintext key itself.
 * @param {string} secret
 * @returns {string}
 */
export function extractResendApiKey(secret) {
  try {
    const parsed = JSON.parse(secret);
    if (typeof parsed?.RESEND_API_KEY === "string" && parsed.RESEND_API_KEY) return parsed.RESEND_API_KEY;
  } catch {
    // Plaintext API keys are supported for a minimal Secrets Manager setup.
  }
  return secret;
}

/**
 * Escape text for an HTML email body or page.
 * @param {string} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return value.replace(
    /[&<>'"]/g,
    (char) =>
      /** @type {Record<string, string>} */ ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      })[char],
  );
}
