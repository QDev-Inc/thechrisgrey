import { describe, it, expect } from 'vitest';
import { episodeLink, essayLink, LATEST_EPISODE, LATEST_ESSAY } from './latestContent';
import generatedBlogPreviews from './generatedBlogPreviews.json';
import generatedHomeLatest from './generatedHomeLatest.json';

describe('episodeLink', () => {
  it('keeps the link fields of a dated episode and links to its row on /podcast', () => {
    expect(
      episodeLink({ title: 'Service Beyond', publishedAt: '2026-02-20', episodeNumber: 9, seasonNumber: 1 }),
    ).toEqual({
      title: 'Service Beyond',
      publishedAt: '2026-02-20',
      href: '/podcast#episode-9',
    });
  });

  it('links an unnumbered episode by its title', () => {
    expect(episodeLink({ title: 'Special Edition', publishedAt: '2026-02-20', episodeNumber: null })?.href).toBe(
      '/podcast#episode-special-edition',
    );
  });

  it('returns null for no episode or one missing a field', () => {
    expect(episodeLink(null)).toBeNull();
    expect(episodeLink({ title: 'Undated' })).toBeNull();
  });
});

describe('essayLink', () => {
  it('keeps the link fields of a dated essay', () => {
    expect(essayLink({ title: 'Newest', slug: 'newest', publishedAt: '2026-07-13T20:41:36.424Z' })).toEqual({
      title: 'Newest',
      slug: 'newest',
      publishedAt: '2026-07-13T20:41:36.424Z',
    });
  });

  it('returns null for no essay or one missing a field', () => {
    expect(essayLink(null)).toBeNull();
    expect(essayLink({ title: 'Undated', slug: 'undated' })).toBeNull();
  });
});

describe('bundled data', () => {
  it('names the same episode as the homepage Latest band', () => {
    expect(LATEST_EPISODE).not.toBeNull();
    expect(LATEST_EPISODE).toEqual({
      title: generatedHomeLatest.episode.title,
      publishedAt: generatedHomeLatest.episode.publishedAt,
      href: `/podcast#episode-${generatedHomeLatest.episode.episodeNumber}`,
    });
  });

  it('names the newest dated post in the blog listing as the essay', () => {
    const newest = [...generatedBlogPreviews].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
    expect(LATEST_ESSAY).toEqual({ title: newest.title, slug: newest.slug.current, publishedAt: newest.publishedAt });
  });
});
