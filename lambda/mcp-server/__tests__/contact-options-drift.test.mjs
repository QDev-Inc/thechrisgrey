import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CONTACT_INTENTS, AUDIENCE_SIZES, EVENT_FORMATS } from "../tools/sendContactMessage.mjs";

// Drift guard: send_contact_message offers exactly the /contact form's choices,
// so a message an agent sends reads as one the form would have sent. The
// Lambda cannot import the TypeScript modules, so read them as text, as
// chat-stream's contact-intents-drift.test.mjs does.
const HERE = dirname(fileURLToPath(import.meta.url));
const read = (path) => readFileSync(resolve(HERE, "../../../src/data", path), "utf8");

test("send_contact_message's intents and labels are the contact form's", () => {
  const formIntents = [
    ...read("contactIntents.ts").matchAll(/\{\s*value:\s*'([^']+)',\s*label:\s*'([^']+)'\s*\}/g),
  ].map((m) => ({ value: m[1], label: m[2] }));
  assert.ok(formIntents.length >= 6, `expected to parse the contact intents, got ${JSON.stringify(formIntents)}`);
  assert.deepEqual([...CONTACT_INTENTS], formIntents);
});

test("send_contact_message's speaking options are the contact form's", () => {
  const source = read("contact.ts");
  const list = (name) => {
    const match = source.match(new RegExp(`export const ${name} = \\[([^\\]]*)\\] as const`));
    assert.ok(match, `expected to find ${name} in src/data/contact.ts`);
    return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  assert.deepEqual([...AUDIENCE_SIZES], list("AUDIENCE_SIZES"));
  assert.deepEqual([...EVENT_FORMATS], list("EVENT_FORMATS"));
});
