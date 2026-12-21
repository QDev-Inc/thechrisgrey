import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { VALID_PATHS } from "../../chat-stream/validation.mjs";
import { buildLlmsFullTxt, describePages, describePosts } from "../../../scripts/generate-llms.js";
import {
  LLMS_FULL_URL,
  PAGE_PATHS,
  buildGetPageMcpTool,
  createLlmsFullSource,
  parseLlmsFull,
} from "../tools/getPage.mjs";

/** STATIC_ROUTES, read as text: importing generate-sitemap.js would build a Sanity client. */
function staticRoutes() {
  const source = readFileSync(new URL("../../../scripts/generate-sitemap.js", import.meta.url), "utf8");
  const block = source.slice(source.indexOf("const staticPages = ["), source.indexOf("export const STATIC_ROUTES"));
  return [...block.matchAll(/url:\s*'([^']+)'/g)].map((m) => m[1]);
}

// A file in the exact format the build writes (scripts/generate-llms.js), so a
// change to the generator that the parser cannot read fails here.
const titles = new Map(PAGE_PATHS.map((path) => [path, path === "/" ? "Home" : `Title of ${path}`]));
const summaries = Object.fromEntries(PAGE_PATHS.map((path) => [path, `Summary of ${path}.`]));
const pages = describePages(PAGE_PATHS, titles, summaries);
const FIXTURE = buildLlmsFullTxt({
  pages,
  posts: describePosts([{ slug: "an-essay", title: "An Essay", excerpt: "About things." }]),
  faqs: new Map([["/about", [{ question: "Who is Christian Perez?", answer: "A former Green Beret." }]]]),
});

function textResponse(body, init = {}) {
  return new Response(body, { status: 200, headers: { "content-type": "text/plain" }, ...init });
}

describe("PAGE_PATHS", () => {
  it("is exactly the page set llms-full.txt describes (STATIC_ROUTES)", () => {
    const routes = staticRoutes();
    assert.ok(routes.length > 10, `parsed ${routes.length} routes from generate-sitemap.js`);
    assert.deepEqual([...PAGE_PATHS].sort(), [...routes].sort());
  });

  it("only offers paths the chat Lambda accepts, and never the admin console", () => {
    for (const path of PAGE_PATHS) assert.ok(VALID_PATHS.has(path), `${path} is in VALID_PATHS`);
    assert.ok(!PAGE_PATHS.includes(/** @type {any} */ ("/admin")));
  });
});

describe("parseLlmsFull", () => {
  it("reads every page section of the generated file, and skips the essay index", () => {
    const parsed = parseLlmsFull(FIXTURE);
    assert.deepEqual([...parsed.keys()].sort(), [...PAGE_PATHS].sort());
    assert.equal(parsed.get("/").url, "https://thechrisgrey.com/");
    assert.equal(parsed.get("/about").title, "Title of /about");
    assert.match(parsed.get("/about").body, /Summary of \/about\./);
    assert.match(parsed.get("/about").body, /\*\*Who is Christian Perez\?\*\*\n\nA former Green Beret\./);
    assert.doesNotMatch(parsed.get("/privacy").body, /An Essay/);
  });

  it("ignores sections without a URL line and URLs on another host", () => {
    const parsed = parseLlmsFull(
      "# Site\n\n## Agent access\n\nMCP: ...\n\n## Evil\n\nURL: https://evil.example/about\n\nx\n",
    );
    assert.equal(parsed.size, 0);
  });
});

describe("createLlmsFullSource", () => {
  it("fetches only the site's llms-full.txt, without following redirects, and caches it", async () => {
    const calls = [];
    let clock = 0;
    const source = createLlmsFullSource({
      fetchImpl: async (url, init) => {
        calls.push({ url, init });
        return textResponse(FIXTURE);
      },
      now: () => clock,
      ttlMs: 1000,
    });
    await source.get();
    await source.get();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, LLMS_FULL_URL);
    assert.equal(calls[0].init.redirect, "error");
    assert.ok(calls[0].init.signal, "the fetch has a timeout signal");
    clock = 2000;
    await source.get();
    assert.equal(calls.length, 2, "refreshes after the TTL");
  });

  it("serves the stale copy when a refresh fails, and throws with no copy", async () => {
    let clock = 0;
    let fail = false;
    const source = createLlmsFullSource({
      fetchImpl: async () => {
        if (fail) throw new Error("network down");
        return textResponse(FIXTURE);
      },
      now: () => clock,
      ttlMs: 1000,
    });
    await source.get();
    fail = true;
    clock = 5000;
    const stale = await source.get();
    assert.equal(stale.stale, true);
    assert.ok(stale.pages.has("/about"));

    const empty = createLlmsFullSource({ fetchImpl: async () => textResponse("nope", { status: 503 }) });
    await assert.rejects(empty.get(), /503/);
  });

  it("refuses a body far larger than the file", async () => {
    const source = createLlmsFullSource({
      fetchImpl: async () => textResponse("x", { headers: { "content-length": String(5_000_000) } }),
    });
    await assert.rejects(source.get(), /larger than expected/);
  });
});

describe("get_page", () => {
  const metrics = { record() {} };
  const llmsFull = createLlmsFullSource({ fetchImpl: async () => textResponse(FIXTURE) });
  const tool = buildGetPageMcpTool({ llmsFull, metrics, requestId: "t" });

  it("declares the path as an enum of the readable pages", () => {
    assert.deepEqual(tool.inputSchema.properties.path.enum, [...PAGE_PATHS]);
    assert.equal(tool.inputSchema.additionalProperties, false);
  });

  it("returns the page's summary and FAQ, and points at the deeper tools", async () => {
    const about = await tool.handler({ arguments: { path: "/about" } });
    assert.equal(about.isError, undefined);
    assert.match(about.content[0].text, /^# Title of \/about\nURL: https:\/\/thechrisgrey\.com\/about/);
    assert.equal(about.structuredContent.source, LLMS_FULL_URL);
    const blog = await tool.handler({ arguments: { path: "/blog" } });
    assert.match(blog.content[0].text, /get_blog_post/);
  });

  it("refuses a path outside the list, including URLs", async () => {
    for (const path of ["/admin", "https://evil.example/", "/blog/an-essay", ""]) {
      const result = await tool.handler({ arguments: { path } });
      assert.equal(result.isError, true, path);
    }
  });

  it("reports an unreachable site as an error with the page's URL", async () => {
    const down = buildGetPageMcpTool({
      llmsFull: createLlmsFullSource({
        fetchImpl: async () => {
          throw new Error("down");
        },
      }),
      metrics,
      requestId: "t",
    });
    const result = await down.handler({ arguments: { path: "/podcast" } });
    assert.equal(result.isError, true);
    assert.match(result.content[0].text, /https:\/\/thechrisgrey\.com\/podcast/);
  });
});
