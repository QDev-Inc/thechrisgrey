import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const { mockIsPrerender } = vi.hoisted(() => ({ mockIsPrerender: vi.fn(() => false) }));
vi.mock('../utils/prerender', () => ({ isPrerender: mockIsPrerender }));

import {
  POST_DATA_ID,
  discardEmbeddedPost,
  exposePostForPrerender,
  readEmbeddedPost,
  serializePostData,
} from './embeddedPost';
import type { SanityPost } from './types';

const post = {
  _id: 'post-1',
  title: 'Closing </script><script>alert(1)</script> & <!-- tags',
  slug: { current: 'a-post' },
  excerpt: 'Line\u2028separator and paragraph\u2029separator > done',
  category: 'Technology',
  publishedAt: '2026-01-15T12:00:00Z',
  body: [{ _type: 'block', _key: 'k', children: [{ _type: 'span', text: '<b>not markup</b>' }] }],
} as unknown as SanityPost;

/** Writes a data block the way scripts/prerender.js does, then round-trips it through HTML. */
function embed(json: string, slug = 'a-post', type = 'application/json') {
  const block = document.createElement('script');
  block.type = type;
  block.id = POST_DATA_ID;
  block.dataset.slug = slug;
  block.textContent = json;
  // page.content() serializes script text verbatim; parse that HTML back.
  document.body.innerHTML = `<div id="root"></div>${block.outerHTML}`;
}

describe('embeddedPost', () => {
  beforeEach(() => {
    mockIsPrerender.mockReturnValue(false);
    delete window.__PRERENDER_POST_DATA__;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('serializePostData', () => {
    it('escapes everything that could end the <script> element or open a comment', () => {
      const json = serializePostData(post);
      expect(json).not.toMatch(/[<>&\u2028\u2029]/);
      expect(json).toContain('\\u003c/script\\u003e');
      expect(JSON.parse(json)).toEqual(post);
    });

    it('survives being written into HTML and parsed back as a single script element', () => {
      embed(serializePostData(post));
      expect(document.querySelectorAll('script')).toHaveLength(1);
      expect(readEmbeddedPost('a-post')).toEqual(post);
    });
  });

  describe('readEmbeddedPost', () => {
    it('returns nothing when the page has no block', () => {
      expect(readEmbeddedPost('a-post')).toBeNull();
    });

    it('returns nothing for a block written for another post', () => {
      embed(serializePostData(post), 'another-post');
      expect(readEmbeddedPost('a-post')).toBeNull();
    });

    it('returns nothing for a block that is not a JSON data block', () => {
      embed(serializePostData(post), 'a-post', 'text/plain');
      expect(readEmbeddedPost('a-post')).toBeNull();
    });

    it('returns nothing for unparseable JSON', () => {
      embed('{"_id":');
      expect(readEmbeddedPost('a-post')).toBeNull();
    });

    it('applies the same shape guard as a live response', () => {
      embed(JSON.stringify({ _id: 'post-1', title: 'Missing required fields' }));
      expect(readEmbeddedPost('a-post')).toBeNull();
    });
  });

  it('discardEmbeddedPost removes only the block for that post', () => {
    embed(serializePostData(post), 'another-post');
    discardEmbeddedPost('a-post');
    expect(document.getElementById(POST_DATA_ID)).not.toBeNull();
    discardEmbeddedPost('another-post');
    expect(document.getElementById(POST_DATA_ID)).toBeNull();
  });

  describe('exposePostForPrerender', () => {
    it('leaves the post for the crawl during the prerender crawl', () => {
      mockIsPrerender.mockReturnValue(true);
      exposePostForPrerender('a-post', post);
      expect(window.__PRERENDER_POST_DATA__).toEqual({
        id: POST_DATA_ID,
        slug: 'a-post',
        json: serializePostData(post),
      });
    });

    it('does nothing for a visitor', () => {
      exposePostForPrerender('a-post', post);
      expect(window.__PRERENDER_POST_DATA__).toBeUndefined();
    });
  });
});
