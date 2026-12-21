import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createContactConfirmationStore,
  sendContactConfirmationEmail,
  isContactConfirmationToken,
  contactDeliveryKey,
  CONTACT_CONFIRMATION_TTL_SECONDS,
} from "../contactConfirmation.mjs";

class PutCommand {
  constructor(input) {
    this.input = input;
  }
}
class GetCommand {
  constructor(input) {
    this.input = input;
  }
}
class UpdateCommand {
  constructor(input) {
    this.input = input;
  }
}

const conditionFailed = () => Object.assign(new Error("condition"), { name: "ConditionalCheckFailedException" });

/**
 * An in-memory stand-in for the confirmation table that applies each
 * operation the store sends, including its conditions, so the store's whole
 * lifecycle (create, review, claim, release, complete) runs end to end.
 */
function fakeTable(clock) {
  const items = new Map();
  const sent = [];
  const client = {
    async send(command) {
      sent.push(command);
      const { input } = command;
      if (command instanceof PutCommand) {
        assert.equal(input.ConditionExpression, "attribute_not_exists(pk)");
        if (items.has(input.Item.pk)) throw conditionFailed();
        items.set(input.Item.pk, { ...input.Item });
        return {};
      }
      if (command instanceof GetCommand) {
        assert.equal(input.ConsistentRead, true);
        const item = items.get(input.Key.pk);
        return item ? { Item: { ...item } } : {};
      }
      const item = items.get(input.Key.pk);
      const now = clock.now;
      if (input.UpdateExpression === "SET claimedAt = :now") {
        assert.match(input.ConditionExpression, /attribute_not_exists\(deliveredAt\)/);
        assert.match(input.ConditionExpression, /#ttl > :now/);
        const stale = input.ExpressionAttributeValues[":stale"];
        const ok =
          item?.email &&
          !item.deliveredAt &&
          item.ttl > now &&
          (item.claimedAt === undefined || item.claimedAt < stale);
        if (!ok) throw conditionFailed();
        item.claimedAt = now;
        return { Attributes: { ...item } };
      }
      if (input.UpdateExpression.startsWith("SET deliveredAt = :now REMOVE claimedAt")) {
        item.deliveredAt = now;
        delete item.claimedAt;
        for (const field of Object.values(input.ExpressionAttributeNames)) delete item[field];
        return {};
      }
      if (input.UpdateExpression === "REMOVE claimedAt") {
        if (!item || item.deliveredAt) throw conditionFailed();
        delete item.claimedAt;
        return {};
      }
      throw new Error(`unexpected update ${input.UpdateExpression}`);
    },
  };
  return { client, items, sent };
}

const contact = {
  name: "Taylor Jones",
  email: "taylor@example.com",
  message: "I would like to discuss a keynote.",
  details: "Intent: Speaking engagement",
};

function makeStore() {
  const clock = { now: 1_800_000_000 };
  const table = fakeTable(clock);
  const store = createContactConfirmationStore({
    client: table.client,
    commands: { PutCommand, GetCommand, UpdateCommand },
    table: "confirmations",
    nowSeconds: () => clock.now,
  });
  return { store, clock, ...table };
}

test("create stores the message under the token's hash with a 24-hour TTL, never the token", async () => {
  const { store, items, clock } = makeStore();
  const token = await store.create(contact);
  assert.ok(isContactConfirmationToken(token));
  assert.equal(Buffer.from(token, "base64url").length, 32);
  const [[pk, item]] = [...items];
  assert.match(pk, /^contact-confirmation-[0-9a-f]{64}$/);
  assert.equal(JSON.stringify(item).includes(token), false);
  assert.equal(item.ttl, clock.now + CONTACT_CONFIRMATION_TTL_SECONDS);
  assert.equal(item.kind, "contact");
  assert.equal(item.message, contact.message);
});

test("read shows a pending message without consuming it, and refuses bad or expired tokens", async () => {
  const { store, clock } = makeStore();
  const token = await store.create(contact);
  assert.deepEqual(await store.read(token), contact);
  assert.deepEqual(await store.read(token), contact);
  assert.equal(await store.read("not-a-token"), null);
  assert.equal(await store.read("b".repeat(43)), null);
  clock.now += CONTACT_CONFIRMATION_TTL_SECONDS;
  assert.equal(await store.read(token), null);
  assert.equal(await store.claim(token), null);
});

test("a claim is exclusive, a failed delivery can be retried, and a delivered record keeps no message", async () => {
  const { store, items, clock } = makeStore();
  const token = await store.create(contact);

  assert.deepEqual(await store.claim(token), contact);
  assert.equal(await store.claim(token), null, "a second press while the first is sending gets nothing");

  await store.release(token);
  assert.deepEqual(await store.claim(token), contact, "a released claim can be taken again");

  await store.complete(token);
  const [item] = [...items.values()];
  for (const field of ["name", "email", "message", "subject", "details", "claimedAt"]) {
    assert.equal(field in item, false, `${field} is dropped after delivery`);
  }
  assert.equal(item.deliveredAt, clock.now);
  assert.equal(await store.read(token), null);
  assert.equal(await store.claim(token), null);
  await store.release(token); // a late release after delivery is a no-op
});

test("a claim abandoned by a crashed request is taken over after its lease", async () => {
  const { store, clock } = makeStore();
  const token = await store.create(contact);
  assert.ok(await store.claim(token));
  clock.now += 30;
  assert.equal(await store.claim(token), null);
  clock.now += 31;
  assert.deepEqual(await store.claim(token), contact);
});

test("the store refuses to run without its table or commands", async () => {
  const store = createContactConfirmationStore({ client: { send: async () => ({}) }, commands: {}, table: "" });
  await assert.rejects(store.create(contact), /contact_confirmation_configuration_missing/);
});

test("the confirmation email links to the review page and carries no text from the request", async () => {
  let request;
  const token = "c".repeat(43);
  await sendContactConfirmationEmail({
    apiKey: "re_key",
    from: "Christian <contact@thechrisgrey.com>",
    to: "taylor@example.com",
    confirmUrl: "https://contact.example.on.aws/confirm",
    token,
    topic: "Speaking engagement",
    fetchImpl: async (url, init) => {
      request = { url, init };
      return { ok: true };
    },
  });
  assert.equal(request.url, "https://api.resend.com/emails");
  const payload = JSON.parse(request.init.body);
  assert.deepEqual(payload.to, ["taylor@example.com"]);
  assert.match(payload.text, new RegExp(`https://contact\\.example\\.on\\.aws/confirm\\?token=${token}`));
  assert.match(payload.text, /AI agent/);
  assert.match(payload.text, /Nothing has been sent/);
  assert.match(payload.text, /Topic: Speaking engagement/);
  assert.equal(request.init.headers["Idempotency-Key"], `confirm-${contactDeliveryKey(token)}`);
  for (const text of [contact.name, contact.message]) {
    assert.equal(payload.text.includes(text), false);
    assert.equal(payload.html.includes(text), false);
  }
});

test("a Resend refusal of the confirmation email is an error", async () => {
  await assert.rejects(
    sendContactConfirmationEmail({
      apiKey: "k",
      from: "f@example.com",
      to: "t@example.com",
      confirmUrl: "https://x.example/confirm",
      token: "d".repeat(43),
      fetchImpl: async () => ({ ok: false, status: 429 }),
    }),
    /resend_email_429/,
  );
});
