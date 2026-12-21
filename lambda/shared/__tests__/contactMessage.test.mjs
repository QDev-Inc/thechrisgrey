import assert from "node:assert/strict";
import { test } from "node:test";
import { validateContactBody, sendContactEmail, AGENT_SUBJECT_TAG } from "../contactMessage.mjs";
import { mailboxKey, normalizeEmailAddress } from "../emailAddress.mjs";
import { extractResendApiKey, escapeHtml } from "../resend.mjs";

function validBody(overrides = {}) {
  return {
    name: "Taylor Jones",
    email: "taylor@example.com",
    message: "I would like to discuss a keynote.",
    ...overrides,
  };
}

test("validateContactBody keeps the form's limits", () => {
  assert.deepEqual(validateContactBody(validBody({ email: "  Taylor@Example.COM " })), {
    name: "Taylor Jones",
    email: "taylor@example.com",
    message: "I would like to discuss a keynote.",
  });
  assert.equal(validateContactBody(validBody({ name: "T" })), null);
  assert.equal(validateContactBody(validBody({ name: "x".repeat(101) })), null);
  assert.equal(validateContactBody(validBody({ email: "not-an-email" })), null);
  assert.equal(validateContactBody(validBody({ message: "too short" })), null);
  assert.equal(validateContactBody(validBody({ message: "x".repeat(5001) })), null);
  assert.equal(validateContactBody(validBody({ subject: "x".repeat(201) })), null);
  assert.equal(validateContactBody(validBody({ details: "x".repeat(1001) })), null);
  assert.equal(validateContactBody(null), null);
});

test("validateContactBody folds a multi-line subject onto one line", () => {
  assert.equal(
    validateContactBody(validBody({ subject: "Hello\r\nBcc: x@example.com" })).subject,
    "Hello  Bcc: x@example.com",
  );
});

test("normalizeEmailAddress trims, lowercases and refuses implausible or oversized addresses", () => {
  assert.equal(normalizeEmailAddress(" A@B.CO "), "a@b.co");
  assert.equal(normalizeEmailAddress("a@b"), "");
  assert.equal(normalizeEmailAddress(`${"a".repeat(250)}@b.co`), "");
  assert.equal(normalizeEmailAddress(42), "");
});

test("extractResendApiKey reads a JSON secret or a plaintext key", () => {
  assert.equal(extractResendApiKey('{"RESEND_API_KEY":"re_json"}'), "re_json");
  assert.equal(extractResendApiKey("re_plain"), "re_plain");
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
});

test("sendContactEmail uses Resend's email endpoint with an idempotency key", async () => {
  let request;
  await sendContactEmail({
    apiKey: "re_test_key",
    from: "Christian <contact@thechrisgrey.com>",
    recipient: "christian@example.com",
    contact: { name: "Taylor <Jones>", email: "taylor@example.com", message: "Hello <there>" },
    requestId: "request-123",
    fetchImpl: async (url, init) => {
      request = { url, init };
      return { ok: true };
    },
  });
  assert.equal(request.url, "https://api.resend.com/emails");
  assert.equal(request.init.headers.Authorization, "Bearer re_test_key");
  assert.equal(request.init.headers["Idempotency-Key"], "contact-request-123");
  const payload = JSON.parse(request.init.body);
  assert.equal(payload.reply_to, "taylor@example.com");
  assert.match(payload.html, /Taylor &lt;Jones&gt;/);
  assert.match(payload.html, /Hello &lt;there&gt;/);
});

test("sendContactEmail surfaces a Resend failure without exposing its response", async () => {
  await assert.rejects(
    () =>
      sendContactEmail({
        apiKey: "re_test_key",
        from: "from@example.com",
        recipient: "to@example.com",
        contact: validBody(),
        requestId: "request-123",
        fetchImpl: async () => ({ ok: false, status: 422 }),
      }),
    /resend_email_422/,
  );
});

test("sendContactEmail tags a message an AI agent sent and keeps its own idempotency key", async () => {
  let request;
  await sendContactEmail({
    apiKey: "re_test_key",
    from: "from@example.com",
    recipient: "to@example.com",
    contact: { ...validBody(), subject: "Keynote in March" },
    requestId: "request-123",
    idempotencyKey: "contact-confirmation-abc",
    viaAgent: true,
    fetchImpl: async (url, init) => {
      request = { url, init };
      return { ok: true };
    },
  });
  const payload = JSON.parse(request.init.body);
  assert.equal(payload.subject, `${AGENT_SUBJECT_TAG} Keynote in March`);
  assert.match(payload.text, /^Sent through an AI agent/);
  assert.match(payload.html, /Sent through an AI agent/);
  assert.equal(payload.tags[0].value, "thechrisgrey-contact-agent");
  assert.equal(request.init.headers["Idempotency-Key"], "contact-confirmation-abc");
});

test("sendContactEmail leaves a form message untagged", async () => {
  let payload;
  await sendContactEmail({
    apiKey: "k",
    from: "from@example.com",
    recipient: "to@example.com",
    contact: validBody(),
    requestId: "r",
    fetchImpl: async (_url, init) => {
      payload = JSON.parse(init.body);
      return { ok: true };
    },
  });
  assert.equal(payload.subject, "Website inquiry from Taylor Jones");
  assert.doesNotMatch(payload.text, /AI agent/);
});

test("normalizeEmailAddress accepts a bare address only, never a display name or a second recipient", () => {
  for (const value of [
    '"x"<victim@example.com>',
    "Name <victim@example.com>",
    "<victim@example.com>",
    "victim@example.com, other@example.com",
    "victim@example.com;other@example.com",
    "victim(comment)@example.com",
    "vic\\tim@example.com",
    "victim@[127.0.0.1]",
    "victim@example.com.",
    "victim@.example.com",
    "victim@example..com",
    "vic\u0000tim@example.com",
    "victim@exa mple.com",
  ]) {
    assert.equal(normalizeEmailAddress(value), "", value);
  }
  for (const value of [
    "first.last+tag@example.co.uk",
    "o'brien@example.com",
    "user_name-1@sub.example.io",
    "jos\u00e9@example.com",
  ]) {
    assert.equal(normalizeEmailAddress(value), value.toLowerCase(), value);
  }
});

test("mailboxKey folds the spellings of one inbox into one key", () => {
  const gmail = ["victim@gmail.com", "Victim+0@gmail.com", "v.i.c.t.i.m+9@gmail.com", "vic.tim@googlemail.com"];
  for (const value of gmail) assert.equal(mailboxKey(value), "victim@gmail.com", value);
  assert.equal(mailboxKey("first.last+news@example.com"), "first.last@example.com");
  assert.notEqual(mailboxKey("first.last@example.com"), mailboxKey("firstlast@example.com"));
  assert.equal(mailboxKey("+only@example.com"), "+only@example.com");
  assert.equal(mailboxKey("Name <victim@gmail.com>"), "");
  assert.equal(mailboxKey(undefined), "");
});
