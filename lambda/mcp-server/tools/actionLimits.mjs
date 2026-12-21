import { secondsUntilWindowEnds } from "lambda-shared/rateLimit";

/**
 * The limits of the MCP tools that email someone (subscribe_newsletter,
 * send_contact_message). They have no Turnstile, so these limits are what
 * stand between them and a confirmation-email flood to someone else's inbox:
 * per client IP, per inbox, and a site-wide daily cap, checked in that order.
 *
 * The inbox is counted by `mailboxKey`, so the spellings of one inbox (a
 * `+tag`, Gmail's dots, googlemail.com) share one allowance. The windows are
 * checkRateLimit's fixed, epoch-aligned windows, so a day is a UTC day and a
 * refusal's `retryAfterSeconds` is the time left in its window.
 *
 * A call that ends up sending nothing (a later limit refuses it, or the email
 * cannot be sent) gives back what it spent, except its per-IP request: the
 * caller's retry is never refused for an email that was not sent, and the
 * per-IP limit still bounds how often anyone can try.
 */

/** @typedef {{ key: string, prefix: string, maxRequests: number, windowSeconds: number }} LimitRequest */
/** @typedef {(request: LimitRequest) => Promise<{ allowed: boolean, remaining: number }>} CheckLimit */
/** @typedef {(request: { key: string, prefix: string, windowSeconds: number }) => Promise<unknown>} ReleaseLimit */
/** @typedef {{ prefix: string, maxRequests: number, windowSeconds: number }} Limit */
/** @typedef {{ perIp: Limit, perAddress: Limit, daily: Limit }} ActionLimits */
/** @typedef {{ limit: keyof ActionLimits, unavailable: boolean, retryAfterSeconds: number }} Refusal */

/**
 * Spend one request from each limit, or stop at the first that refuses.
 *
 * @param {{
 *   checkLimit: CheckLimit,
 *   releaseLimit: ReleaseLimit,
 *   limits: ActionLimits,
 *   sourceIp: string | undefined,
 *   mailbox: string,
 * }} options
 * @returns {Promise<{ refusal: Refusal, giveBack?: undefined } | { refusal: null, giveBack: () => Promise<void> }>}
 */
export async function spendActionLimits({ checkLimit, releaseLimit, limits, sourceIp, mailbox }) {
  /** @type {[keyof ActionLimits, string][]} */
  const spent = [];
  const giveBack = async () => {
    await Promise.allSettled(
      spent.map(([name, key]) =>
        releaseLimit({ key, prefix: limits[name].prefix, windowSeconds: limits[name].windowSeconds }),
      ),
    );
  };

  for (const [name, key] of /** @type {[keyof ActionLimits, string][]} */ ([
    ["perIp", sourceIp || "unknown"],
    ["perAddress", mailbox],
    ["daily", "global"],
  ])) {
    const result = await checkLimit({ key, ...limits[name] });
    if (result.allowed) {
      if (name !== "perIp") spent.push([name, key]);
      continue;
    }
    await giveBack();
    return {
      refusal: {
        limit: name,
        unavailable: result.remaining === -1,
        retryAfterSeconds: secondsUntilWindowEnds(limits[name].windowSeconds),
      },
    };
  }
  return { refusal: null, giveBack };
}
