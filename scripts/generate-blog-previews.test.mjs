import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, statSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { generateBlogPreviews, isListingCard, QUERY } from './generate-blog-previews.js';
import { BLOG_LISTING_QUERY } from '../src/sanity/queries';
import { isSanityPostPreview } from '../src/sanity/guards';

/** A listing card with every field the page renders. */
const card = (slug, extra = {}) => ({
  _id: `post-${slug}`,
  title: `Title ${slug}`,
  slug: { current: slug },
  excerpt: `Excerpt ${slug}`,
  category: 'Leadership',
  publishedAt: '2026-06-29T21:33:26.120Z',
  image: null,
  readingTime: 5,
  isFeatured: false,
  tags: null,
  series: null,
  seriesOrder: null,
  ...extra,
});

// The committed listing this file stands in for. /blog renders its index and
// its CollectionPage hasPart from it, so losing it ships a /blog with no links.
const COMMITTED = [card('a-post'), card('another-post')];

let dir;
let outputPath;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'blog-previews-'));
  outputPath = join(dir, 'generatedBlogPreviews.json');
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

const seedCommitted = () => writeFileSync(outputPath, JSON.stringify(COMMITTED, null, 2) + '\n', 'utf-8');

describe('generateBlogPreviews', () => {
  it('writes the whole listing card for every fetched post, in the fetched order', async () => {
    const fresh = [card('newest'), card('older', { isFeatured: true })];
    const result = await generateBlogPreviews({ fetchPosts: async () => fresh, outputPath });

    expect(result).toEqual({ status: 'written', count: 2 });
    expect(JSON.parse(readFileSync(outputPath, 'utf-8'))).toEqual(fresh);
  });

  it('drops a post missing a field the card needs and keeps the rest', async () => {
    const result = await generateBlogPreviews({
      fetchPosts: async () => [card('good'), { ...card('no-excerpt'), excerpt: null }, { title: 'no slug' }],
      outputPath,
    });

    expect(result).toEqual({ status: 'written', count: 1 });
    expect(JSON.parse(readFileSync(outputPath, 'utf-8')).map((p) => p.slug.current)).toEqual(['good']);
  });

  it('leaves an identical file untouched', async () => {
    seedCommitted();
    const before = statSync(outputPath).mtimeMs;

    const result = await generateBlogPreviews({ fetchPosts: async () => COMMITTED, outputPath });

    expect(result).toEqual({ status: 'unchanged', count: 2 });
    expect(statSync(outputPath).mtimeMs).toBe(before);
  });

  it('keeps the committed listing when the Sanity fetch fails', async () => {
    seedCommitted();
    const fetchPosts = async () => {
      throw new Error('ETIMEDOUT');
    };

    const result = await generateBlogPreviews({ fetchPosts, outputPath });

    expect(result.status).toBe('kept');
    expect(JSON.parse(readFileSync(outputPath, 'utf-8'))).toEqual(COMMITTED);
  });

  it('keeps the committed listing when the fetch returns no rows, or no usable ones', async () => {
    seedCommitted();

    expect((await generateBlogPreviews({ fetchPosts: async () => [], outputPath })).status).toBe('kept');
    expect((await generateBlogPreviews({ fetchPosts: async () => undefined, outputPath })).status).toBe('kept');
    expect((await generateBlogPreviews({ fetchPosts: async () => [{ title: 'x' }], outputPath })).status).toBe('kept');
    expect(JSON.parse(readFileSync(outputPath, 'utf-8'))).toEqual(COMMITTED);
  });

  it('bootstraps an empty array only when no listing file exists yet', async () => {
    expect(existsSync(outputPath)).toBe(false);

    const result = await generateBlogPreviews({
      fetchPosts: async () => {
        throw new Error('ETIMEDOUT');
      },
      outputPath,
    });

    expect(result.status).toBe('bootstrapped');
    expect(JSON.parse(readFileSync(outputPath, 'utf-8'))).toEqual([]);
  });
});

describe('QUERY', () => {
  const normalize = (query) => query.replace(/\s+/g, ' ').trim();

  it('is the listing page query, so seeded and revalidated cards carry the same fields', () => {
    expect(normalize(QUERY)).toBe(normalize(BLOG_LISTING_QUERY));
  });

  it('orders newest first: the page lifts the featured post itself', () => {
    expect(QUERY).toContain('order(publishedAt desc)');
    expect(QUERY).not.toContain('isFeatured desc');
  });
});

describe('isListingCard', () => {
  const card = {
    _id: 'p',
    title: 'T',
    slug: { current: 't' },
    excerpt: 'E',
    category: 'C',
    publishedAt: '2026-01-01',
  };
  const tag = { _id: 'tag', title: 'AI', slug: { current: 'ai' } };

  // The page filters this file with isSanityPostPreview; the generator must keep
  // exactly the cards the page keeps, or the prerendered /blog misses one the
  // SEO gate expects.
  it.each([
    ['a complete card', card],
    ['a card with tags and a series', { ...card, tags: [tag], series: { ...tag, _id: 's' } }],
    ['null optional references', { ...card, tags: null, series: null }],
    ['a missing excerpt', { ...card, excerpt: undefined }],
    ['a slug without current', { ...card, slug: {} }],
    ['a broken tag reference', { ...card, tags: [null] }],
    ['a tag without a slug', { ...card, tags: [{ _id: 'x', title: 'X' }] }],
    ['tags that are not a list', { ...card, tags: 'ai' }],
    ['a series without a title', { ...card, series: { _id: 's', slug: { current: 's' } } }],
    ['null', null],
    ['a string', 'post'],
  ])('agrees with the runtime guard on %s', (_label, value) => {
    expect(isListingCard(value)).toBe(isSanityPostPreview(value));
  });
});
