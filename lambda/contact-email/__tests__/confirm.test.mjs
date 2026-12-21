import assert from "node:assert/strict";
import { test } from "node:test";
import { createContactEmailHandler } from "../index.mjs";

const TOKEN = "T".repeat(43);
const PENDING = {
  name: "Taylor <script>alert(1)</script>",
  email: "taylor@example.com",
  message: "I would like to discuss a keynote.\nSecond line.",
  subject: "Keynote",
  details: "Intent: Speaking engagement",
};

function fakeConfirmations({ pending = PENDING, claimable = true } = {}) {
  const calls = [];
  return {
    calls,
    read: async (token) => {
      calls.push(["read", token]);
      return token === TOKEN ? pending : null;
    },
    claim: async (token) => {
      calls.push(["claim", token]);
      return token === TOKEN && claimable ? pending : null;
    },
    complete: async (token) => {
      calls.push(["complete", token]);
    },
    release: async (token) => {
      calls.push(["release", token]);
    },
  };
}

function makeHandler({ confirmations = fakeConfirmations(), allowed = true, sendEmail = async () => {}, config } = {}) {
  return createContactEmailHandler({
    checkRateLimitImpl: async () => assert.fail("the form limiter must not run on /confirm"),
    checkConfirmRateLimitImpl: async () => ({ allowed }),
    verifyTurnstileImpl: async () => assert.fail("/confirm never asks for Turnstile"),
    getApiKey: async () => "re_test_key",
    sendEmail,
    confirmations,
    config: {
      allowedOrigins: ["https://thechrisgrey.com"],
      turnstileSecret: "turnstile-secret",
      from: "Christian <contact@thechrisgrey.com>",
      recipient: "christian@example.com",
      ...config,
    },
  });
}

function getEvent(token = TOKEN, headers = {}) {
  return {
    rawPath: "/confirm",
    requestContext: { http: { method: "GET", sourceIp: "9.9.9.9" } },
    headers,
    queryStringParameters: token === null ? undefined : { token },
  };
}

function formPost(token = TOKEN, { base64 = false, origin = "https://abc.lambda-url.us-east-1.on.aws" } = {}) {
  const body = new URLSearchParams({ token }).toString();
  return {
    rawPath: "/confirm",
    requestContext: { http: { method: "POST", sourceIp: "9.9.9.9" } },
    headers: { "content-type": "application/x-www-form-urlencoded", origin },
    body: base64 ? Buffer.from(body).toString("base64") : body,
    isBase64Encoded: base64,
  };
}

function jsonPost(body) {
  return {
    rawPath: "/confirm",
    requestContext: { http: { method: "POST", sourceIp: "9.9.9.9" } },
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  };
}

test("GET shows the pending message, escaped, with a Send form, and sends nothing", async () => {
  let sent = 0;
  const confirmations = fakeConfirmations();
  const response = await makeHandler({
    confirmations,
    sendEmail: async () => {
      sent++;
    },
  })(getEvent());
  assert.equal(response.statusCode, 200);
  assert.match(response.headers["Content-Type"], /text\/html/);
  assert.match(response.headers["Content-Security-Policy"], /default-src 'none'/);
  assert.match(response.headers["Content-Security-Policy"], /form-action 'self'/);
  assert.equal(response.headers["Referrer-Policy"], "no-referrer");
  assert.equal(response.headers["Cache-Control"], "no-store");
  assert.match(response.body, /Taylor &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(response.body.includes("<script>"), false);
  assert.match(response.body, /<form method="post" action="\/confirm">/);
  assert.match(response.body, new RegExp(`name="token" value="${TOKEN}"`));
  assert.match(response.body, /Nothing has been sent yet/);
  // The warning comes before the requester's text, and their name is never shown as "From".
  const warning = response.body.indexOf("If that was not you, ignore it");
  assert.ok(warning > 0, "the page says how to ignore a request that is not yours");
  assert.ok(warning < response.body.indexOf("Taylor &lt;script&gt;"), "the warning precedes the request's text");
  assert.match(response.body, /Someone asked an AI agent to send the message below/);
  assert.equal(response.body.includes("<dt>From</dt>"), false);
  assert.match(response.body, /<dt>Name in the request<\/dt>/);
  assert.equal(sent, 0);
  assert.deepEqual(confirmations.calls, [["read", TOKEN]]);
});

test("GET with an unknown, malformed or missing token is a 410 page", async () => {
  for (const token of ["U".repeat(43), "short", null]) {
    const response = await makeHandler()(getEvent(token));
    assert.equal(response.statusCode, 410);
    assert.match(response.body, /no longer works/);
  }
});

test("GET asks for JSON only when the caller does", async () => {
  const response = await makeHandler()(getEvent(TOKEN, { accept: "application/json" }));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true, pending: PENDING });
});

test("the form POST delivers once, tagged as an agent message, from any origin and without Turnstile", async () => {
  let sent;
  const confirmations = fakeConfirmations();
  const response = await makeHandler({
    confirmations,
    sendEmail: async (input) => {
      sent = input;
    },
  })(formPost());
  assert.equal(response.statusCode, 200);
  assert.match(response.body, /Message sent/);
  assert.equal(sent.viaAgent, true);
  assert.equal(sent.contact, PENDING);
  assert.equal(sent.recipient, "christian@example.com");
  assert.match(sent.idempotencyKey, /^contact-confirmation-[0-9a-f]{64}$/);
  assert.deepEqual(confirmations.calls, [
    ["claim", TOKEN],
    ["complete", TOKEN],
  ]);
});

test("a base64-encoded form body is decoded", async () => {
  const response = await makeHandler()(formPost(TOKEN, { base64: true }));
  assert.equal(response.statusCode, 200);
});

test("a JSON POST with confirmationToken gets a JSON answer", async () => {
  const response = await makeHandler()(jsonPost({ confirmationToken: TOKEN }));
  assert.equal(response.statusCode, 200);
  assert.deepEqual(JSON.parse(response.body), { ok: true, status: "sent" });
});

test("a used or expired token sends nothing", async () => {
  let sent = 0;
  const response = await makeHandler({
    confirmations: fakeConfirmations({ claimable: false }),
    sendEmail: async () => {
      sent++;
    },
  })(jsonPost({ confirmationToken: TOKEN }));
  assert.equal(response.statusCode, 410);
  assert.equal(JSON.parse(response.body).error, "confirmation_invalid");
  assert.equal(sent, 0);
});

test("a failed delivery releases the claim so the link can be used again", async () => {
  const confirmations = fakeConfirmations();
  const response = await makeHandler({
    confirmations,
    sendEmail: async () => {
      throw new Error("resend_email_500");
    },
  })(formPost());
  assert.equal(response.statusCode, 502);
  assert.match(response.body, /not sent/);
  assert.deepEqual(confirmations.calls, [
    ["claim", TOKEN],
    ["release", TOKEN],
  ]);
});

test("the confirm limiter runs before any lookup", async () => {
  const confirmations = fakeConfirmations();
  const response = await makeHandler({ confirmations, allowed: false })(formPost());
  assert.equal(response.statusCode, 429);
  assert.deepEqual(confirmations.calls, []);
});

test("without its table or delivery configuration the route is unavailable", async () => {
  assert.equal((await makeHandler({ confirmations: null })(getEvent())).statusCode, 503);
  assert.equal((await makeHandler({ config: { recipient: "" } })(formPost())).statusCode, 503);
});

test("other methods are refused", async () => {
  const event = { ...getEvent(), requestContext: { http: { method: "DELETE", sourceIp: "1.1.1.1" } } };
  assert.equal((await makeHandler()(event)).statusCode, 405);
});
