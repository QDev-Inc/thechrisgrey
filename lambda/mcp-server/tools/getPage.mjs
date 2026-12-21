import { SITE_ORIGIN } from "lambda-shared/sanityQueries";
import { createLogger } from "lambda-shared/logger";

/**
 * get_page: the text of one page of thechrisgrey.com, as the site publishes it
 * for language models in /llms-full.txt (scripts/generate-llms.js): the page's
 * opening summary and its frequently asked questions.
 *
 * The tool takes a path from a fixed list, never a URL, and only ever fetches
 * the one file on the site's own origin, so a caller cannot point it anywhere
 * else. The file is cached per container and a stale copy is served when a
 * refresh fails.
 */

/**
 * The pages llms-full.txt describes: STATIC_ROUTES in scripts/generate-sitemap.js
 * (the sitemap, the prerender crawl and llms.txt all list the same set). Every
 * one is also a path the chat Lambda accepts (VALID_PATHS in
 * lambda/chat-stream/validation.mjs). __tests__/getPage.test.mjs fails if
 * either drifts. /chat, /admin, /blueprint and /newsletter/confirm are app
 * screens with no text to read.
 */
export const PAGE_PATHS = /** @type {const} */ ([
  "/",
  "/about",
  "/altivum",
  "/foundation",
  "/podcast",
  "/blog",
  "/contact",
  "/links",
  "/beyond-the-assessment",
  "/aws",
  "/claude",
  "/privacy",
]);

export const LLMS_FULL_URL = `${SITE_ORIGIN}/llms-full.txt`;
const FETCH_TIMEOUT_MS = 5000;
const CACHE_TTL_MS = 10 * 60 * 1000;
/** The file is ~25 KB; anything past this is not it. */
const MAX_BYTES = 1_000_000;

/** Tools that read more of a page than its summary, named in the page's answer. */
const RELATED_TOOLS = /** @type {Record<string, string>} */ ({
  "/blog": "Use search_blog to find essays and get_blog_post to read one in full.",
  "/podcast": "Use list_podcast_episodes for every episode and search_podcast to search the transcripts.",
  "/contact": "Use get_contact_options for the direct channels and draft_contact_message for a prefilled message.",
});

/**
 * The page sections of an llms-full.txt, keyed by path. A section is a `## `
 * heading whose first line is `URL: https://thechrisgrey.com/...`; sections
 * without one (the essay index, anything added later) are skipped.
 * @param {string} text
 * @returns {Map<string, { title: string, url: string, body: string }>}
 */
export function parseLlmsFull(text) {
  /** @type {Map<string, { title: string, url: string, body: string }>} */
  const pages = new Map();
  const lines = String(text).replace(/\r\n?/g, "\n").split("\n");
  /** @type {{ title: string, lines: string[] } | null} */
  let current = null;
  const close = () => {
    if (!current) return;
    const body = current.lines.join("\n").trim();
    const [first, ...rest] = body.split("\n");
    const match = /^URL: (https:\/\/thechrisgrey\.com(\/[^\s]*)?)$/.exec(first ?? "");
    if (match) {
      const path = match[2] && match[2] !== "/" ? match[2].replace(/\/+$/, "") : "/";
      if (!pages.has(path)) pages.set(path, { title: current.title, url: match[1], body: rest.join("\n").trim() });
    }
    current = null;
  };
  for (const line of lines) {
    if (line.startsWith("## ")) {
      close();
      current = { title: line.slice(3).trim(), lines: [] };
    } else if (line.startsWith("# ")) {
      close();
    } else if (current) {
      current.lines.push(line);
    }
  }
  close();
  return pages;
}

/** Read a response body as text, refusing more than `maxBytes`. */
async function readCapped(/** @type {Response} */ response, /** @type {number} */ maxBytes) {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("llms-full.txt is larger than expected");
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new Error("llms-full.txt is larger than expected");
    }
    text += decoder.decode(value, { stream: true });
  }
  return text + decoder.decode();
}

/**
 * A cached reader of the site's llms-full.txt.
 * @param {{ fetchImpl?: typeof fetch, now?: () => number, ttlMs?: number, timeoutMs?: number }} [options]
 */
export function createLlmsFullSource({
  fetchImpl = fetch,
  now = Date.now,
  ttlMs = CACHE_TTL_MS,
  timeoutMs = FETCH_TIMEOUT_MS,
} = {}) {
  /** @type {{ pages: Map<string, { title: string, url: string, body: string }>, fetchedAt: number } | null} */
  let cached = null;
  /** @type {Promise<Map<string, { title: string, url: string, body: string }>> | null} */
  let inflight = null;

  async function refresh() {
    const response = await fetchImpl(LLMS_FULL_URL, {
      headers: { accept: "text/plain" },
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`llms-full.txt answered ${response.status}`);
    const pages = parseLlmsFull(await readCapped(response, MAX_BYTES));
    if (pages.size === 0) throw new Error("llms-full.txt has no page sections");
    cached = { pages, fetchedAt: now() };
    return pages;
  }

  return {
    /**
     * The page sections, refreshed once the cache is older than the TTL. A
     * failed refresh serves the stale copy; with no copy at all it throws.
     * @returns {Promise<{ pages: Map<string, { title: string, url: string, body: string }>, stale: boolean }>}
     */
    async get() {
      if (cached && now() - cached.fetchedAt < ttlMs) return { pages: cached.pages, stale: false };
      inflight ??= refresh().finally(() => {
        inflight = null;
      });
      try {
        return { pages: await inflight, stale: false };
      } catch (error) {
        if (cached) return { pages: cached.pages, stale: true };
        throw error;
      }
    },
  };
}

/**
 * @param {{ llmsFull: ReturnType<typeof createLlmsFullSource>, metrics: any, requestId: string }} deps
 */
export function buildGetPageMcpTool({ llmsFull, metrics, requestId }) {
  const log = createLogger(requestId, { service: "mcp-server" });
  return {
    name: "get_page",
    title: "Read a site page",
    description:
      "Read one page of thechrisgrey.com as text: the summary the page opens with and its frequently " +
      "asked questions and answers, the same text the site publishes for language models at " +
      `${LLMS_FULL_URL}. Pages: ${PAGE_PATHS.join(", ")}. Essays are read with get_blog_post. ` +
      "No authentication required.",
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    inputSchema: {
      type: "object",
      properties: {
        path: {
          type: "string",
          enum: [...PAGE_PATHS],
          description: "The page's path on thechrisgrey.com, e.g. '/about' or '/podcast'",
        },
      },
      required: ["path"],
      additionalProperties: false,
    },
    handler: async (/** @type {{ arguments: any }} */ { arguments: args }) => {
      const path = typeof args?.path === "string" ? args.path : "";
      if (!(/** @type {readonly string[]} */ (PAGE_PATHS).includes(path))) {
        return {
          isError: true,
          content: [{ type: "text", text: `Unknown page. Choose one of: ${PAGE_PATHS.join(", ")}.` }],
        };
      }
      metrics?.record("McpCall_GetPage");
      const pageUrl = path === "/" ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}${path}`;
      let result;
      try {
        result = await llmsFull.get();
      } catch (error) {
        metrics?.record("McpFailure_GetPage");
        log.error("mcp_tool_error", {
          tool: "get_page",
          error: error instanceof Error ? error.name : String(error),
          message: error instanceof Error ? error.message : "",
        });
        return {
          isError: true,
          content: [{ type: "text", text: `The page text is unavailable right now. Read it at ${pageUrl}` }],
        };
      }
      if (result.stale) metrics?.record("McpStale_GetPage");
      const page = result.pages.get(path);
      if (!page) {
        metrics?.record("McpEmpty_GetPage");
        return {
          isError: true,
          content: [{ type: "text", text: `${pageUrl} has no published text summary yet. Open the page itself.` }],
        };
      }
      const related = RELATED_TOOLS[path];
      const text = [`# ${page.title}`, `URL: ${page.url}`, "", page.body, related ? `\n${related}` : ""]
        .join("\n")
        .trim();
      return {
        content: [{ type: "text", text }],
        structuredContent: { path, title: page.title, url: page.url, content: page.body, source: LLMS_FULL_URL },
      };
    },
  };
}
