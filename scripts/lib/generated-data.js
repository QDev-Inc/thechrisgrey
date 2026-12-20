/**
 * Shared write rule for the build-time data files under src/data/ that the
 * pages render from (generate-blog-previews.js, generate-podcast-guests.js).
 *
 * Those files are checked in, and the pages render them in their server and
 * prerendered markup, so a build must never replace a good file with nothing.
 * When the fetch fails or comes back empty, the COMMITTED file is left exactly
 * as it is and stays the fallback. An empty array is written only to bootstrap
 * a file that does not exist yet, so the import resolves and the build can go
 * on. A transient Sanity timeout therefore costs freshness, never content.
 *
 * The output is pretty-printed with a trailing newline, the form git diffs
 * read best, and is written only when it changed, so a build that fetched the
 * same content leaves the file (and its mtime) alone.
 */
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'fs';
import { resolve } from 'path';
import { fileURLToPath } from 'url';

/** The file's text for `items`: stable formatting, so identical content is byte-identical. */
function serializeGeneratedList(items) {
  return JSON.stringify(items, null, 2) + '\n';
}

/**
 * Fetch a list and write it to `outputPath`, under the keep-on-failure rule above.
 *
 * @param {object} options
 * @param {string} options.label log prefix, e.g. 'blog-previews'
 * @param {() => Promise<unknown>} options.fetchItems the network read
 * @param {string} options.outputPath the checked-in JSON file
 * @param {(items: unknown[]) => unknown[]} [options.prepare] shapes and filters the
 *   fetched rows; an empty result is treated like an empty fetch
 * @returns {Promise<{ status: 'written' | 'unchanged' | 'kept' | 'bootstrapped', count: number }>}
 */
export async function writeGeneratedList({ label, fetchItems, outputPath, prepare = (items) => items }) {
  let items = null;
  try {
    const fetched = await fetchItems();
    items = Array.isArray(fetched) ? prepare(fetched) : null;
  } catch (error) {
    console.warn(`[${label}] WARN fetch failed:`, error?.message ?? error);
  }

  if (!Array.isArray(items) || items.length === 0) {
    if (existsSync(outputPath)) {
      console.warn(`[${label}] WARN nothing fetched — keeping the existing data at ${outputPath}`);
      return { status: 'kept', count: 0 };
    }
    writeFileSync(outputPath, serializeGeneratedList([]), 'utf-8');
    console.warn(`[${label}] WARN nothing fetched and no existing file — bootstrapped empty ${outputPath}`);
    return { status: 'bootstrapped', count: 0 };
  }

  const text = serializeGeneratedList(items);
  if (existsSync(outputPath) && readFileSync(outputPath, 'utf-8') === text) {
    console.log(`[${label}] ${items.length} item(s) unchanged at ${outputPath}`);
    return { status: 'unchanged', count: items.length };
  }
  writeFileSync(outputPath, text, 'utf-8');
  console.log(`[${label}] Wrote ${items.length} item(s) to ${outputPath}`);
  return { status: 'written', count: items.length };
}

/**
 * True when the module at `moduleUrl` (its `import.meta.url`) was run as
 * `node <file>` rather than imported, so a test can import a generator without
 * a fetch and a src/data write happening as a side effect. realpathSync
 * resolves symlinks on both sides; a non-path argv[1] (REPL, `node -e`) is
 * never the entry.
 */
export function isEntryModule(moduleUrl) {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return realpathSync(resolve(entry)) === realpathSync(fileURLToPath(moduleUrl));
  } catch {
    return false;
  }
}
