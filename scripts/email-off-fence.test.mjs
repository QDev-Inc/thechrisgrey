/* global document, Node -- these tests run in jsdom, the stand-in for the crawled page. */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  EMAIL_OFF_CLOSE,
  EMAIL_OFF_OPEN,
  emailOffFenceProblem,
  fenceRootFromEmailObfuscation,
} from './lib/email-off-fence.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const prerenderSrc = readFileSync(resolve(HERE, 'prerender.js'), 'utf8');

const ROOT =
  '<div id="root" data-ssr="hydrate"><main><p>Write to <a href="mailto:christian.perez@altivum.ai">' +
  'christian.perez@altivum.ai</a></p><div><div></div></div></main></div>';
const page = (body) => `<!DOCTYPE html><html><head><title>Contact</title></head><body>${body}</body></html>`;

describe('the email_off fence around #root', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('puts the comment pair around #root, outside it, in the live page', () => {
    document.body.innerHTML = `${ROOT}<script type="application/json" id="__post-data">{}</script>`;
    expect(fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE })).toBeNull();
    const root = document.getElementById('root');
    expect(root.previousSibling.nodeType).toBe(Node.COMMENT_NODE);
    expect(root.previousSibling.data).toBe('email_off');
    expect(root.nextSibling.data).toBe('/email_off');
    // Nothing inside #root changed, so hydration sees exactly what React renders.
    expect(root.outerHTML).toBe(ROOT);
    expect(emailOffFenceProblem(page(document.body.innerHTML))).toBeNull();
  });

  it("takes the embedded post's data block inside the fence, right after #root", () => {
    // The block is written after #root and holds the article's text, which can
    // carry an address (or a token shaped like one, e.g. a code sample's "n@qml.qnode").
    document.body.innerHTML = `${ROOT}\n<p>between</p>\n<script type="application/json" id="__post-data">{"a":"n@qml.qnode"}</script>`;
    expect(
      fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE, trailingIds: ['__post-data'] }),
    ).toBeNull();
    const root = document.getElementById('root');
    const block = document.getElementById('__post-data');
    expect(root.nextSibling).toBe(block);
    expect(block.nextSibling.data).toBe('/email_off');
    expect(root.outerHTML).toBe(ROOT);
    expect(emailOffFenceProblem(page(document.body.innerHTML))).toBeNull();
    // Run twice: still one fence, still around both.
    fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE, trailingIds: ['__post-data'] });
    expect(block.nextSibling.data).toBe('/email_off');
    expect(emailOffFenceProblem(page(document.body.innerHTML))).toBeNull();
  });

  it('refuses saved HTML with an address outside the fence', () => {
    const block = '<script type="application/json" id="__post-data">{"a":"n@qml.qnode"}</script>';
    expect(emailOffFenceProblem(page(`<!--email_off-->${ROOT}<!--/email_off-->${block}`))).toMatch(
      /outside the fence: n@qml\.qnode/,
    );
    expect(emailOffFenceProblem(page(`<!--email_off-->${ROOT}${block}<!--/email_off-->`))).toBeNull();
    const head = '<!DOCTYPE html><html><head><meta name="x" content="a@b.co"></head><body>';
    expect(emailOffFenceProblem(`${head}<!--email_off-->${ROOT}<!--/email_off--></body></html>`)).toMatch(
      /outside the fence: a@b\.co/,
    );
  });

  it('fences the post block on every blog route the crawl saves', () => {
    expect(prerenderSrc).toMatch(/trailingIds: \[POST_DATA_BLOCK_ID\]/);
    const embeddedPostSrc = readFileSync(resolve(HERE, '../src/sanity/embeddedPost.ts'), 'utf8');
    const pageId = embeddedPostSrc.match(/export const POST_DATA_ID = '([^']+)'/)?.[1];
    expect(pageId).toBeTruthy();
    expect(prerenderSrc).toContain(`const POST_DATA_BLOCK_ID = '${pageId}';`);
  });

  it('is safe to run twice: one fence, never two', () => {
    document.body.innerHTML = ROOT;
    fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE });
    fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE });
    expect(emailOffFenceProblem(page(document.body.innerHTML))).toBeNull();
  });

  it('reports a page without #root', () => {
    document.body.innerHTML = '<main></main>';
    expect(fenceRootFromEmailObfuscation({ open: EMAIL_OFF_OPEN, close: EMAIL_OFF_CLOSE })).toMatch(/#root/);
  });

  it('accepts saved HTML whose fence wraps the whole of #root', () => {
    expect(emailOffFenceProblem(page(`<!--email_off-->${ROOT}<!--/email_off--><script src="/a.js"></script>`))).toBe(
      null,
    );
  });

  it('refuses saved HTML with no fence, a lone comment, or two fences', () => {
    expect(emailOffFenceProblem(page(ROOT))).toMatch(/expected one/);
    expect(emailOffFenceProblem(page(`<!--email_off-->${ROOT}`))).toMatch(/expected one/);
    expect(emailOffFenceProblem(page(`<!--email_off--><!--email_off-->${ROOT}<!--/email_off-->`))).toMatch(
      /expected one/,
    );
  });

  it('refuses a fence that does not start right at #root', () => {
    expect(emailOffFenceProblem(page(`<!--email_off--><header></header>${ROOT}<!--/email_off-->`))).toMatch(
      /right before/,
    );
  });

  it('refuses a closing comment inside #root, which would leave the rest of it exposed', () => {
    const inside = ROOT.replace('</main>', '<!--/email_off--></main>');
    expect(emailOffFenceProblem(page(`<!--email_off-->${inside}`))).toMatch(/after #root closes/);
  });

  it('ignores <div> text inside a script when it balances the tags', () => {
    const withScript = ROOT.replace('<main>', '<main><script type="application/ld+json">{"x":"<div"}</script>');
    expect(emailOffFenceProblem(page(`<!--email_off-->${withScript}<!--/email_off-->`))).toBeNull();
  });

  it('is applied by the crawl to every route and to the 404 snapshot before the HTML is read', () => {
    const calls = prerenderSrc.match(
      /await fenceEmailAddresses\(page, [^)]+\);\s*const html = await page\.content\(\);/g,
    );
    expect(calls).toHaveLength(2);
    expect(prerenderSrc).toContain('await fenceEmailAddresses(page, NOT_FOUND_SENTINEL);');
    expect(prerenderSrc).toContain('await fenceEmailAddresses(page, route);');
  });
});
