import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DRAFT_INTENTS } from "../tools/draftMessage.mjs";

// Drift guard: draft_message's intent enum mirrors the contact form's intents in
// src/data/contactIntents.ts. A value only the tool knows is a draft the form
// silently drops back to "General inquiry"; a value only the form knows is an
// intent Alti can never hand off to. The Lambda cannot import the TypeScript
// module, so read it as text, as validation-drift.test.mjs does for routes.ts.
const HERE = dirname(fileURLToPath(import.meta.url));
const CONTACT_INTENTS_TS = resolve(HERE, "../../../src/data/contactIntents.ts");

function extractFormIntents() {
  const source = readFileSync(CONTACT_INTENTS_TS, "utf8");
  return [...source.matchAll(/\{\s*value:\s*'([^']+)',\s*label:/g)].map((m) => m[1]);
}

test("draft_message offers exactly the contact form's intents", () => {
  const formIntents = extractFormIntents();
  // Fails loudly instead of passing vacuously if the file's shape changes.
  assert.ok(formIntents.length >= 6, `expected to parse the contact intents, got ${JSON.stringify(formIntents)}`);
  assert.deepEqual([...DRAFT_INTENTS].sort(), [...formIntents].sort());
});
