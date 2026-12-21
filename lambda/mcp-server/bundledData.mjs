import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/**
 * JSON data the MCP server serves from elsewhere in the repository: the podcast
 * transcript snapshot and the episode list (package-assets.json). The deploy
 * copies each file into the package's bundled/ directory
 * (scripts/lib/package-assets.mjs) and refuses a package without them; a local
 * run or a test, where nothing is staged, reads the repository file itself.
 *
 * A file is read once per container. A failure is remembered too: the package
 * cannot gain a file while warm, so re-reading on every call only adds latency.
 */

const MANIFEST_URL = new URL("./package-assets.json", import.meta.url);
const REPO_ROOT_URL = new URL("../../", import.meta.url);

/** @type {Map<string, { value?: any, error?: Error }>} */
const cache = new Map();

/** @returns {Record<string, string>} package path -> repository path */
function manifestAssets() {
  const assets = JSON.parse(readFileSync(MANIFEST_URL, "utf8"))?.assets;
  if (!assets || typeof assets !== "object") throw new Error("package-assets.json lists no assets");
  return assets;
}

/**
 * The parsed JSON of a bundled file, by its package path (a key of
 * package-assets.json, e.g. "bundled/podcast-episodes.json"). Throws when the
 * file is neither in the package nor in a repository checkout.
 * @param {string} target
 * @returns {any}
 */
export function loadBundledJson(target) {
  const cached = cache.get(target);
  if (cached) {
    if (cached.error) throw cached.error;
    return cached.value;
  }
  try {
    const source = manifestAssets()[target];
    if (typeof source !== "string") throw new Error(`${target} is not listed in package-assets.json`);
    const candidates = [new URL(`./${target}`, import.meta.url), new URL(source, REPO_ROOT_URL)].map((url) =>
      fileURLToPath(url),
    );
    const file = candidates.find((candidate) => existsSync(candidate));
    if (!file) throw new Error(`${target} is missing from this package`);
    const value = JSON.parse(readFileSync(file, "utf8"));
    cache.set(target, { value });
    return value;
  } catch (error) {
    const failure = error instanceof Error ? error : new Error(String(error));
    cache.set(target, { error: failure });
    throw failure;
  }
}
