/**
 * MCP access tiers (access.mjs) through the REAL handler.
 *
 * Every tool runs without a token; tools/call alone is metered, per hashed
 * source IP in the bucket of its tool, and ask_smee also draws on a global cost
 * budget that is separate for anonymous and session-token callers. Discovery
 * never touches DynamoDB. A presented token that fails verification is refused.
 * DynamoDB, Bedrock and CloudWatch are intercepted at the SDK prototype, so the
 * handler's own wiring runs.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

// --- Isolate from AWS BEFORE importing the handler -------------------------
delete process.env.AWS_ACCESS_KEY_ID;
delete process.env.AWS_SECRET_ACCESS_KEY;
delete process.env.AWS_SESSION_TOKEN;
delete process.env.AWS_PROFILE;
process.env.AWS_SHARED_CREDENTIALS_FILE = "/dev/null";
process.env.AWS_CONFIG_FILE = "/dev/null";
process.env.AWS_EC2_METADATA_DISABLED = "true";
process.env.AWS_REGION = "us-east-1";

delete process.env.SANITY_PROJECT_ID;
delete process.env.MCP_RATE_LIMIT_MAX;
delete process.env.MCP_READ_RATE_LIMIT_MAX;
delete process.env.MCP_ASK_ANON_RATE_LIMIT_MAX;
const SESSION_KEY = "mcp-access-session-key";
process.env.SESSION_TOKEN_KEY = SESSION_KEY;

const { DynamoDBDocumentClient } = await import("@aws-sdk/lib-dynamodb");
const { BedrockRuntimeClient } = await import("@aws-sdk/client-bedrock-runtime");
const { BedrockAgentRuntimeClient } = await import("@aws-sdk/client-bedrock-agent-runtime");
const { CloudWatchClient } = await import("@aws-sdk/client-cloudwatch");

/** Rate-limit rows the handler touched, by partition key, in order. */
let dynamoKeys = [];
/** Count to report per key prefix; anything else counts as the first request. */
let dynamoCounts = () => 1;
let dynamoError = null;
DynamoDBDocumentClient.prototype.send = async (cmd) => {
  const pk = cmd.input.Key.pk;
  dynamoKeys.push(pk);
  if (dynamoError) throw dynamoError;
  return { Attributes: { requestCount: dynamoCounts(pk) } };
};

let bedrockCalls = 0;
BedrockRuntimeClient.prototype.send = async () => {
  bedrockCalls++;
  return {
    output: { message: { role: "assistant", content: [{ text: "Christian Perez founded QDEV INC." }] } },
    stopReason: "end_turn",
  };
};
BedrockAgentRuntimeClient.prototype.send = async () => ({ retrievalResults: [] });

let metricNames = [];
CloudWatchClient.prototype.send = async (cmd) => {
  metricNames.push(...(cmd.input.MetricData ?? []).map((m) => m.MetricName));
  return {};
};

const { handler } = await import("../index.mjs");
const { issueSessionToken } = await import("lambda-shared/sessionToken");

const IP = "9.9.9.9";
// The handler truncates its IP hash to 24 hex characters; checkRateLimit then
// hashes that value again under the bucket's prefix.
const ipKey = createHash("sha256").update(createHash("sha256").update(IP).digest("hex").slice(0, 24)).digest("hex");
const globalKey = createHash("sha256").update("global").digest("hex");

function makeEvent({ body, headers = {} } = {}) {
  return {
    requestContext: { http: { method: "POST", sourceIp: IP, requestId: "r1" } },
    rawPath: "/",
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

const call = (name, args, id = 1) => ({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });

function tokenHeaders(scope = "mcp") {
  const token = issueSessionToken({ deviceHash: "a".repeat(64), scope }, SESSION_KEY, 300);
  return { authorization: `Bearer ${token}` };
}

beforeEach(() => {
  dynamoKeys = [];
  dynamoCounts = () => 1;
  dynamoError = null;
  bedrockCalls = 0;
  metricNames = [];
});

test("initialize, tools/list, ping and notifications never touch DynamoDB", async () => {
  for (const body of [
    { jsonrpc: "2.0", id: 1, method: "initialize", params: {} },
    { jsonrpc: "2.0", id: 2, method: "tools/list" },
    { jsonrpc: "2.0", id: 3, method: "ping" },
    { jsonrpc: "2.0", method: "notifications/initialized" },
  ]) {
    const res = await handler(makeEvent({ body }));
    assert.ok([200, 202].includes(res.statusCode), `${body.method} answered ${res.statusCode}`);
  }
  assert.deepEqual(dynamoKeys, []);
});

test("a read tool runs without a token, in the per-IP read bucket only", async () => {
  const res = await handler(makeEvent({ body: call("get_contact_options", {}) }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.result.isError, undefined);
  assert.match(body.result.content[0].text, /contact@thechrisgrey\.com/);
  assert.deepEqual(dynamoKeys, [`mcp-read-${ipKey}`]);
  assert.ok(metricNames.includes("McpAnonymousCall"));
  assert.ok(metricNames.includes("McpCall_GetContactOptions"));
});

test("anonymous ask_smee draws on its own per-IP bucket and the anonymous cost budget", async () => {
  const res = await handler(makeEvent({ body: call("ask_smee", { question: "Who is Christian Perez?" }) }));
  assert.equal(res.statusCode, 200);
  assert.equal(bedrockCalls, 1, "the guardrailed Bedrock call still runs");
  assert.deepEqual(dynamoKeys, [
    `mcp-ask-${ipKey}`,
    `mcp-anon-budget-3600-${globalKey}`,
    `mcp-anon-budget-86400-${globalKey}`,
  ]);
});

test("ask_alti, the tool's former name, runs ask_smee in its bucket and on its budget", async () => {
  const res = await handler(makeEvent({ body: call("ask_alti", { question: "Who is Christian Perez?" }) }));
  assert.equal(res.statusCode, 200);
  const body = JSON.parse(res.body);
  assert.equal(body.error, undefined);
  assert.ok(!body.result.isError);
  assert.ok(body.result.content[0].text.length > 0);
  assert.equal(bedrockCalls, 1);
  assert.deepEqual(dynamoKeys, [
    `mcp-ask-${ipKey}`,
    `mcp-anon-budget-3600-${globalKey}`,
    `mcp-anon-budget-86400-${globalKey}`,
  ]);
});

test("a session token moves ask_smee to the token bucket and budget", async () => {
  const res = await handler(
    makeEvent({ headers: tokenHeaders(), body: call("ask_smee", { question: "Who is Christian Perez?" }) }),
  );
  assert.equal(res.statusCode, 200);
  assert.deepEqual(dynamoKeys, [`mcp-${ipKey}`, `mcp-budget-3600-${globalKey}`, `mcp-budget-86400-${globalKey}`]);
  assert.ok(metricNames.includes("McpTokenCall"));
});

test("the 11th anonymous ask_smee in an hour gets 429 with Retry-After, before Bedrock", async () => {
  dynamoCounts = (pk) => (pk.startsWith("mcp-ask-") ? 11 : 1);
  const res = await handler(makeEvent({ body: call("ask_smee", { question: "Who is Christian Perez?" }, 7) }));
  assert.equal(res.statusCode, 429);
  assert.equal(bedrockCalls, 0);
  const retryAfter = Number(res.headers["Retry-After"]);
  assert.ok(retryAfter >= 1 && retryAfter <= 3600, `Retry-After ${res.headers["Retry-After"]}`);
  const body = JSON.parse(res.body);
  assert.equal(body.id, 7);
  assert.equal(body.error.code, -32000);
  assert.equal(body.error.data.retryAfterSeconds, retryAfter);
  assert.equal(body.error.data.limit, 10);
  assert.match(body.error.message, /session token/);
  assert.ok(metricNames.includes("McpRateLimitRejection"));
  assert.ok(metricNames.includes("McpRateLimitRejection_AskAnonymous"));
});

test("an exhausted read bucket refuses reads but leaves ask_smee its own bucket", async () => {
  dynamoCounts = (pk) => (pk.startsWith("mcp-read-") ? 121 : 1);
  const read = await handler(makeEvent({ body: call("get_contact_options", {}) }));
  assert.equal(read.statusCode, 429);
  assert.ok(Number(read.headers["Retry-After"]) >= 1);
  const ask = await handler(makeEvent({ body: call("ask_smee", { question: "Who is Christian Perez?" }) }));
  assert.equal(ask.statusCode, 200);
});

test("an exhausted anonymous cost budget refuses ask_smee with 429 and its own metric", async () => {
  dynamoCounts = (pk) => (pk.startsWith("mcp-anon-budget-3600-") ? 41 : 1);
  const res = await handler(makeEvent({ body: call("ask_smee", { question: "Who is Christian Perez?" }) }));
  assert.equal(res.statusCode, 429);
  assert.equal(bedrockCalls, 0);
  assert.ok(Number(res.headers["Retry-After"]) >= 1);
  assert.ok(metricNames.includes("McpCostBudgetRejection"));
  assert.ok(metricNames.includes("McpCostBudgetRejection_Anonymous"));
});

test("an unavailable limiter fails closed with 503", async () => {
  dynamoError = Object.assign(new Error("boom"), { name: "ProvisionedThroughputExceededException" });
  const res = await handler(makeEvent({ body: call("get_contact_options", {}) }));
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers["Retry-After"], "30");
});

test("a presented token that does not verify is refused with 403, not downgraded", async () => {
  for (const headers of [
    { authorization: "Bearer v1.0.chat.deadbeef.deadbeef" },
    tokenHeaders("blueprint"),
    { authorization: "Basic abc" },
  ]) {
    const res = await handler(makeEvent({ headers, body: call("ask_smee", { question: "Who is Christian?" }) }));
    assert.equal(res.statusCode, 403);
    const body = JSON.parse(res.body);
    assert.equal(body.error.code, -32001);
    assert.ok(body.error.data?.reason);
    assert.match(body.error.message, /without one/);
  }
  assert.equal(bedrockCalls, 0);
  assert.deepEqual(dynamoKeys, []);
});

test("tools/list names every tool with a title, read-only annotations and no token requirement", async () => {
  const res = await handler(makeEvent({ body: { jsonrpc: "2.0", id: 1, method: "tools/list" } }));
  const tools = JSON.parse(res.body).result.tools;
  const names = tools.map((t) => t.name).sort();
  assert.deepEqual(names, [
    "ask_smee",
    "draft_contact_message",
    "get_contact_options",
    "get_page",
    "list_podcast_episodes",
    "search_podcast",
  ]);
  for (const tool of tools) {
    assert.ok(tool.title, `${tool.name} has a title`);
    assert.equal(tool.annotations?.readOnlyHint, true, `${tool.name} is read-only`);
    assert.match(tool.description, /No authentication required/, `${tool.name} says it needs no token`);
  }
});

test("initialize states the access terms", async () => {
  const res = await handler(makeEvent({ body: { jsonrpc: "2.0", id: 1, method: "initialize", params: {} } }));
  const { instructions, serverInfo } = JSON.parse(res.body).result;
  assert.match(instructions, /without authentication/);
  assert.match(instructions, /120 read-tool calls per hour/);
  assert.match(instructions, /10 ask_smee calls per hour \(60 with a session token/);
  assert.equal(serverInfo.version, "1.1.0");
});

// subscribe_newsletter and send_contact_message are listed only when their
// configuration is present (actionTools.mjs reads it per request).
const ACTION_ENV = {
  RESEND_API_KEY_SECRET_ARN: "arn:aws:secretsmanager:us-east-1:111111111111:secret:thechrisgrey/resend-abc",
  RESEND_FROM_EMAIL: "Christian <hello@thechrisgrey.com>",
  NEWSLETTER_CONFIRMATION_TABLE: "confirmations",
  RESEND_NEWSLETTER_SEGMENT_ID: "seg_news",
  CONTACT_CONFIRM_URL: "https://contact.lambda-url.us-east-1.on.aws/confirm",
};

async function withActionTools(run) {
  const saved = Object.fromEntries(Object.keys(ACTION_ENV).map((key) => [key, process.env[key]]));
  Object.assign(process.env, ACTION_ENV);
  try {
    await run();
  } finally {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test("configured action tools are listed as open, not read-only, and named in the instructions", async () => {
  await withActionTools(async () => {
    const list = await handler(makeEvent({ body: { jsonrpc: "2.0", id: 1, method: "tools/list" } }));
    const tools = JSON.parse(list.body).result.tools;
    for (const name of ["subscribe_newsletter", "send_contact_message"]) {
      const tool = tools.find((candidate) => candidate.name === name);
      assert.ok(tool, `${name} is listed`);
      assert.ok(tool.title, `${name} has a title`);
      assert.equal(tool.annotations?.readOnlyHint, false, `${name} is not read-only`);
      assert.equal(tool.annotations?.openWorldHint, true, `${name} reaches an outside inbox`);
      assert.match(tool.description, /No authentication required/);
    }
    const init = await handler(makeEvent({ body: { jsonrpc: "2.0", id: 2, method: "initialize", params: {} } }));
    const { instructions } = JSON.parse(init.body).result;
    assert.match(instructions, /subscribe_newsletter starts/);
    assert.match(instructions, /send_contact_message sends/);
    assert.match(instructions, /until that person confirms/);
  });
  assert.deepEqual(dynamoKeys, []);
});

test("without their configuration the instructions do not mention the action tools", async () => {
  const init = await handler(makeEvent({ body: { jsonrpc: "2.0", id: 1, method: "initialize", params: {} } }));
  const { instructions } = JSON.parse(init.body).result;
  assert.doesNotMatch(instructions, /subscribe_newsletter|send_contact_message/);
});

test("an action tool draws on the read bucket before its own limits", async () => {
  await withActionTools(async () => {
    // The read bucket is full: the call is refused before the tool runs.
    dynamoCounts = (pk) => (pk.startsWith("mcp-read-") ? 121 : 1);
    const refused = await handler(makeEvent({ body: call("subscribe_newsletter", { email: "reader@example.com" }) }));
    assert.equal(refused.statusCode, 429);
    assert.ok(refused.headers["Retry-After"]);
    assert.match(JSON.parse(refused.body).error.message, /120 read-tool calls per hour/);
    assert.deepEqual(dynamoKeys, [`mcp-read-${ipKey}`]);

    // The read bucket has room but the tool's own per-IP limit is spent: the
    // tool refuses without storing or emailing anything.
    dynamoKeys = [];
    dynamoCounts = (pk) => (pk.startsWith("mcp-newsletter-ip-") ? 4 : 1);
    const limited = await handler(makeEvent({ body: call("subscribe_newsletter", { email: "reader@example.com" }) }));
    assert.equal(limited.statusCode, 200);
    assert.equal(JSON.parse(limited.body).result.isError, true);
    assert.equal(dynamoKeys[0], `mcp-read-${ipKey}`);
    assert.ok(dynamoKeys[1].startsWith("mcp-newsletter-ip-"), `then the tool's own bucket, got ${dynamoKeys[1]}`);
    assert.equal(dynamoKeys.length, 2);
  });
});
