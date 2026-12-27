/**
 * The MCP server's URL: the smee-mcp Function URL the deploy workflow builds
 * with as VITE_MCP_ENDPOINT. Its own module so the /claude install badge and
 * /chat can read what is here without shipping the rest of agentAccess.ts, which
 * re-exports it for llms.txt. scripts/agent-discovery.test.mjs holds it to
 * lambda/mcp-server/server.json, and agentAccess.test.ts to the deploy workflow.
 */
export const MCP_ENDPOINT = 'https://f53pzh3xzfp6erric42mv77yae0ztpnf.lambda-url.us-east-1.on.aws/';

/**
 * Whether the deployed server runs `tools/call` without a session token for
 * the tools that name an `anonymousLimit`. See agentAccess.ts's module comment
 * before changing it.
 */
export const MCP_ANONYMOUS_TOOL_CALLS_LIVE: boolean = false;

/**
 * The name of the tool that asks SMEE a question, as the deployed server knows
 * it. SMEE was called Alti: a server deployed before the rename has `ask_alti`
 * alone, and the one that brings the anonymous tiers has `ask_smee` (and still
 * takes the former name). The site is deployed apart from the server, so this
 * follows the same flag rather than naming a tool that is not there yet.
 */
export const askToolName = (anonymousTiers: boolean) => (anonymousTiers ? 'ask_smee' : 'ask_alti');
export const ASK_TOOL_NAME = askToolName(MCP_ANONYMOUS_TOOL_CALLS_LIVE);
