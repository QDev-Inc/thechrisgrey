/**
 * An in-memory stand-in for the DynamoDB limiter the action tools are wired to
 * (checkRateLimit / releaseRateLimit): it counts every check in its prefix,
 * key and fixed, epoch-aligned window, refuses past maxRequests, and a release
 * gives one back. `deny` refuses every check of one prefix; `unavailable`
 * answers as a limiter that cannot reach its table.
 *
 * @param {{ deny?: string | null, unavailable?: boolean }} [options]
 */
export function createMemoryLimiter({ deny = null, unavailable = false } = {}) {
  /** @type {Map<string, number>} */
  const counts = new Map();
  /** @type {any[]} */
  const calls = [];
  /** @type {any[]} */
  const releases = [];
  const row = (/** @type {string} */ prefix, /** @type {string} */ key, /** @type {number} */ windowSeconds) => {
    const now = Math.floor(Date.now() / 1000);
    return `${prefix}${key}@${now - (now % windowSeconds)}`;
  };
  return {
    calls,
    releases,
    /** The count in the current window of one prefix and key. */
    count: (/** @type {{ prefix: string, windowSeconds: number }} */ limit, /** @type {string} */ key) =>
      counts.get(row(limit.prefix, key, limit.windowSeconds)) ?? 0,
    checkLimit: async (/** @type {any} */ request) => {
      calls.push(request);
      if (unavailable) return { allowed: false, remaining: -1 };
      const id = row(request.prefix, request.key, request.windowSeconds);
      const count = (counts.get(id) ?? 0) + 1;
      counts.set(id, count);
      if (request.prefix === deny || count > request.maxRequests) return { allowed: false, remaining: 0 };
      return { allowed: true, remaining: request.maxRequests - count };
    },
    releaseLimit: async (/** @type {any} */ request) => {
      releases.push(request);
      const id = row(request.prefix, request.key, request.windowSeconds);
      const count = counts.get(id) ?? 0;
      if (count > 0) counts.set(id, count - 1);
      return count > 0;
    },
  };
}
