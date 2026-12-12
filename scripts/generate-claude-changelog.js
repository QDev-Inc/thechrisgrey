/**
 * Fetches the public Claude changelog feed and writes the newest entries to
 * src/data/generatedClaudeChangelog.json for the /claude page.
 *
 * Runs at build time because the feed sends no Access-Control-Allow-Origin
 * header, so a browser on thechrisgrey.com cannot read it directly (and doing
 * so would also need a new connect-src entry in the CSP).
 *
 * The checked-in JSON is the fallback: if the feed is unreachable or does not
 * parse into at least one valid entry, the existing file is left untouched and
 * the build continues. A changelog list must never fail a deploy.
 *
 * Usage: node scripts/generate-claude-changelog.js
 */

import { writeFileSync, realpathSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const FEED_URL = 'https://claude.com/changelog/rss.xml';
export const CHANGELOG_URL = 'https://claude.com/changelog';
/** Entries kept in the data file. The page shows fewer; see ClaudeChangelog.tsx. */
export const MAX_ITEMS = 12;
/** Only links under this prefix are accepted, so the page can never link elsewhere. */
const LINK_PREFIX = 'https://claude.com/changelog/';
const MAX_TITLE_LENGTH = 160;
const FETCH_TIMEOUT_MS = 10_000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" };

/** Decode the XML entities a feed title can carry. */
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, name) => {
    const key = name.toLowerCase();
    if (key in ENTITIES) return ENTITIES[key];
    if (key.startsWith('#x')) return String.fromCodePoint(parseInt(key.slice(2), 16));
    if (key.startsWith('#')) return String.fromCodePoint(parseInt(key.slice(1), 10));
    return match;
  });
}

/** Text of the first `<tag>` in an item, with CDATA unwrapped and tags stripped. */
function tagText(item, tag) {
  const match = item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
  if (!match) return '';
  const raw = match[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1');
  return decodeEntities(raw.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parse RSS 2.0 XML into validated changelog entries, newest first.
 * An entry is dropped unless it has a title, a link under the changelog path,
 * and a parseable date.
 */
export function parseChangelogFeed(xml, { maxItems = MAX_ITEMS } = {}) {
  if (typeof xml !== 'string') return [];
  const items = [];
  for (const [, body] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const title = tagText(body, 'title').slice(0, MAX_TITLE_LENGTH);
    const link = tagText(body, 'link');
    const date = new Date(tagText(body, 'pubDate'));
    if (!title || !link.startsWith(LINK_PREFIX) || Number.isNaN(date.getTime())) continue;
    let url;
    try {
      url = new URL(link);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' || url.hostname !== 'claude.com') continue;
    items.push({ title, url: url.href, publishedAt: date.toISOString() });
  }
  items.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return items.slice(0, maxItems);
}

async function main() {
  const outputPath = resolve(__dirname, '../src/data/generatedClaudeChangelog.json');
  try {
    const response = await fetch(FEED_URL, {
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: { Accept: 'application/rss+xml, application/xml;q=0.9' },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const items = parseChangelogFeed(await response.text());
    if (items.length === 0) throw new Error('feed parsed to zero valid entries');
    const data = { feedUrl: FEED_URL, changelogUrl: CHANGELOG_URL, generatedAt: new Date().toISOString(), items };
    writeFileSync(outputPath, `${JSON.stringify(data, null, 2)}\n`);
    console.log(`Claude changelog: wrote ${items.length} entries (newest: ${items[0].publishedAt.slice(0, 10)}).`);
  } catch (error) {
    console.warn(`⚠️  Claude changelog not refreshed (${error.message}). Keeping the checked-in entries.`);
  }
}

// Run only when executed directly, so tests can import the parser.
// process.argv[1] may be a non-path (REPL, `node -e`), hence the try/catch.
function isDirectRun() {
  try {
    return import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}
if (isDirectRun()) {
  main();
}
