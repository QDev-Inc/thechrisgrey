import assert from "node:assert/strict";
import { test } from "node:test";
import { createNewsletterHandler, subscribeContact } from "../index.mjs";

const ORIGIN = "https://thechrisgrey.com";

function baseConfig(overrides = {}) {
  return {
    allowedOrigins: [ORIGIN],
    turnstileSecret: "turnstile-secret",
    segmentId: "segment_123",
    blueprintSegmentId: "blueprint_segment",
    ...overrides,
  };
}

function makeEvent({ method = "POST", origin = ORIGIN, body, ip = "9.9.9.9" } = {}) {
  return {
    requestContext: { http: { method, sourceIp: ip } },
    headers: { origin, "x-request-id": "request-123" },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}

function makeHandler({ allowed = true, turnstilePass = true, subscribe = async () => {}, config = {} } = {}) {
  return createNewsletterHandler({
    checkRateLimitImpl: async () => ({ allowed }),
    verifyTurnstileImpl: async () => turnstilePass,
    getApiKey: async () => "re_test_key",
    requestConfirmation: subscribe,
    confirmSubscription: async () => ({ ok: true, source: "newsletter" }),
    config: baseConfig(config),
  });
}

test("GET health endpoint succeeds without invoking integrations", async () => {
  const response = await makeHandler()(makeEvent({ method: "GET" }));
  assert.equal(response.statusCode, 200);
  assert.equal(JSON.parse(response.body).service, "newsletter-subscription");
});

test("rejects requests from an unapproved origin", async () => {
  const response = await makeHandler()(
    makeEvent({ origin: "https://evil.example", body: { email: "person@example.com" } }),
  );
  assert.equal(response.statusCode, 403);
});

test("rejects invalid email addresses", async () => {
  const response = await makeHandler()(makeEvent({ body: { email: "not-an-email" } }));
  assert.equal(response.statusCode, 400);
  assert.equal(JSON.parse(response.body).error, "invalid_email");
});

test("enforces the rate limit before Turnstile or Resend", async () => {
  const response = await makeHandler({ allowed: false })(makeEvent({ body: { email: "person@example.com" } }));
  assert.equal(response.statusCode, 429);
});

test("rejects an invalid Turnstile token", async () => {
  const response = await makeHandler({ turnstilePass: false })(
    makeEvent({ body: { email: "person@example.com", turnstileToken: "bad" } }),
  );
  assert.equal(response.statusCode, 403);
});

test("accepts a valid subscriber and normalizes their email", async () => {
  let received;
  const response = await makeHandler({
    subscribe: async (input) => {
      received = input;
    },
  })(makeEvent({ body: { email: " Person@Example.com " } }));
  assert.equal(response.statusCode, 202);
  assert.deepEqual(received, {
    apiKey: "re_test_key",
    email: "person@example.com",
    segmentId: "segment_123",
    source: "newsletter",
    origin: ORIGIN,
  });
});

test("returns a generic provider failure", async () => {
  const response = await makeHandler({
    subscribe: async () => {
      throw new Error("provider unavailable");
    },
  })(makeEvent({ body: { email: "person@example.com" } }));
  assert.equal(response.statusCode, 502);
  assert.equal(JSON.parse(response.body).error, "subscription_unavailable");
});

test("subscribeContact creates a Resend contact in its newsletter segment", async () => {
  let request;
  await subscribeContact({
    apiKey: "re_test_key",
    email: "person@example.com",
    segmentId: "segment_123",
    fetchImpl: async (url, init) => {
      request = { url, init };
      return { ok: true, status: 201 };
    },
  });
  assert.equal(request.url, "https://api.resend.com/contacts");
  assert.equal(request.init.headers.Authorization, "Bearer re_test_key");
  assert.deepEqual(JSON.parse(request.init.body), {
    email: "person@example.com",
    unsubscribed: false,
    segments: [{ id: "segment_123" }],
  });
});

test("subscribeContact reactivates an existing contact and ignores an existing segment", async () => {
  const requests = [];
  const responses = [
    { ok: false, status: 409 },
    { ok: true, status: 200 },
    { ok: false, status: 409 },
  ];
  await subscribeContact({
    apiKey: "re_test_key",
    email: "person@example.com",
    segmentId: "segment_123",
    fetchImpl: async (url, init) => {
      requests.push({ url, init });
      return responses.shift();
    },
  });
  assert.equal(requests.length, 3);
  assert.equal(requests[1].init.method, "PATCH");
  assert.equal(requests[2].url, "https://api.resend.com/contacts/person%40example.com/segments/segment_123");
});

test("missing Turnstile configuration rejects requests", async () => {
  const response = await makeHandler({ config: { turnstileSecret: "" } })(
    makeEvent({ body: { email: "person@example.com" } }),
  );
  assert.equal(response.statusCode, 503);
});

function confirmHandler({ allowed = true, onConfirm = async () => ({ ok: true, source: "newsletter" }) } = {}) {
  return createNewsletterHandler({
    checkRateLimitImpl: async () => ({ allowed }),
    verifyTurnstileImpl: async () => assert.fail("confirmation never asks for Turnstile"),
    getApiKey: async () => "re_test_key",
    requestConfirmation: async () => assert.fail("confirmation must not start a signup"),
    confirmSubscription: onConfirm,
    config: baseConfig(),
  });
}

test("a body holding only a confirmation token is confirmed without the site Origin", async () => {
  let confirmed;
  const handler = confirmHandler({
    onConfirm: async (input) => {
      confirmed = input;
      return { ok: true, source: "blueprint" };
    },
  });
  for (const origin of [null, "", "https://mail.example"]) {
    const response = await handler(makeEvent({ origin, body: { confirmationToken: "a".repeat(43) } }));
    assert.equal(response.statusCode, 200);
    assert.deepEqual(JSON.parse(response.body), { ok: true, source: "blueprint" });
  }
  assert.deepEqual(confirmed, { apiKey: "re_test_key", token: "a".repeat(43) });
});

test("an Origin-less confirmation stays rate limited and refuses a bad token", async () => {
  const limited = await confirmHandler({ allowed: false })(
    makeEvent({ origin: null, body: { confirmationToken: "a".repeat(43) } }),
  );
  assert.equal(limited.statusCode, 429);
  const invalid = await confirmHandler({ onConfirm: async () => ({ ok: false }) })(
    makeEvent({ origin: null, body: { confirmationToken: "nope" } }),
  );
  assert.equal(invalid.statusCode, 400);
  assert.equal(JSON.parse(invalid.body).error, "confirmation_invalid");
});

test("a token with any other field still needs the site Origin", async () => {
  const response = await confirmHandler()(
    makeEvent({ origin: "https://evil.example", body: { confirmationToken: "a".repeat(43), email: "x@example.com" } }),
  );
  assert.equal(response.statusCode, 403);
  assert.equal(JSON.parse(response.body).error, "forbidden_origin");
});

test("a subscribe request without the site Origin is still refused, and malformed JSON from one is a 403", async () => {
  const subscribe = await confirmHandler()(makeEvent({ origin: null, body: { email: "person@example.com" } }));
  assert.equal(subscribe.statusCode, 403);
  const malformed = await confirmHandler()({
    requestContext: { http: { method: "POST", sourceIp: "9.9.9.9" } },
    headers: { origin: "https://evil.example" },
    body: "{not json",
  });
  assert.equal(malformed.statusCode, 403);
});
