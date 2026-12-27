/**
 * Who may call which MCP tool, and how often.
 *
 * Every tool runs without a token. A tools/call is limited per hashed source
 * IP in one of three buckets, and ask_smee (the only tool with a model cost)
 * also draws on a global cost budget:
 *
 *   every tool but ask_smee         mcp-read-  120/hour per IP, either tier
 *   ask_smee, anonymous             mcp-ask-    10/hour per IP + budget mcp-anon (40/hour, 150/day)
 *   ask_smee, session token         mcp-        60/hour per IP + budget mcp      (100/hour, 400/day)
 *
 * The anonymous budget is separate from the token tier's, so no amount of IP
 * rotation can spend more than it on Bedrock or crowd out the token tier, and
 * neither touches chat-stream's. A session token (scope mcp, minted on
 * thechrisgrey.com/claude after a human check) is only ever a higher ask_smee
 * allowance. Discovery (initialize, tools/list, ping) and notifications never
 * reach DynamoDB; the function's reserved concurrency is the flood backstop.
 *
 * The action tools (subscribe_newsletter, send_contact_message) share the
 * mcp-read- bucket and then apply their own, much lower limits per IP, per
 * address and per day (tools/subscribeNewsletter.mjs,
 * tools/sendContactMessage.mjs); neither completes anything until the person
 * confirms from their own inbox.
 */

const HOUR = 3600;

/** @param {string | undefined} raw @param {number} fallback */
function positiveInteger(raw, fallback) {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

/**
 * Former tool names that still work, and the tool each one calls. The agent was
 * called Alti until it became SMEE, and clients connected before then hold its
 * old tool name. `tools/list` gives only the current names; a call to an old one
 * runs the same tool under the same limits. The handler resolves the name once
 * (resolveToolName) before anything reads it.
 * @type {ReadonlyMap<string, string>}
 */
const FORMER_TOOL_NAMES = new Map([["ask_alti", "ask_smee"]]);

/** The current name of the tool a client asked for. @param {string} name */
export function resolveToolName(name) {
  return FORMER_TOOL_NAMES.get(name) ?? name;
}

/** The tool with a per-call model cost. */
const MODEL_TOOLS = new Set(["ask_smee"]);
/** Tools that start an action a person completes by email. The rest only read public data. */
const ACTION_TOOLS = new Set(["subscribe_newsletter", "send_contact_message"]);

/**
 * @typedef {{ name: string, prefix: string, maxRequests: number, windowSeconds: number }} RateBucket
 * @typedef {{ service: string, hourly: number, daily: number }} CostBudget
 */

/** @param {NodeJS.ProcessEnv} [env] */
export function accessLimits(env = process.env) {
  return {
    /** @type {RateBucket} */
    read: {
      name: "Read",
      prefix: "mcp-read-",
      maxRequests: positiveInteger(env.MCP_READ_RATE_LIMIT_MAX, 120),
      windowSeconds: HOUR,
    },
    /** @type {RateBucket} */
    askAnonymous: {
      name: "AskAnonymous",
      prefix: "mcp-ask-",
      maxRequests: positiveInteger(env.MCP_ASK_ANON_RATE_LIMIT_MAX, 10),
      windowSeconds: HOUR,
    },
    /** @type {RateBucket} */
    askToken: {
      name: "AskToken",
      // The token tier keeps the prefix and limit it has always had.
      prefix: "mcp-",
      maxRequests: positiveInteger(env.MCP_RATE_LIMIT_MAX, 60),
      windowSeconds: positiveInteger(env.MCP_RATE_LIMIT_WINDOW, HOUR),
    },
    /** @type {{ anonymous: CostBudget, token: CostBudget }} */
    budgets: {
      anonymous: {
        service: "mcp-anon",
        hourly: positiveInteger(env.MCP_ANON_BUDGET_HOURLY, 40),
        daily: positiveInteger(env.MCP_ANON_BUDGET_DAILY, 150),
      },
      token: { service: "mcp", hourly: 100, daily: 400 },
    },
  };
}

/**
 * The bucket and budget a tools/call draws on. An unknown tool name counts as
 * a read: it costs nothing, and the server answers it with an error. An action
 * tool shares the read bucket; its own limits apply inside the tool.
 * @param {string} toolName
 * @param {"anonymous" | "token"} tier
 * @param {ReturnType<typeof accessLimits>} limits
 * @returns {{ kind: "read" | "action" | "model", bucket: RateBucket, budget: CostBudget | null }}
 */
export function accessFor(toolName, tier, limits) {
  if (ACTION_TOOLS.has(toolName)) return { kind: "action", bucket: limits.read, budget: null };
  if (!MODEL_TOOLS.has(toolName)) return { kind: "read", bucket: limits.read, budget: null };
  return tier === "token"
    ? { kind: "model", bucket: limits.askToken, budget: limits.budgets.token }
    : { kind: "model", bucket: limits.askAnonymous, budget: limits.budgets.anonymous };
}

export { secondsUntilWindowEnds } from "lambda-shared/rateLimit";

/**
 * The access terms as one sentence for clients (initialize instructions).
 * @param {ReturnType<typeof accessLimits>} limits @param {string} sessionTokenPage
 */
export function describeAccess(limits, sessionTokenPage) {
  return (
    "Every tool works without authentication. tools/call is rate limited per client address: " +
    `${limits.read.maxRequests} read-tool calls per hour, and ${limits.askAnonymous.maxRequests} ask_smee calls ` +
    `per hour (${limits.askToken.maxRequests} with a session token from ${sessionTokenPage}). ` +
    "A 429 response carries a Retry-After header."
  );
}
