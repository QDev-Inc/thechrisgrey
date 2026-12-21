import { createHash } from "crypto";
import { createLogger } from "./logger.mjs";

/** @param {any} client @param {any} Command @param {{ table: string, service: string, hourly: number, daily: number, requestId: string }} options */
export async function checkCostBudget(client, Command, { table, service, hourly, daily, requestId }) {
  for (const [windowSeconds, maxRequests] of [
    [3600, hourly],
    [86400, daily],
  ]) {
    const result = await checkRateLimit(client, Command, {
      table,
      ip: "global",
      prefix: `${service}-budget-${windowSeconds}-`,
      maxRequests,
      windowSeconds,
      ttlBuffer: 3600,
      requestId,
    });
    if (!result.allowed) return false;
  }
  return true;
}

const fallbackLog = createLogger(null, { service: "rate-limit" });

/** The row a key counts in: the prefix and the SHA-256 of the key, never the key. */
function rateLimitKey(/** @type {string} */ prefix, /** @type {string} */ ip) {
  const ipHash = createHash("sha256")
    .update(ip || "unknown")
    .digest("hex");
  return prefix ? `${prefix}${ipHash}` : ipHash;
}

/** The start of the fixed, epoch-aligned window that holds now. */
function currentWindowStart(/** @type {number} */ windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  return now - (now % windowSeconds);
}

/**
 * Atomic DynamoDB-based rate limiter with fixed windows.
 *
 * Uses ADD + ConditionExpression for race-condition-free counting.
 * Denies requests when storage is unavailable unless a telemetry caller explicitly opts out.
 *
 * @param {any} docClient - Injected DynamoDBDocumentClient (duck-typed: must have .send)
 * @param {any} UpdateCommand - Injected UpdateCommand constructor
 * @param {object} opts
 * @param {string} opts.table        - DynamoDB table name
 * @param {string} opts.ip           - Client IP address
 * @param {string} [opts.prefix=""]  - PK prefix (e.g. "metrics-vitals-", "kb-builder-")
 * @param {number} opts.maxRequests  - Max requests allowed per window
 * @param {number} opts.windowSeconds - Window length in seconds
 * @param {number} [opts.ttlBuffer=300] - Extra seconds before TTL deletes the row
 * @param {string|null} [opts.requestId=null] - If set, errors are logged as structured JSON with this ID
 * @param {boolean} [opts.failOpen=false]
 * @returns {Promise<{ allowed: boolean, remaining: number }>}
 */
export async function checkRateLimit(
  docClient,
  UpdateCommand,
  { table, ip, prefix = "", maxRequests, windowSeconds, ttlBuffer = 300, requestId = null, failOpen = false },
) {
  const pk = rateLimitKey(prefix, ip);
  const windowStart = currentWindowStart(windowSeconds);

  const increment = async () => {
    const result = await docClient.send(
      new UpdateCommand({
        TableName: table,
        Key: { pk },
        UpdateExpression: "ADD requestCount :inc SET #ttl = :ttl, windowStart = if_not_exists(windowStart, :ws)",
        ConditionExpression: "attribute_not_exists(pk) OR windowStart = :ws",
        ExpressionAttributeNames: { "#ttl": "ttl" },
        ExpressionAttributeValues: {
          ":inc": 1,
          ":ws": windowStart,
          ":ttl": windowStart + windowSeconds + ttlBuffer,
        },
        ReturnValues: "ALL_NEW",
      }),
    );

    const count = result.Attributes?.requestCount ?? 1;
    if (count > maxRequests) {
      return { allowed: false, remaining: 0 };
    }
    return { allowed: true, remaining: maxRequests - count };
  };
  const unavailable = () => ({ allowed: failOpen, remaining: -1 });
  try {
    return await increment();
  } catch (error) {
    const errName = error instanceof Error ? error.name : String(error);
    if (errName === "ConditionalCheckFailedException") {
      try {
        await docClient.send(
          new UpdateCommand({
            TableName: table,
            Key: { pk },
            UpdateExpression: "SET requestCount = :one, windowStart = :ws, #ttl = :ttl",
            ConditionExpression: "windowStart < :ws",
            ExpressionAttributeNames: { "#ttl": "ttl" },
            ExpressionAttributeValues: {
              ":one": 1,
              ":ws": windowStart,
              ":ttl": windowStart + windowSeconds + ttlBuffer,
            },
          }),
        );
        return { allowed: true, remaining: maxRequests - 1 };
      } catch (resetError) {
        if (resetError instanceof Error && resetError.name === "ConditionalCheckFailedException") {
          try {
            return await increment();
          } catch {
            return unavailable();
          }
        }
        return unavailable();
      }
    }
    if (requestId) {
      const log = createLogger(requestId, { service: "rate-limit" });
      log.error("rate_limit_error", { error: errName });
    } else {
      fallbackLog.error("rate_limit_error", { error: errName });
    }
    return unavailable();
  }
}

/**
 * Seconds until a fixed window (aligned to the epoch, as checkRateLimit aligns
 * it) starts over: the Retry-After of a request refused in it.
 * @param {number} windowSeconds @param {number} [nowMs]
 * @returns {number}
 */
export function secondsUntilWindowEnds(windowSeconds, nowMs = Date.now()) {
  const now = Math.floor(nowMs / 1000);
  return Math.max(1, windowSeconds - (now % windowSeconds));
}

/**
 * Give back one request that checkRateLimit counted and allowed, for work that
 * then did nothing (a confirmation email that could not be sent), so the
 * caller's retry is not refused for a request that never happened. It only
 * decrements the current window's row, never below zero: once the window has
 * moved on there is nothing to give back. It never throws; a release that
 * fails leaves the request counted, which is the safe side.
 *
 * @param {any} docClient @param {any} UpdateCommand
 * @param {{ table: string, ip: string, prefix?: string, windowSeconds: number, requestId?: string | null }} opts
 * @returns {Promise<boolean>} whether a request was given back
 */
export async function releaseRateLimit(
  docClient,
  UpdateCommand,
  { table, ip, prefix = "", windowSeconds, requestId = null },
) {
  try {
    await docClient.send(
      new UpdateCommand({
        TableName: table,
        Key: { pk: rateLimitKey(prefix, ip) },
        UpdateExpression: "ADD requestCount :dec",
        ConditionExpression: "windowStart = :ws AND requestCount > :zero",
        ExpressionAttributeValues: { ":dec": -1, ":ws": currentWindowStart(windowSeconds), ":zero": 0 },
      }),
    );
    return true;
  } catch (error) {
    const errName = error instanceof Error ? error.name : String(error);
    if (errName !== "ConditionalCheckFailedException") {
      (requestId ? createLogger(requestId, { service: "rate-limit" }) : fallbackLog).error("rate_limit_release_error", {
        error: errName,
      });
    }
    return false;
  }
}
