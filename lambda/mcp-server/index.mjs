import crypto from "node:crypto";
import { createClient as createSanityClient } from "@sanity/client";
import { BedrockAgentRuntimeClient, RetrieveCommand } from "@aws-sdk/client-bedrock-agent-runtime";
import { ApplyGuardrailCommand, BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { createInferenceClient } from "lambda-shared/inference";
import { createKnowledgeClient } from "lambda-shared/knowledge";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { checkRateLimit, checkCostBudget } from "lambda-shared/rateLimit";
import { createLogger } from "lambda-shared/logger";
import { verifySessionToken } from "lambda-shared/sessionToken";
import { MetricsCollector } from "lambda-shared/metrics";
import { setRequestContext, captureError, addBreadcrumb, flushSentry } from "lambda-shared/errorTracking";
import { captureProductEvent, flushProductAnalytics } from "lambda-shared/productAnalytics";
import { CloudWatchClient } from "@aws-sdk/client-cloudwatch";
import { SERVER_INSTRUCTIONS, buildMcpServer, describeActionTools } from "./server.mjs";
import { buildSearchBlogMcpTool } from "./tools/searchBlog.mjs";
import { buildGetBlogPostMcpTool } from "./tools/getBlogPost.mjs";
import { buildAskSmeeMcpTool } from "./tools/askSmee.mjs";
import { buildListPodcastEpisodesMcpTool, buildSearchPodcastMcpTool, createPodcastData } from "./tools/podcast.mjs";
import { buildGetPageMcpTool, createLlmsFullSource } from "./tools/getPage.mjs";
import { buildDraftContactMessageMcpTool, buildGetContactOptionsMcpTool } from "./tools/contact.mjs";
import { createKbCache } from "./kbCache.mjs";
import { loadBundledJson } from "./bundledData.mjs";
import { accessFor, accessLimits, describeAccess, resolveToolName, secondsUntilWindowEnds } from "./access.mjs";
import { buildActionMcpTools } from "./actionTools.mjs";

const REGION = process.env.AWS_REGION || "us-east-1";
const RATE_LIMIT_TABLE = process.env.CHAT_RATE_LIMIT_TABLE || "thechrisgrey-chat-ratelimit";
const LIMITS = accessLimits();
const MODEL_ID = process.env.BEDROCK_MODEL_ID || "us.anthropic.claude-haiku-4-5-20251001-v1:0";
const KB_ID = process.env.KB_ID || "";
const GUARDRAIL_ID = process.env.GUARDRAIL_ID || "";
const GUARDRAIL_VERSION = process.env.GUARDRAIL_VERSION || "";
const SANITY_PROJECT_ID = process.env.SANITY_PROJECT_ID || "";
const SANITY_DATASET = process.env.SANITY_DATASET || "production";
const SESSION_TOKEN_KEY = process.env.SESSION_TOKEN_KEY || "";
const SESSION_TOKEN_SCOPE = "mcp";
const SERVER_INFO = { name: "smee-mcp", version: "1.1.0" };
/** Where a person mints a session token (the higher ask_smee allowance). */
const SESSION_TOKEN_PAGE = "https://thechrisgrey.com/claude";
const ACCESS_TERMS = describeAccess(LIMITS, SESSION_TOKEN_PAGE);
/**
 * The web origins whose pages may POST here: the Function URL's CORS
 * allowlist. MCP clients and agents send no Origin header; a browser sends one
 * on every cross-origin POST, including the "simple" requests that skip the
 * preflight, so checking it is what keeps a third-party page from making its
 * visitors call the tools (MCP Streamable HTTP asks servers to validate it).
 */
const ALLOWED_ORIGINS = parseOrigins(
  process.env.MCP_CORS_ORIGIN || process.env.CORS_ORIGIN || "https://thechrisgrey.com",
);

/**
 * What initialize tells a client: the server, the action tools this
 * deployment lists, and the access terms.
 * @param {readonly { name: string }[]} tools
 */
function instructionsFor(tools) {
  const actions = describeActionTools(tools.map((tool) => tool.name));
  return [SERVER_INSTRUCTIONS, actions, ACCESS_TERMS].filter(Boolean).join(" ");
}

// Long-lived clients (reused across invocations within a warm Lambda container).
const ddbBase = new DynamoDBClient({ region: REGION });
const docClient = DynamoDBDocumentClient.from(ddbBase);
const bedrockClient = createInferenceClient(new BedrockRuntimeClient({ region: REGION }), ApplyGuardrailCommand);
const agentClient = createKnowledgeClient(new BedrockAgentRuntimeClient({ region: REGION }));
const cloudwatchClient = new CloudWatchClient({ region: REGION });
const sanityClient = SANITY_PROJECT_ID
  ? createSanityClient({
      projectId: SANITY_PROJECT_ID,
      dataset: SANITY_DATASET,
      apiVersion: "2024-10-01",
      useCdn: true,
      timeout: 10000,
    })
  : null;
const kbCache = createKbCache();
// Bundled podcast data and the site's llms-full.txt, each read once per container.
const podcastData = createPodcastData(loadBundledJson);
const llmsFull = createLlmsFullSource();

// CloudWatch metrics via the shared MetricsCollector (same pattern as
// chat-stream and blueprint). The namespace is dedicated so MCP alarms
// are isolated from other services.
const METRICS_NAMESPACE = "TheChrisGrey/McpServer";

/** @param {string} ip */
function hashIp(ip) {
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 24);
}

/** @param {string} value */
function parseOrigins(value) {
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

/**
 * A request header by name, whatever its case (Function URLs lowercase them;
 * tests and other front doors may not).
 * @param {Record<string, string | undefined> | undefined} headers @param {string} name
 */
function header(headers, name) {
  if (!headers) return "";
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
  return key ? headers[key] || "" : "";
}

/** Whether a Content-Type names JSON (`application/json`, parameters allowed). */
function isJsonContentType(/** @type {string} */ value) {
  return value.split(";")[0].trim().toLowerCase() === "application/json";
}

/** @param {any} raw */
function parseBody(raw) {
  if (!raw) return null;
  try {
    return typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    return undefined; // explicit: malformed body
  }
}

/**
 * @param {number} status @param {any} payload @param {string} [_requestOrigin]
 * @param {Record<string, string>} [extraHeaders]
 */
function jsonRpcResponse(status, payload, _requestOrigin, extraHeaders = {}) {
  return {
    statusCode: status,
    headers: {
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify(payload),
  };
}

/**
 * A 429 with a Retry-After header and the same wait in the JSON-RPC error data.
 * @param {any} id @param {string} message @param {number} retryAfterSeconds
 * @param {Record<string, unknown>} data @param {string} requestOrigin
 */
function tooManyRequests(id, message, retryAfterSeconds, data, requestOrigin) {
  return jsonRpcResponse(
    429,
    { jsonrpc: "2.0", id: id ?? null, error: { code: -32000, message, data: { retryAfterSeconds, ...data } } },
    requestOrigin,
    { "Retry-After": String(retryAfterSeconds) },
  );
}

/**
 * Validate the parsed JSON-RPC body. Returns a 400 JSON-RPC rejection response
 * for a malformed/non-object body, or `null` when the body is a valid object.
 * @param {any} body - Result of parseBody (undefined = parse error, null = empty, object = ok).
 * @param {string} requestOrigin
 * @returns {{ statusCode: number, headers: any, body: string } | null}
 */
function validateRpcBody(body, requestOrigin) {
  if (body === undefined) {
    return jsonRpcResponse(
      400,
      { jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } },
      requestOrigin,
    );
  }
  if (Array.isArray(body)) {
    // MCP 2025-06-18 removed JSON-RPC batching; answering a batch with 202
    // would leave a request that has an id without a reply.
    return jsonRpcResponse(
      400,
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Batch requests are not supported: send one JSON-RPC request per POST." },
      },
      requestOrigin,
    );
  }
  if (body === null || typeof body !== "object") {
    return jsonRpcResponse(
      400,
      { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid request" } },
      requestOrigin,
    );
  }
  return null;
}

/**
 * Which tier a tools/call runs in. No Authorization header is the anonymous
 * tier; a valid session token (scope mcp) is the token tier. A token that is
 * presented but does not verify is refused with 403 rather than silently
 * downgraded, so a misconfigured client learns why its allowance is not what it
 * expects.
 *
 * @param {any} body - Parsed JSON-RPC request body.
 * @param {Record<string, string>} headers - Request headers.
 * @param {string} requestOrigin
 * @param {{ record: (name: string, value?: number, unit?: string) => void }} metrics
 * @returns {{ tier: "anonymous" | "token" } | { rejection: { statusCode: number, headers: any, body: string } }}
 */
function resolveCallerTier(body, headers, requestOrigin, metrics) {
  const authHeader = headers?.authorization || headers?.Authorization || "";
  if (!authHeader) {
    metrics.record("McpAnonymousCall");
    addBreadcrumb("auth", "anonymous_call", { method: body.method });
    return { tier: "anonymous" };
  }
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const tokenResult = bearer
    ? verifySessionToken(bearer, SESSION_TOKEN_KEY, { scope: SESSION_TOKEN_SCOPE })
    : { valid: false, error: "malformed_authorization" };
  if (!tokenResult.valid) {
    metrics.record("McpAuthRejection");
    addBreadcrumb("auth", "invalid_token", { method: body.method, reason: tokenResult.error });
    return {
      rejection: jsonRpcResponse(
        403,
        {
          jsonrpc: "2.0",
          id: body.id ?? null,
          error: {
            code: -32001,
            message:
              "Forbidden: the supplied session token was rejected (session tokens expire after 30 minutes). " +
              "Every tool works without one: remove the Authorization header, or mint a new session at " +
              `${SESSION_TOKEN_PAGE}.`,
            data: { reason: tokenResult.error },
          },
        },
        requestOrigin,
      ),
    };
  }
  addBreadcrumb("auth", "request_authenticated", { method: body.method });
  metrics.record("McpTokenCall");
  // The metric the session-token tier has always reported, kept for dashboards.
  metrics.record("McpAuthSessionToken");
  return { tier: "token" };
}

/**
 * Replace a tool's former name in a tools/call with its current one. The
 * handler does this before the limits and the server read the name, so an old
 * client is metered and answered as a current one is.
 * @param {any} body
 */
function renameFormerTool(body) {
  if (body.method === "tools/call" && typeof body.params?.name === "string") {
    body.params.name = resolveToolName(body.params.name);
  }
}

/**
 * Apply a tools/call's per-IP bucket and, for ask_smee, its cost budget.
 * Returns the rejection to send, or null when the call may run. The limiter
 * fails closed: an unavailable DynamoDB is a 503, never unmetered access.
 *
 * @param {any} body
 * @param {"anonymous" | "token"} tier
 * @param {string} sourceIp
 * @param {string} requestOrigin
 * @param {any} log
 * @param {{ record: (name: string, value?: number, unit?: string) => void }} metrics
 * @param {string} requestId
 * @returns {Promise<{ statusCode: number, headers: any, body: string } | null>}
 */
async function enforceCallLimits(body, tier, sourceIp, requestOrigin, log, metrics, requestId) {
  const toolName = typeof body.params?.name === "string" ? body.params.name : "";
  const { kind, bucket, budget } = accessFor(toolName, tier, LIMITS);
  try {
    const rlResult = await checkRateLimit(docClient, UpdateCommand, {
      table: RATE_LIMIT_TABLE,
      ip: hashIp(sourceIp),
      prefix: bucket.prefix,
      maxRequests: bucket.maxRequests,
      windowSeconds: bucket.windowSeconds,
      ttlBuffer: 3600,
      requestId,
    });
    if (rlResult.remaining === -1) throw new Error("rate limiter unavailable");
    if (!rlResult.allowed) {
      metrics.record("McpRateLimitRejection");
      metrics.record(`McpRateLimitRejection_${bucket.name}`);
      const wait = secondsUntilWindowEnds(bucket.windowSeconds);
      const advice =
        kind === "model" && tier === "anonymous"
          ? ` A session token from ${SESSION_TOKEN_PAGE} raises the ask_smee limit.`
          : "";
      return tooManyRequests(
        body.id,
        `Rate limit exceeded: ${bucket.maxRequests} ${kind === "model" ? "ask_smee" : "read-tool"} calls per hour ` +
          `from one address. Retry after ${wait} seconds.${advice}`,
        wait,
        { limit: bucket.maxRequests, windowSeconds: bucket.windowSeconds, tier },
        requestOrigin,
      );
    }
  } catch (err) {
    log.error("mcp_ratelimit_error", { message: err instanceof Error ? err.message : String(err) });
    return jsonRpcResponse(
      503,
      { jsonrpc: "2.0", id: body.id ?? null, error: { code: -32000, message: "Temporarily unavailable" } },
      requestOrigin,
      { "Retry-After": "30" },
    );
  }

  if (!budget) return null;
  const allowed = await checkCostBudget(docClient, UpdateCommand, {
    table: RATE_LIMIT_TABLE,
    service: budget.service,
    hourly: budget.hourly,
    daily: budget.daily,
    requestId,
  });
  if (allowed) return null;
  metrics.record("McpCostBudgetRejection");
  if (tier === "anonymous") metrics.record("McpCostBudgetRejection_Anonymous");
  const wait = secondsUntilWindowEnds(3600);
  return tooManyRequests(
    body.id,
    `The shared ask_smee allowance for ${tier === "anonymous" ? "anonymous" : "session"} callers is used up. ` +
      "The other tools still work; try ask_smee again later.",
    wait,
    { tier },
    requestOrigin,
  );
}

/**
 * The tools one request can call. The blog tools need Sanity configured; the
 * rest always load (their data is bundled, fetched from the site, or Bedrock).
 * @param {MetricsCollector} metrics @param {string} requestId
 */
function buildTools(metrics, requestId) {
  return [
    ...(sanityClient
      ? [
          buildSearchBlogMcpTool({ sanityClient, metrics, requestId }),
          buildGetBlogPostMcpTool({ sanityClient, metrics, requestId }),
        ]
      : []),
    buildListPodcastEpisodesMcpTool({ podcastData, metrics, requestId }),
    buildSearchPodcastMcpTool({ podcastData, metrics, requestId }),
    buildGetPageMcpTool({ llmsFull, metrics, requestId }),
    buildGetContactOptionsMcpTool({ metrics }),
    buildDraftContactMessageMcpTool({ metrics }),
    buildAskSmeeMcpTool({
      bedrockClient,
      ConverseCommand,
      agentClient,
      RetrieveCommand,
      kbId: KB_ID,
      modelId: MODEL_ID,
      guardrailId: GUARDRAIL_ID,
      guardrailVersion: GUARDRAIL_VERSION,
      kbCache,
      metrics,
      requestId,
    }),
    // subscribe_newsletter and send_contact_message, each listed only when its
    // configuration is present (actionTools.mjs).
    ...buildActionMcpTools({ docClient, metrics, requestId }),
  ];
}

/** @param {any} event */
export const handler = async (event) => {
  const method = event?.requestContext?.http?.method || "POST";
  const path = event?.rawPath || "/";
  const requestId = event.headers?.["x-request-id"] || event?.requestContext?.requestId || crypto.randomUUID();
  const log = createLogger(requestId, { service: "mcp-server" });
  const metrics = new MetricsCollector(cloudwatchClient, METRICS_NAMESPACE);
  setRequestContext(requestId, "mcp-server", { method, path });
  // Capture the request Origin once so every response (including rejections)
  // echoes an allowlisted origin instead of a wildcard.
  const requestOrigin = header(event.headers, "origin");

  // CORS preflight
  if (method === "OPTIONS") {
    return { statusCode: 204, headers: {}, body: "" };
  }

  // Health probe (handy for monitoring and Route 53 health checks).
  if (method === "GET" && path === "/health") {
    return jsonRpcResponse(200, { ok: true, server: SERVER_INFO.name, version: SERVER_INFO.version }, requestOrigin);
  }

  if (method !== "POST") {
    return jsonRpcResponse(
      405,
      {
        jsonrpc: "2.0",
        id: null,
        error: { code: -32600, message: "Only POST is accepted on this endpoint." },
      },
      requestOrigin,
    );
  }

  if (requestOrigin && !ALLOWED_ORIGINS.includes(requestOrigin)) {
    log.info("mcp_origin_rejected", { origin: requestOrigin.slice(0, 200) });
    metrics.record("McpOriginRejection");
    await metrics.flush();
    return jsonRpcResponse(
      403,
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32000,
          message:
            "Forbidden: this endpoint does not take requests from web pages on other origins. " +
            "MCP clients and agents send no Origin header.",
        },
      },
      requestOrigin,
    );
  }

  if (!isJsonContentType(header(event.headers, "content-type"))) {
    return jsonRpcResponse(
      415,
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32600,
          message: "Unsupported Media Type: POST the JSON-RPC request with Content-Type: application/json.",
        },
      },
      requestOrigin,
    );
  }

  const sourceIp = event?.requestContext?.http?.sourceIp || "unknown";
  const body = parseBody(event.body);
  const bodyRejection = validateRpcBody(body, requestOrigin);
  if (bodyRejection) return bodyRejection;
  renameFormerTool(body);

  // ── Access tiers (access.mjs) ──────────────────────────────────────────
  // Every tool runs without a token. Only tools/call is metered: per hashed
  // source IP in the bucket of its tool, plus a global cost budget for
  // ask_smee. initialize, tools/list, ping and notifications never touch
  // DynamoDB. A session token raises the ask_smee allowance; with
  // SESSION_TOKEN_KEY unset the verifier fails closed in production (see
  // sessionToken.mjs).
  if (body.method === "tools/call") {
    const caller = resolveCallerTier(body, event.headers, requestOrigin, metrics);
    const rejection =
      "rejection" in caller
        ? caller.rejection
        : await enforceCallLimits(body, caller.tier, sourceIp, requestOrigin, log, metrics, requestId);
    if (rejection) {
      await metrics.flush();
      return rejection;
    }
    addBreadcrumb("ratelimit", "rate_limit_checked");
  }

  try {
    const tools = buildTools(metrics, requestId);
    const server = buildMcpServer({ tools, serverInfo: SERVER_INFO, instructions: instructionsFor(tools) });

    const rpcResponse = await server.handle(body, { requestId, sourceIp });

    // Notifications (null response) should return 202 Accepted per MCP guidance.
    if (rpcResponse === null) {
      await metrics.flush();
      return { statusCode: 202, headers: {}, body: "" };
    }

    metrics.record("McpRequestComplete");
    captureProductEvent("McpToolCalled", { method: body.method, hasResult: !("error" in rpcResponse) });
    addBreadcrumb("rpc", "request_complete", { id: body.id });
    await metrics.flush();
    return jsonRpcResponse(200, rpcResponse, requestOrigin);
  } catch (error) {
    log.error("mcp_handler_error", {
      error: error instanceof Error ? error.name : String(error),
      message: error instanceof Error ? error.message : "",
    });
    metrics.record("McpHandlerError");
    captureError(error, { handler: "mcp-server", method: body?.method });
    await metrics.flush();
    return jsonRpcResponse(
      500,
      {
        jsonrpc: "2.0",
        id: body?.id ?? null,
        error: { code: -32603, message: "Internal error" },
      },
      requestOrigin,
    );
  } finally {
    await flushSentry();
    await flushProductAnalytics();
  }
};
