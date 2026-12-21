/**
 * Refusals the chat endpoint sends before any answer streams: a real HTTP
 * status (401, 429) with a JSON body, instead of a 200 carrying a system
 * message. A browser shows `error`; an AI agent that found this endpoint gets
 * the status it can act on and a pointer to the surface built for it, the
 * public MCP server, where ask_alti runs without a session token.
 *
 * The body keeps the `{ ok: false, error }` shape the /forget route already
 * answers with, so the site's forget control reads `error` from either.
 */

// The page that documents the MCP server (its endpoint and a client config).
export const AGENT_DOCS_URL = "https://thechrisgrey.com/claude";

const AGENT_NOTE =
  "This endpoint serves the chat on thechrisgrey.com and needs a session token the site issues after a browser check. " +
  "AI agents can ask Alti through the public MCP server instead: every tool there, ask_alti included, works without a token.";

/**
 * The MCP endpoint as configured (MCP_ENDPOINT, set from the stack's MCP
 * Function URL), or null when it is unset or not an https URL, so a bad value
 * is left out rather than handed to clients.
 * @param {string|undefined} value
 * @returns {string|null}
 */
export function resolveMcpEndpoint(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * Where an agent should go instead of this endpoint.
 * @param {string|null} mcpEndpoint
 */
export function agentPointer(mcpEndpoint) {
  return {
    note: AGENT_NOTE,
    ...(mcpEndpoint ? { mcp_endpoint: mcpEndpoint } : {}),
    tool: "ask_alti",
    docs: AGENT_DOCS_URL,
  };
}

/**
 * The JSON body of a refusal.
 * @param {{ code: string, error: string, retryAfterSeconds?: number, mcpEndpoint: string|null }} opts
 */
export function refusalBody({ code, error, retryAfterSeconds, mcpEndpoint }) {
  return {
    ok: false,
    code,
    error,
    ...(retryAfterSeconds ? { retryAfterSeconds } : {}),
    agents: agentPointer(mcpEndpoint),
  };
}

/**
 * Commit the status and headers, write the body and end the stream. Must run
 * before anything else is written: a streamed response's status cannot change
 * once bytes have gone out.
 * @param {any} responseStream
 * @param {{ statusCode: number, code: string, error: string, retryAfterSeconds?: number, mcpEndpoint: string|null }} opts
 */
export function writeRefusal(responseStream, { statusCode, ...body }) {
  /** @type {Record<string, string>} */
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
  if (body.retryAfterSeconds) headers["Retry-After"] = String(body.retryAfterSeconds);
  const stream = awslambda.HttpResponseStream.from(responseStream, { statusCode, headers });
  stream.write(JSON.stringify(refusalBody(body)));
  stream.end();
}
