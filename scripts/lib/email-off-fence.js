/* global document -- fenceRootFromEmailObfuscation runs inside the crawled page (page.evaluate). */
/**
 * The `<!--email_off-->` fence scripts/prerender.js puts around #root, so that
 * Cloudflare's Scrape Shield email obfuscation leaves the site's addresses
 * readable to agents that read HTML. See "Email addresses stay readable" in
 * scripts/prerender.js for why; scripts/validate-prerender-seo.mjs checks the
 * saved pages with emailOffFenceProblem.
 */
export const EMAIL_OFF_OPEN = 'email_off';
export const EMAIL_OFF_CLOSE = '/email_off';

// Runs INSIDE the page (page.evaluate), so it must stay self-contained. Safe to
// run twice: it replaces a fence it finds around #root.
export function fenceRootFromEmailObfuscation({ open, close }) {
  const root = document.getElementById('root');
  if (!root) return 'the page has no #root';
  const isFence = (node, text) => node && node.nodeType === 8 && node.data === text;
  if (isFence(root.previousSibling, open)) root.previousSibling.remove();
  if (isFence(root.nextSibling, close)) root.nextSibling.remove();
  root.before(document.createComment(open));
  root.after(document.createComment(close));
  return null;
}

/**
 * Why the saved HTML does not fence #root from Cloudflare's email obfuscation,
 * or null when it does: one `<!--email_off-->` right before `<div id="root"`,
 * and one `<!--/email_off-->` after the element closes (the `<div>` tags between
 * the two comments balance once script and style bodies are set aside).
 */
export function emailOffFenceProblem(html) {
  const openTag = `<!--${EMAIL_OFF_OPEN}-->`;
  const closeTag = `<!--${EMAIL_OFF_CLOSE}-->`;
  const opens = html.split(openTag).length - 1;
  const closes = html.split(closeTag).length - 1;
  if (opens !== 1 || closes !== 1) return `expected one ${openTag} and one ${closeTag}, found ${opens} and ${closes}`;
  const start = html.indexOf(openTag);
  const end = html.indexOf(closeTag);
  if (!/^\s*<div id="root"[\s>]/.test(html.slice(start + openTag.length))) {
    return `${openTag} must come right before <div id="root">`;
  }
  if (end < start) return `${closeTag} comes before ${openTag}`;
  const fenced = html.slice(start, end).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '');
  const opened = (fenced.match(/<div\b/gi) || []).length;
  const closed = (fenced.match(/<\/div>/gi) || []).length;
  if (opened !== closed) return `${closeTag} must come after #root closes, not inside it`;
  return null;
}
