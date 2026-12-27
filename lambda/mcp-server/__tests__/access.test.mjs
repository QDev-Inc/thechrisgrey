import { test } from "node:test";
import assert from "node:assert/strict";
import { accessFor, accessLimits, describeAccess, resolveToolName, secondsUntilWindowEnds } from "../access.mjs";

test("defaults: reads 120/hour, anonymous ask_smee 10/hour, token ask_smee 60/hour", () => {
  const limits = accessLimits({});
  assert.equal(limits.read.maxRequests, 120);
  assert.equal(limits.askAnonymous.maxRequests, 10);
  assert.equal(limits.askToken.maxRequests, 60);
  assert.deepEqual(limits.budgets.anonymous, { service: "mcp-anon", hourly: 40, daily: 150 });
  assert.deepEqual(limits.budgets.token, { service: "mcp", hourly: 100, daily: 400 });
});

test("environment overrides take positive integers only", () => {
  const limits = accessLimits({
    MCP_READ_RATE_LIMIT_MAX: "300",
    MCP_ASK_ANON_RATE_LIMIT_MAX: "-1",
    MCP_RATE_LIMIT_MAX: "x",
  });
  assert.equal(limits.read.maxRequests, 300);
  assert.equal(limits.askAnonymous.maxRequests, 10);
  assert.equal(limits.askToken.maxRequests, 60);
});

test("only ask_smee has a cost budget; unknown tools count as reads", () => {
  const limits = accessLimits({});
  assert.equal(accessFor("search_blog", "anonymous", limits).budget, null);
  assert.equal(accessFor("search_blog", "token", limits).bucket.prefix, "mcp-read-");
  assert.equal(accessFor("not_a_tool", "anonymous", limits).kind, "read");
  assert.equal(accessFor("ask_smee", "anonymous", limits).budget?.service, "mcp-anon");
  assert.equal(accessFor("ask_smee", "token", limits).bucket.prefix, "mcp-");
});

test("the agent's former tool name resolves to the current one, and nothing else changes", () => {
  assert.equal(resolveToolName("ask_alti"), "ask_smee");
  for (const name of ["ask_smee", "search_blog", "not_a_tool", "constructor"]) {
    assert.equal(resolveToolName(name), name);
  }
});

test("the action tools share the read bucket and carry no cost budget", () => {
  const limits = accessLimits({});
  for (const name of ["subscribe_newsletter", "send_contact_message"]) {
    for (const tier of /** @type {const} */ (["anonymous", "token"])) {
      const access = accessFor(name, tier, limits);
      assert.equal(access.kind, "action");
      assert.equal(access.bucket.prefix, "mcp-read-");
      assert.equal(access.budget, null);
    }
  }
});

test("Retry-After counts to the end of the epoch-aligned window", () => {
  assert.equal(secondsUntilWindowEnds(3600, 3600 * 1000 * 5), 3600);
  assert.equal(secondsUntilWindowEnds(3600, (3600 * 5 + 3599) * 1000), 1);
  assert.equal(secondsUntilWindowEnds(3600, (3600 * 5 + 600) * 1000), 3000);
});

test("describeAccess states the configured numbers", () => {
  const text = describeAccess(accessLimits({ MCP_READ_RATE_LIMIT_MAX: "200" }), "https://thechrisgrey.com/claude");
  assert.match(text, /200 read-tool calls per hour/);
  assert.match(text, /Retry-After/);
});
