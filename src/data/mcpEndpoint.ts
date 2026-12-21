/**
 * The MCP server's URL: the alti-mcp Function URL the deploy workflow builds
 * with as VITE_MCP_ENDPOINT. Its own module so the /claude install badge can
 * fall back to it without shipping the rest of agentAccess.ts, which re-exports
 * it for llms.txt. scripts/agent-discovery.test.mjs holds it to
 * lambda/mcp-server/server.json, and agentAccess.test.ts to the deploy workflow.
 */
export const MCP_ENDPOINT = 'https://f53pzh3xzfp6erric42mv77yae0ztpnf.lambda-url.us-east-1.on.aws/';
