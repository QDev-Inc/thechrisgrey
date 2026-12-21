import { test } from "node:test";
import assert from "node:assert/strict";
import { createNewsletterConfirmationService } from "../newsletterConfirmation.mjs";

class Command {
  constructor(input) {
    this.input = input;
  }
}
const commands = { PutCommand: Command, UpdateCommand: Command };

function createConfirmationService(options) {
  return createNewsletterConfirmationService({ commands, ...options });
}

test("a signup sends a confirmation without activating the contact and stores only the token hash", async () => {
  let stored, sent;
  const service = createConfirmationService({
    client: {
      send: async (command) => {
        stored = command.input.Item;
      },
    },
    table: "confirmations",
    from: "sender@example.com",
    subscribe: async () => assert.fail("signup must not subscribe"),
    fetchImpl: async (_url, init) => {
      sent = JSON.parse(init.body);
      return { ok: true };
    },
  });
  await service.request({
    apiKey: "test",
    email: "person@example.com",
    source: "blueprint",
    segmentId: "blueprint",
    origin: "https://thechrisgrey.com",
  });
  const link = sent.text.match(/https:\/\/[^\s]+/)[0];
  const token = new URL(link).hash.slice(1);
  assert.equal(token.length, 43);
  assert.equal(JSON.stringify(stored).includes(token), false);
  assert.equal(stored.source, "blueprint");
  assert.equal(stored.segmentId, "blueprint");
  assert.match(sent.text, /Blueprint waitlist/);
});

test("only a valid unconsumed confirmation can activate a contact", async () => {
  let subscribed = 0,
    consumed = false;
  const service = createConfirmationService({
    client: {
      send: async (command) => {
        assert.match(command.input.ConditionExpression, /attribute_not_exists\(consumedAt\)/);
        assert.match(command.input.ConditionExpression, /#ttl > :now/);
        if (consumed) throw Object.assign(new Error("used"), { name: "ConditionalCheckFailedException" });
        consumed = true;
        return { Attributes: { email: "person@example.com", source: "blueprint", segmentId: "blueprint" } };
      },
    },
    table: "confirmations",
    from: "sender@example.com",
    subscribe: async (input) => {
      subscribed++;
      assert.equal(input.segmentId, "blueprint");
    },
  });
  assert.deepEqual(await service.confirm({ apiKey: "test", token: "invalid" }), { ok: false });
  const token = "a".repeat(43);
  assert.deepEqual(await service.confirm({ apiKey: "test", token }), { ok: true, source: "blueprint" });
  assert.deepEqual(await service.confirm({ apiKey: "test", token }), { ok: false });
  assert.equal(subscribed, 1);
});

test("provider failures cannot be retried with the same consumed token", async () => {
  let consumed = false;
  const service = createConfirmationService({
    client: {
      send: async () => {
        if (consumed) throw Object.assign(new Error("used"), { name: "ConditionalCheckFailedException" });
        consumed = true;
        return { Attributes: { email: "person@example.com", source: "newsletter", segmentId: "newsletter" } };
      },
    },
    table: "confirmations",
    from: "sender@example.com",
    subscribe: async () => {
      throw new Error("provider unavailable");
    },
  });
  await assert.rejects(service.confirm({ apiKey: "test", token: "a".repeat(43) }), /provider unavailable/);
  assert.deepEqual(await service.confirm({ apiKey: "test", token: "a".repeat(43) }), { ok: false });
});

function captureRequest() {
  const captured = { stored: undefined, sent: undefined };
  const service = createConfirmationService({
    client: {
      send: async (command) => {
        captured.stored = command.input;
      },
    },
    table: "confirmations",
    from: "sender@example.com",
    fetchImpl: async (_url, init) => {
      captured.sent = JSON.parse(init.body);
      return { ok: true };
    },
  });
  return { service, captured };
}

test("a request through an AI agent says so in the email and on the stored record", async () => {
  const { service, captured } = captureRequest();
  await service.request({
    apiKey: "test",
    email: "person@example.com",
    source: "newsletter",
    segmentId: "newsletter",
    origin: "https://thechrisgrey.com",
    via: "agent",
  });
  assert.match(captured.sent.text, /came through an AI agent/);
  assert.match(captured.sent.html, /came through an AI agent/);
  assert.equal(captured.stored.Item.via, "agent");
  assert.match(captured.sent.text, /^Confirm that you want to join Christian Perez's newsletter/);
});

test("a site request carries no agent note", async () => {
  const { service, captured } = captureRequest();
  await service.request({
    apiKey: "test",
    email: "person@example.com",
    source: "newsletter",
    segmentId: "newsletter",
    origin: "https://thechrisgrey.com",
  });
  assert.doesNotMatch(captured.sent.text, /AI agent/);
  assert.equal(captured.stored.Item.via, "site");
});

test("tokens are 256-bit, distinct per request and expire after 24 hours", async () => {
  const tokens = new Set();
  for (let i = 0; i < 20; i++) {
    const { service, captured } = captureRequest();
    const before = Math.floor(Date.now() / 1000);
    await service.request({
      apiKey: "test",
      email: "person@example.com",
      source: "newsletter",
      segmentId: "newsletter",
      origin: "https://thechrisgrey.com",
    });
    const token = new URL(captured.sent.text.match(/https:\/\/[^\s]+/)[0]).hash.slice(1);
    assert.match(token, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(Buffer.from(token, "base64url").length, 32);
    tokens.add(token);
    const ttl = captured.stored.Item.ttl;
    assert.ok(ttl >= before + 86400 && ttl <= before + 86401, `ttl ${ttl} is 24 hours out`);
    assert.equal(captured.stored.ConditionExpression, "attribute_not_exists(pk)");
  }
  assert.equal(tokens.size, 20);
});
