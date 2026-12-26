import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CONTACT_CHANNELS,
  CONTACT_FORM_ANCHOR,
  CONTACT_INTENTS,
  CONTACT_LIMITS,
  DIRECT_EMAIL,
  MAILTO_MAX_CHARS,
  PHONE_DISPLAY,
  PHONE_E164,
  buildContactLinks,
  buildDraftContactMessageMcpTool,
  buildGetContactOptionsMcpTool,
} from "../tools/contact.mjs";

const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");

// Drift guards: these tools describe the /contact page, so every value must be
// the one the site shows. The Lambda cannot import the TypeScript modules, so
// they are read as text, as chat-stream's contact-intents-drift test does.
describe("matches the site", () => {
  it("offers exactly the contact form's intents, with their labels", () => {
    const source = read("src/data/contactIntents.ts");
    const formIntents = [...source.matchAll(/\{\s*value:\s*'([^']+)',\s*label:\s*'([^']+)'\s*\}/g)].map((m) => ({
      value: m[1],
      label: m[2],
    }));
    assert.ok(formIntents.length >= 6, `parsed ${formIntents.length} intents`);
    assert.deepEqual([...CONTACT_INTENTS], formIntents);
  });

  it("opens the page at the form's own anchor", () => {
    const [, anchor] = read("src/data/contactIntents.ts").match(/CONTACT_FORM_ANCHOR = '([^']+)'/) ?? [];
    assert.equal(CONTACT_FORM_ANCHOR, anchor);
  });

  it("lists the channels the contact page lists", () => {
    const contact = read("src/data/contact.ts");
    const links = read("src/constants/links.ts");
    assert.ok(contact.includes(`detail: '${PHONE_DISPLAY}'`));
    assert.ok(links.includes(`'tel:${PHONE_E164}'`));
    for (const channel of CONTACT_CHANNELS.filter((c) => c.kind === "email")) {
      assert.ok(contact.includes(`detail: '${channel.value}'`), `${channel.value} is on /contact`);
      assert.ok(links.includes(`'${channel.href}'`), `${channel.href} is a site link`);
    }
    assert.ok(links.includes(`email: 'mailto:${DIRECT_EMAIL}'`));
  });

  it("uses the form's own field limits and prefill parameters", () => {
    const form = read("src/hooks/useContactForm.ts");
    assert.match(form, new RegExp(`subject: \\{ max: ${CONTACT_LIMITS.subjectMax} \\}`));
    assert.match(
      form,
      new RegExp(`message: \\{ min: ${CONTACT_LIMITS.messageMin}, max: ${CONTACT_LIMITS.messageMax} \\}`),
    );
    assert.match(form, /pick = \(key: 'subject' \| 'message' \| 'intent'\)/);
  });
});

describe("buildContactLinks", () => {
  it("prefills the form through the query the page reads", () => {
    const draft = { intent: "speaking", subject: "Keynote & panel", message: "Line one\nLine two: 50% sure?" };
    const { formUrl, mailto } = buildContactLinks(draft);
    const url = new URL(formUrl);
    assert.equal(url.origin + url.pathname, "https://thechrisgrey.com/contact");
    assert.equal(url.searchParams.get("intent"), draft.intent);
    assert.equal(url.searchParams.get("subject"), draft.subject);
    assert.equal(url.searchParams.get("message"), draft.message);
    assert.equal(url.hash, `#${CONTACT_FORM_ANCHOR}`);
    assert.equal(
      mailto,
      `mailto:${DIRECT_EMAIL}?subject=Keynote%20%26%20panel&body=Line%20one%0ALine%20two%3A%2050%25%20sure%3F`,
    );
  });

  it("keeps a # in the draft out of the fragment", () => {
    const { formUrl } = buildContactLinks({
      intent: "general",
      subject: "Issue #7",
      message: "See #7 and #8, please.",
    });
    const url = new URL(formUrl);
    assert.equal(url.searchParams.get("subject"), "Issue #7");
    assert.equal(url.searchParams.get("message"), "See #7 and #8, please.");
    assert.equal(url.hash, `#${CONTACT_FORM_ANCHOR}`);
  });

  it("drops the mailto link when it would be too long for mail clients", () => {
    const { mailto } = buildContactLinks({ intent: "general", subject: "Hi", message: "x".repeat(MAILTO_MAX_CHARS) });
    assert.equal(mailto, null);
  });
});

describe("draft_contact_message", () => {
  const tool = buildDraftContactMessageMcpTool({ metrics: { record() {} } });

  it("prepares a draft and sends nothing", async () => {
    const result = await tool.handler({
      arguments: { intent: "podcast", subject: "Guest idea", message: "I would like to suggest a guest." },
    });
    assert.equal(result.isError, undefined);
    assert.equal(result.structuredContent.sent, false);
    assert.match(result.content[0].text, /Nothing has been sent/);
    assert.equal(new URL(result.structuredContent.formUrl).searchParams.get("intent"), "podcast");
  });

  it("defaults the intent to general and strips control characters", async () => {
    const result = await tool.handler({
      arguments: { subject: "Hello\r\nBcc: x@example.com", message: "  A message\u0007 that is long enough.  " },
    });
    assert.equal(result.structuredContent.intent, "general");
    assert.equal(result.structuredContent.subject, "Hello Bcc: x@example.com");
    assert.equal(result.structuredContent.message, "A message that is long enough.");
  });

  it("refuses an unknown intent and out-of-range fields", async () => {
    for (const args of [
      { intent: "sales", subject: "Hi", message: "Long enough message." },
      { subject: "", message: "Long enough message." },
      { subject: "x".repeat(201), message: "Long enough message." },
      { subject: "Hi", message: "short" },
      { subject: "Hi", message: "x".repeat(5001) },
    ]) {
      const result = await tool.handler({ arguments: args });
      assert.equal(result.isError, true, JSON.stringify(args).slice(0, 60));
    }
  });
});

describe("get_contact_options", () => {
  it("names the direct channels, intents, limits and reply window", async () => {
    const result = await buildGetContactOptionsMcpTool().handler();
    const text = result.content[0].text;
    assert.match(text, new RegExp(DIRECT_EMAIL.replace(/\./g, "\\.")));
    assert.match(text, /\(615\) 219-9425/);
    assert.match(text, /24-48 hours/);
    assert.equal(result.structuredContent.contactForm.humanVerification, true);
    const formUrl = `https://thechrisgrey.com/contact#${CONTACT_FORM_ANCHOR}`;
    assert.equal(result.structuredContent.contactForm.url, formUrl);
    assert.ok(text.includes(`Contact form: ${formUrl} (`));
    assert.equal(result.structuredContent.intents.length, CONTACT_INTENTS.length);
  });
});
