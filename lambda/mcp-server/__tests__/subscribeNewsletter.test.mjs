import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { buildSubscribeNewsletterMcpTool, SUBSCRIBE_NEWSLETTER_LIMITS } from "../tools/subscribeNewsletter.mjs";

function makeTool({ deny = null, unavailable = false, requestConfirmation } = {}) {
  const limitCalls = [];
  const confirmations = [];
  const metrics = [];
  const tool = buildSubscribeNewsletterMcpTool({
    checkLimit: async (request) => {
      limitCalls.push(request);
      if (unavailable) return { allowed: false, remaining: -1 };
      return request.prefix === deny ? { allowed: false, remaining: 0 } : { allowed: true, remaining: 1 };
    },
    requestConfirmation:
      requestConfirmation ??
      (async (input) => {
        confirmations.push(input);
      }),
    metrics: { record: (name) => metrics.push(name) },
    requestId: "req-1",
  });
  return { tool, limitCalls, confirmations, metrics };
}

const call = (tool, args, sourceIp = "203.0.113.7") => tool.handler({ arguments: args, context: { sourceIp } });

describe("subscribe_newsletter — metadata", () => {
  it("describes double opt-in and takes an email and a list", () => {
    const { tool } = makeTool();
    assert.equal(tool.name, "subscribe_newsletter");
    assert.match(tool.description, /double opt-in/);
    assert.match(tool.description, /AI agent/);
    assert.deepEqual(tool.inputSchema.required, ["email"]);
    assert.deepEqual(tool.inputSchema.properties.list.enum, ["newsletter", "blueprint"]);
    assert.equal(tool.inputSchema.additionalProperties, false);
  });
});

describe("subscribe_newsletter — confirmation", () => {
  it("requests a confirmation for the normalized address and reports that nothing is subscribed yet", async () => {
    const { tool, confirmations, metrics } = makeTool();
    const res = await call(tool, { email: "  Person@Example.COM ", list: "blueprint" });
    assert.equal(res.isError, undefined);
    assert.deepEqual(confirmations, [{ email: "person@example.com", list: "blueprint" }]);
    assert.match(res.content[0].text, /Nothing is subscribed yet/);
    assert.match(res.content[0].text, /Blueprint waitlist/);
    assert.deepEqual(res.structuredContent, {
      status: "confirmation_sent",
      confirmationRequired: true,
      list: "blueprint",
      expiresInHours: 24,
    });
    assert.deepEqual(metrics, ["McpCall_SubscribeNewsletter"]);
  });

  it("defaults to the newsletter", async () => {
    const { tool, confirmations } = makeTool();
    await call(tool, { email: "person@example.com" });
    assert.equal(confirmations[0].list, "newsletter");
  });

  it("refuses an invalid address or list before touching any limit", async () => {
    for (const args of [{ email: "nope" }, { email: "person@example.com", list: "everything" }, {}]) {
      const { tool, limitCalls, confirmations } = makeTool();
      const res = await call(tool, args);
      assert.equal(res.isError, true);
      assert.equal(limitCalls.length, 0);
      assert.equal(confirmations.length, 0);
    }
  });
});

describe("subscribe_newsletter — limits", () => {
  it("checks the client IP, then the address, then the global daily cap", async () => {
    const { tool, limitCalls } = makeTool();
    await call(tool, { email: "Person@Example.com" }, "198.51.100.4");
    assert.deepEqual(limitCalls, [
      { key: "198.51.100.4", ...SUBSCRIBE_NEWSLETTER_LIMITS.perIp },
      { key: "person@example.com", ...SUBSCRIBE_NEWSLETTER_LIMITS.perAddress },
      { key: "global", ...SUBSCRIBE_NEWSLETTER_LIMITS.daily },
    ]);
    assert.equal(SUBSCRIBE_NEWSLETTER_LIMITS.perIp.maxRequests, 3);
    assert.equal(SUBSCRIBE_NEWSLETTER_LIMITS.perIp.windowSeconds, 3600);
    assert.equal(SUBSCRIBE_NEWSLETTER_LIMITS.perAddress.maxRequests, 1);
    assert.equal(SUBSCRIBE_NEWSLETTER_LIMITS.perAddress.windowSeconds, 86400);
  });

  for (const [name, pattern] of [
    ["perIp", /Too many/],
    ["perAddress", /already sent to this address/],
    ["daily", /Too many/],
  ]) {
    it(`a ${name} refusal sends nothing and says why`, async () => {
      const { tool, confirmations, metrics } = makeTool({ deny: SUBSCRIBE_NEWSLETTER_LIMITS[name].prefix });
      const res = await call(tool, { email: "person@example.com" });
      assert.equal(res.isError, true);
      assert.match(res.content[0].text, pattern);
      assert.equal(res.structuredContent.status, "rate_limited");
      assert.equal(res.structuredContent.limit, name);
      assert.equal(confirmations.length, 0);
      assert.deepEqual(metrics, ["McpRejection_SubscribeNewsletter"]);
    });
  }

  it("fails closed when the limiter is unavailable", async () => {
    const { tool, confirmations } = makeTool({ unavailable: true });
    const res = await call(tool, { email: "person@example.com" });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /unavailable/);
    assert.equal(confirmations.length, 0);
  });
});

describe("subscribe_newsletter — failures", () => {
  it("reports a failed confirmation email without details", async () => {
    const { tool, metrics } = makeTool({
      requestConfirmation: async () => {
        throw new Error("confirmation_delivery_failed");
      },
    });
    const res = await call(tool, { email: "person@example.com" });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /could not be sent/);
    assert.deepEqual(metrics, ["McpFailure_SubscribeNewsletter"]);
  });
});
