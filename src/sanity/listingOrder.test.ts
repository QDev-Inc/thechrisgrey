import { describe, it, expect } from 'vitest';
import { orderBlogListing } from './listingOrder';

const post = (title: string, publishedAt: string, isFeatured = false) => ({ title, publishedAt, isFeatured });

describe('orderBlogListing', () => {
  it('leads with the most recent featured post, then every other post newest first', () => {
    const posts = [
      post('keating', '2026-01-09T10:00:00Z', true),
      post('incognito', '2026-07-13T20:41:36Z'),
      post('control', '2026-01-22T16:21:12Z', true),
      post('caste', '2026-06-29T21:33:26Z'),
      post('boston', '2026-01-24T03:33:44Z'),
    ];

    expect(orderBlogListing(posts).map((p) => p.title)).toEqual([
      'control', // newest of the two featured posts
      'incognito',
      'caste',
      'boston',
      'keating', // the older featured post keeps its place by date
    ]);
  });

  it('is plain newest-first when nothing is featured', () => {
    const posts = [
      post('a', '2026-01-01T00:00:00Z'),
      post('c', '2026-03-01T00:00:00Z'),
      post('b', '2026-02-01T00:00:00Z'),
    ];
    expect(orderBlogListing(posts).map((p) => p.title)).toEqual(['c', 'b', 'a']);
  });

  it('does not mutate its input and keeps equal dates in their given order', () => {
    const posts = [post('first', '2026-01-01T00:00:00Z'), post('second', '2026-01-01T00:00:00Z')];
    const snapshot = [...posts];
    expect(orderBlogListing(posts).map((p) => p.title)).toEqual(['first', 'second']);
    expect(posts).toEqual(snapshot);
  });

  it('sorts an unparseable date last instead of scrambling the list', () => {
    const posts = [
      post('broken', 'not a date'),
      post('new', '2026-02-01T00:00:00Z'),
      post('old', '2026-01-01T00:00:00Z'),
    ];
    expect(orderBlogListing(posts).map((p) => p.title)).toEqual(['new', 'old', 'broken']);
  });

  it('returns an empty list for no posts', () => {
    expect(orderBlogListing([])).toEqual([]);
  });
});
