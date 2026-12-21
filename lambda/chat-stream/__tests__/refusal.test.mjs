import { test } from "node:test";
import assert from "node:assert/strict";
import { AGENT_DOCS_URL, agentPointer, refusalBody, resolveMcpEndpoint } from "../refusal.mjs";

test("resolveMcpEndpoint keeps an https URL and drops anything else", () => {
  assert.equal(
    resolveMcpEndpoint("https://abc.lambda-url.us-east-1.on.aws/"),
    "https://abc.lambda-url.us-east-1.on.aws/",
  );
  assert.equal(resolveMcpEndpoint("http://abc.example.com/"), null);
  assert.equal(resolveMcpEndpoint("not a url"), null);
  assert.equal(resolveMcpEndpoint(""), null);
  assert.equal(resolveMcpEndpoint(undefined), null);
});

test("agentPointer leaves the endpoint out when none is configured", () => {
  const pointer = agentPointer(null);
  assert.equal("mcp_endpoint" in pointer, false);
  assert.equal(pointer.tool, "ask_alti");
  assert.equal(pointer.docs, AGENT_DOCS_URL);
  assert.match(pointer.note, /without a token/);
});

test("refusalBody keeps the { ok: false, error } shape the site's forget control reads", () => {
  const body = refusalBody({ code: "rate_limited", error: "Slow down.", retryAfterSeconds: 42, mcpEndpoint: null });
  assert.equal(body.ok, false);
  assert.equal(body.error, "Slow down.");
  assert.equal(body.code, "rate_limited");
  assert.equal(body.retryAfterSeconds, 42);
  const noRetry = refusalBody({ code: "session_token_required", error: "No.", mcpEndpoint: null });
  assert.equal("retryAfterSeconds" in noRetry, false);
});
