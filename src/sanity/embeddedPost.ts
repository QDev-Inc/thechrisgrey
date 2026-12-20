/**
 * The blog post a prerendered page carries with it.
 *
 * A prerendered blog post is a client snapshot: its article arrives by fetch,
 * so the crawl's server render lacks it and the page boots with createRoot
 * (scripts/prerender.js, src/main.tsx). React's first commit replaces the
 * snapshot, so without the post already in hand that commit drew the loading
 * skeleton over an article the reader was already looking at.
 *
 * So during the crawl BlogPost hands the post it fetched to the crawl
 * (exposePostForPrerender), and the crawl writes it into the page as a data
 * block after #root:
 *
 *   <script type="application/json" id="__post-data" data-slug="...">{...}</script>
 *
 * A JSON script is never executed, so the CSP's script-src does not apply to
 * it. Script text is serialized raw, so every `<`, `>` and `&` in the JSON is
 * written as a \u escape: the CMS text can then never close the element or
 * open a comment. BlogPost's first render reads it back (readEmbeddedPost),
 * checks it with the same shape guard as a live response, shows it at once
 * and revalidates against Sanity in the background.
 */
import { isPrerender } from '../utils/prerender';
import { isSanityPost } from './guards';
import type { SanityPost } from './types';

/**
 * The data block's element id. The crawl takes it from the page (see
 * PrerenderPostData). The leading underscores keep it out of the ids that
 * article headings get from slugify(), which strips underscores, so a heading
 * such as "Post data" can never share it.
 */
export const POST_DATA_ID = '__post-data';

/** What BlogPost leaves on window for the crawl to embed. */
export interface PrerenderPostData {
  id: string;
  slug: string;
  /** The post as JSON, safe to place verbatim inside a <script> element. */
  json: string;
}

const UNSAFE_IN_SCRIPT = /[<>&\u2028\u2029]/g;

/**
 * JSON for a <script type="application/json"> block. The escaped characters
 * can only occur inside JSON strings, where a \u escape means the same thing,
 * so JSON.parse returns the original post.
 */
export function serializePostData(post: SanityPost): string {
  return JSON.stringify(post).replace(
    UNSAFE_IN_SCRIPT,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

/** During the prerender crawl only: offer the fetched post to the crawl to embed. */
export function exposePostForPrerender(slug: string, post: SanityPost): void {
  if (!isPrerender()) return;
  window.__PRERENDER_POST_DATA__ = { id: POST_DATA_ID, slug, json: serializePostData(post) };
}

function embeddedBlock(slug: string): HTMLScriptElement | null {
  if (typeof document === 'undefined') return null;
  const block = document.getElementById(POST_DATA_ID);
  if (!(block instanceof HTMLScriptElement) || block.type !== 'application/json') return null;
  return block.dataset.slug === slug ? block : null;
}

/** The post embedded in the page for this slug, or null if there is none or it fails the shape guard. */
export function readEmbeddedPost(slug: string): SanityPost | null {
  const block = embeddedBlock(slug);
  if (!block) return null;
  try {
    const data: unknown = JSON.parse(block.textContent ?? '');
    return isSanityPost(data) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Removes the block once Sanity has answered, so a later visit to the same post
 * in this tab starts from the post cache or the network, not a build-time copy.
 */
export function discardEmbeddedPost(slug: string): void {
  embeddedBlock(slug)?.remove();
}
