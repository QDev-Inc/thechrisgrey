import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import {
  buildSendContactMessageMcpTool,
  contactDetails,
  SEND_CONTACT_MESSAGE_LIMITS,
} from "../tools/sendContactMessage.mjs";

function makeTool({ deny = null, unavailable = false, requestConfirmation } = {}) {
  const limitCalls = [];
  const confirmations = [];
  const metrics = [];
  const tool = buildSendContactMessageMcpTool({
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

const valid = {
  name: "Taylor Jones",
  email: "Taylor@Example.com",
  message: "I would like to invite Christian to give a keynote.",
};

describe("send_contact_message — metadata", () => {
  it("says nothing is delivered until the sender confirms", () => {
    const { tool } = makeTool();
    assert.equal(tool.name, "send_contact_message");
    assert.match(tool.description, /Nothing is delivered when you call it/);
    assert.deepEqual(tool.inputSchema.required, ["name", "email", "message"]);
    assert.equal(tool.inputSchema.properties.message.maxLength, 5000);
    assert.equal(tool.inputSchema.additionalProperties, false);
  });
});

describe("send_contact_message — details", () => {
  it("builds the same details the form sends", () => {
    assert.deepEqual(contactDetails({}), { details: "", intent: "general", topic: "General inquiry" });
    assert.deepEqual(contactDetails({ intent: "project" }), {
      details: "Intent: Project / QDEV",
      intent: "project",
      topic: "Project / QDEV",
    });
    assert.equal(
      contactDetails({
        intent: "speaking",
        organization: " Acme ",
        eventDate: "2027-03-14",
        audienceSize: "50-200",
        eventFormat: "Keynote",
      }).details,
      "Intent: Speaking engagement\nOrganization: Acme\nEvent date: 2027-03-14\nAudience size: 50-200\nEvent format: Keynote",
    );
    // Event fields belong to speaking requests only, as on the form.
    assert.equal(contactDetails({ intent: "media", organization: "Acme" }).details, "Intent: Media / press");
  });

  it("refuses values outside the enumerations", () => {
    assert.equal(contactDetails({ intent: "sales" }), null);
    assert.equal(contactDetails({ intent: "speaking", audienceSize: "huge" }), null);
    assert.equal(contactDetails({ intent: "speaking", eventFormat: "Concert" }), null);
  });
});

describe("send_contact_message — confirmation", () => {
  it("validates like the form and asks the sender to confirm", async () => {
    const { tool, confirmations, metrics } = makeTool();
    const res = await call(tool, {
      ...valid,
      subject: "Keynote\nin March",
      intent: "speaking",
      eventFormat: "Keynote",
    });
    assert.equal(res.isError, undefined);
    assert.deepEqual(confirmations, [
      {
        contact: {
          name: "Taylor Jones",
          email: "taylor@example.com",
          message: valid.message,
          subject: "Keynote in March",
          details: "Intent: Speaking engagement\nEvent format: Keynote",
        },
        topic: "Speaking engagement",
      },
    ]);
    assert.match(res.content[0].text, /Nothing has been sent yet/);
    assert.deepEqual(res.structuredContent, {
      status: "confirmation_sent",
      confirmationRequired: true,
      expiresInHours: 24,
    });
    assert.deepEqual(metrics, ["McpCall_SendContactMessage"]);
  });

  it("refuses what the form refuses, before any limit", async () => {
    for (const args of [
      { ...valid, name: "T" },
      { ...valid, email: "nope" },
      { ...valid, message: "short" },
      { ...valid, message: "x".repeat(5001) },
      { ...valid, subject: "x".repeat(201) },
      { ...valid, intent: "sales" },
    ]) {
      const { tool, limitCalls, confirmations } = makeTool();
      const res = await call(tool, args);
      assert.equal(res.isError, true, JSON.stringify(args).slice(0, 80));
      assert.equal(limitCalls.length, 0);
      assert.equal(confirmations.length, 0);
    }
  });
});

describe("send_contact_message — limits", () => {
  it("checks the client IP, the sender address, then the global daily cap", async () => {
    const { tool, limitCalls } = makeTool();
    await call(tool, valid, "198.51.100.4");
    assert.deepEqual(limitCalls, [
      { key: "198.51.100.4", ...SEND_CONTACT_MESSAGE_LIMITS.perIp },
      { key: "taylor@example.com", ...SEND_CONTACT_MESSAGE_LIMITS.perAddress },
      { key: "global", ...SEND_CONTACT_MESSAGE_LIMITS.daily },
    ]);
    assert.equal(SEND_CONTACT_MESSAGE_LIMITS.perIp.maxRequests, 3);
    assert.equal(SEND_CONTACT_MESSAGE_LIMITS.perIp.windowSeconds, 3600);
    assert.equal(SEND_CONTACT_MESSAGE_LIMITS.daily.maxRequests, 20);
    assert.equal(SEND_CONTACT_MESSAGE_LIMITS.daily.windowSeconds, 86400);
  });

  for (const name of ["perIp", "perAddress", "daily"]) {
    it(`a ${name} refusal stores and sends nothing`, async () => {
      const { tool, confirmations, metrics } = makeTool({ deny: SEND_CONTACT_MESSAGE_LIMITS[name].prefix });
      const res = await call(tool, valid);
      assert.equal(res.isError, true);
      assert.equal(res.structuredContent.limit, name);
      assert.equal(confirmations.length, 0);
      assert.deepEqual(metrics, ["McpRejection_SendContactMessage"]);
    });
  }

  it("fails closed when the limiter is unavailable", async () => {
    const { tool, confirmations } = makeTool({ unavailable: true });
    const res = await call(tool, valid);
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /unavailable/);
    assert.equal(confirmations.length, 0);
  });

  it("reports a failed confirmation email", async () => {
    const { tool } = makeTool({
      requestConfirmation: async () => {
        throw new Error("resend_email_500");
      },
    });
    const res = await call(tool, valid);
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /could not be sent/);
  });
});
