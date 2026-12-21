import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { buildActionMcpTools, readActionToolsConfig } from "../actionTools.mjs";

const FULL_ENV = {
  CHAT_RATE_LIMIT_TABLE: "ratelimit",
  RESEND_API_KEY_SECRET_ARN: "arn:aws:secretsmanager:us-east-1:111111111111:secret:thechrisgrey/resend-abc",
  RESEND_FROM_EMAIL: "Christian <hello@thechrisgrey.com>",
  NEWSLETTER_CONFIRMATION_TABLE: "confirmations",
  RESEND_NEWSLETTER_SEGMENT_ID: "seg_news",
  RESEND_BLUEPRINT_SEGMENT_ID: "seg_blueprint",
  CONTACT_CONFIRM_URL: "https://contact.lambda-url.us-east-1.on.aws/confirm",
};

function harness(env = FULL_ENV, { emailFails = false } = {}) {
  const commands = [];
  const emails = [];
  const docClient = {
    send: async (command) => {
      commands.push({ type: command.constructor.name, input: command.input });
      // checkRateLimit reads the new count from an UpdateCommand's ALL_NEW attributes.
      return { Attributes: { requestCount: 1 } };
    },
  };
  const secretsClient = {
    send: async (command) => {
      assert.equal(command.input.SecretId, env.RESEND_API_KEY_SECRET_ARN);
      return { SecretString: JSON.stringify({ RESEND_API_KEY: "re_test" }) };
    },
  };
  const fetchImpl = async (url, init) => {
    emails.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return { ok: !emailFails };
  };
  const tools = buildActionMcpTools({ docClient, requestId: "req-1", env, secretsClient, fetchImpl });
  return { tools, commands, emails, byName: (name) => tools.find((tool) => tool.name === name) };
}

describe("action tools — registration", () => {
  it("lists both tools when fully configured", () => {
    assert.deepEqual(
      harness().tools.map((tool) => tool.name),
      ["subscribe_newsletter", "send_contact_message"],
    );
  });

  it("lists nothing without the Resend secret, sender or confirmation table", () => {
    for (const key of ["RESEND_API_KEY_SECRET_ARN", "RESEND_FROM_EMAIL", "NEWSLETTER_CONFIRMATION_TABLE"]) {
      assert.deepEqual(harness({ ...FULL_ENV, [key]: "" }).tools, [], key);
    }
  });

  it("lists each tool only with its own configuration", () => {
    assert.deepEqual(
      harness({ ...FULL_ENV, RESEND_NEWSLETTER_SEGMENT_ID: "" }).tools.map((tool) => tool.name),
      ["send_contact_message"],
    );
    assert.deepEqual(
      harness({ ...FULL_ENV, CONTACT_CONFIRM_URL: "" }).tools.map((tool) => tool.name),
      ["subscribe_newsletter"],
    );
  });

  it("refuses a confirmation URL that is not https", () => {
    assert.equal(readActionToolsConfig({ CONTACT_CONFIRM_URL: "http://example.com/confirm" }).contactConfirmUrl, "");
  });
});

describe("action tools — wiring", () => {
  it("subscribe_newsletter rate limits, stores a token hash and emails a confirmation that names the AI agent", async () => {
    const { byName, commands, emails } = harness();
    const res = await byName("subscribe_newsletter").handler({
      arguments: { email: "Person@Example.com", list: "blueprint" },
      context: { sourceIp: "203.0.113.9" },
    });
    assert.equal(res.isError, undefined);

    const limits = commands.filter((c) => c.type === "UpdateCommand");
    assert.deepEqual(
      limits.map((c) => c.input.Key.pk.replace(/[0-9a-f]{64}$/, "")),
      ["mcp-newsletter-ip-", "mcp-newsletter-addr-", "mcp-newsletter-daily-"],
    );
    assert.ok(limits.every((c) => c.input.TableName === "ratelimit"));
    assert.equal(JSON.stringify(limits).includes("person@example.com"), false, "the address is only hashed");

    const put = commands.find((c) => c.type === "PutCommand");
    assert.equal(put.input.TableName, "confirmations");
    assert.equal(put.input.Item.email, "person@example.com");
    assert.equal(put.input.Item.segmentId, "seg_blueprint");
    assert.equal(put.input.Item.via, "agent");

    assert.equal(emails.length, 1);
    assert.equal(emails[0].headers.Authorization, "Bearer re_test");
    assert.deepEqual(emails[0].body.to, ["person@example.com"]);
    assert.match(emails[0].body.text, /https:\/\/thechrisgrey\.com\/newsletter\/confirm#[A-Za-z0-9_-]{43}/);
    assert.match(emails[0].body.text, /came through an AI agent/);
  });

  it("send_contact_message stores the message as pending and emails the sender a review link", async () => {
    const { byName, commands, emails } = harness();
    const res = await byName("send_contact_message").handler({
      arguments: {
        name: "Taylor Jones",
        email: "taylor@example.com",
        message: "I would like to invite Christian to give a keynote.",
        intent: "speaking",
      },
      context: { sourceIp: "203.0.113.9" },
    });
    assert.equal(res.isError, undefined);

    const put = commands.find((c) => c.type === "PutCommand");
    assert.equal(put.input.TableName, "confirmations");
    assert.match(put.input.Item.pk, /^contact-confirmation-[0-9a-f]{64}$/);
    assert.equal(put.input.Item.details, "Intent: Speaking engagement");

    assert.equal(emails.length, 1);
    assert.deepEqual(emails[0].body.to, ["taylor@example.com"]);
    assert.match(
      emails[0].body.text,
      /https:\/\/contact\.lambda-url\.us-east-1\.on\.aws\/confirm\?token=[A-Za-z0-9_-]{43}/,
    );
    assert.equal(emails[0].body.text.includes("keynote"), false, "the email carries no text from the request");
  });

  it("a confirmation email that is not sent gives back the address's and the day's requests in DynamoDB", async () => {
    const { byName, commands } = harness(FULL_ENV, { emailFails: true });
    const res = await byName("subscribe_newsletter").handler({
      arguments: { email: "Person+news@Example.com" },
      context: { sourceIp: "203.0.113.9" },
    });
    assert.equal(res.structuredContent.status, "delivery_failed");
    const updates = commands.filter((c) => c.type === "UpdateCommand");
    const checks = updates.filter((c) => c.input.ExpressionAttributeValues[":inc"] === 1);
    const releases = updates.filter((c) => c.input.ExpressionAttributeValues[":dec"] === -1);
    assert.deepEqual(
      releases.map((c) => c.input.Key.pk),
      checks.slice(1).map((c) => c.input.Key.pk),
      "every request but the per-IP one is given back, in the rows that counted it",
    );
    assert.ok(releases.every((c) => c.input.TableName === "ratelimit"));
  });

  it("counts an address's spellings in one row, and emails the address as given", async () => {
    const pks = [];
    for (const email of ["person+a@example.com", "Person+b@Example.com"]) {
      const { byName, commands, emails } = harness();
      await byName("subscribe_newsletter").handler({ arguments: { email }, context: { sourceIp: "203.0.113.9" } });
      pks.push(commands.find((c) => c.input.Key?.pk?.startsWith("mcp-newsletter-addr-")).input.Key.pk);
      assert.deepEqual(emails[0].body.to, [email.toLowerCase()]);
    }
    assert.equal(pks[0], pks[1]);
  });

  it("asking for a list without a segment fails without sending", async () => {
    const { byName, emails } = harness({ ...FULL_ENV, RESEND_BLUEPRINT_SEGMENT_ID: "" });
    const res = await byName("subscribe_newsletter").handler({
      arguments: { email: "person@example.com", list: "blueprint" },
      context: { sourceIp: "203.0.113.9" },
    });
    assert.equal(res.isError, true);
    assert.equal(emails.length, 0);
  });
});
