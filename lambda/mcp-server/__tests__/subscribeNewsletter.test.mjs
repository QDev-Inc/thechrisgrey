import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { secondsUntilWindowEnds } from "lambda-shared/rateLimit";
import { buildSubscribeNewsletterMcpTool, SUBSCRIBE_NEWSLETTER_LIMITS } from "../tools/subscribeNewsletter.mjs";
import { createMemoryLimiter } from "./memoryLimiter.mjs";

function makeTool({ deny = null, unavailable = false, requestConfirmation } = {}) {
  const limiter = createMemoryLimiter({ deny, unavailable });
  const confirmations = [];
  const metrics = [];
  const tool = buildSubscribeNewsletterMcpTool({
    checkLimit: limiter.checkLimit,
    releaseLimit: limiter.releaseLimit,
    requestConfirmation:
      requestConfirmation ??
      (async (input) => {
        confirmations.push(input);
      }),
    metrics: { record: (name) => metrics.push(name) },
    requestId: "req-1",
  });
  return { tool, limiter, limitCalls: limiter.calls, confirmations, metrics };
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
    ["perIp", /Too many subscription requests from this client/],
    ["perAddress", /already sent to this address today \(UTC\)/],
    ["daily", /site-wide daily limit/],
  ]) {
    it(`a ${name} refusal sends nothing, says why and when the window resets`, async () => {
      const { tool, confirmations, metrics } = makeTool({ deny: SUBSCRIBE_NEWSLETTER_LIMITS[name].prefix });
      const windowSeconds = SUBSCRIBE_NEWSLETTER_LIMITS[name].windowSeconds;
      const before = secondsUntilWindowEnds(windowSeconds);
      const res = await call(tool, { email: "person@example.com" });
      const after = secondsUntilWindowEnds(windowSeconds);
      assert.equal(res.isError, true);
      assert.match(res.content[0].text, pattern);
      assert.equal(res.structuredContent.status, "rate_limited");
      assert.equal(res.structuredContent.limit, name);
      // The time left in the fixed window, not the window's whole length.
      const { retryAfterSeconds } = res.structuredContent;
      assert.ok(retryAfterSeconds === before || retryAfterSeconds === after, `${retryAfterSeconds} is not ${before}`);
      assert.equal(confirmations.length, 0);
      assert.deepEqual(metrics, ["McpRejection_SubscribeNewsletter", `McpRejection_SubscribeNewsletter_${name}`]);
    });
  }

  it("counts the spellings of one inbox as one address, whatever IP each call comes from", async () => {
    const { tool, confirmations } = makeTool();
    const results = [];
    for (let i = 0; i < 10; i += 1) {
      results.push(await call(tool, { email: `victim+${i}@gmail.com` }, `198.51.100.${i}`));
    }
    results.push(await call(tool, { email: "V.I.C.T.I.M@googlemail.com" }, "198.51.100.99"));
    assert.equal(confirmations.length, 1, "one inbox received more than one confirmation in a day");
    // Mail still goes to the address the person gave, never to the key.
    assert.deepEqual(confirmations[0], { email: "victim+0@gmail.com", list: "newsletter" });
    for (const res of results.slice(1)) assert.equal(res.structuredContent.limit, "perAddress");
  });

  it("refuses a display name or a second recipient before touching any limit", async () => {
    for (const email of ['"x"<victim@example.com>', "Name <victim@example.com>", "a@example.com,b@example.com"]) {
      const { tool, limitCalls, confirmations } = makeTool();
      const res = await call(tool, { email });
      assert.equal(res.isError, true, email);
      assert.equal(limitCalls.length, 0, email);
      assert.equal(confirmations.length, 0, email);
    }
  });

  it("gives back the address's request when the daily cap refuses the call", async () => {
    const { tool, limiter } = makeTool({ deny: SUBSCRIBE_NEWSLETTER_LIMITS.daily.prefix });
    await call(tool, { email: "person@example.com" });
    assert.equal(limiter.count(SUBSCRIBE_NEWSLETTER_LIMITS.perAddress, "person@example.com"), 0);
    assert.equal(limiter.count(SUBSCRIBE_NEWSLETTER_LIMITS.perIp, "203.0.113.7"), 1);
  });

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
    assert.match(res.content[0].text, /not counted against the address/);
    assert.equal(res.structuredContent.status, "delivery_failed");
    assert.deepEqual(metrics, ["McpFailure_SubscribeNewsletter"]);
  });

  it("does not spend the address on an email that was not sent, so the retry goes through", async () => {
    let failures = 1;
    const sent = [];
    const { tool, limiter } = makeTool({
      requestConfirmation: async (input) => {
        if (failures-- > 0) throw new Error("confirmation_delivery_failed");
        sent.push(input);
      },
    });
    const first = await call(tool, { email: "retry@example.com" });
    assert.equal(first.isError, true);
    assert.equal(limiter.count(SUBSCRIBE_NEWSLETTER_LIMITS.perAddress, "retry@example.com"), 0);
    assert.equal(limiter.count(SUBSCRIBE_NEWSLETTER_LIMITS.daily, "global"), 0);
    const retry = await call(tool, { email: "retry@example.com" });
    assert.equal(retry.isError, undefined, retry.content[0].text);
    assert.equal(retry.structuredContent.status, "confirmation_sent");
    assert.deepEqual(sent, [{ email: "retry@example.com", list: "newsletter" }]);
  });
});
