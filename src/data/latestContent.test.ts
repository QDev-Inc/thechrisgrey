import { describe, it, expect } from 'vitest';
import type { PodcastEpisode } from '../types/podcast';
import { essayLink, latestEpisode, LATEST_EPISODE, LATEST_ESSAY } from './latestContent';
import generatedBlogPreviews from './generatedBlogPreviews.json';

const episode = (id: string, publishedAt: string): PodcastEpisode => ({
  id,
  title: id,
  description: '',
  publishedAt,
  duration: '',
  links: {},
});

describe('latestEpisode', () => {
  it('picks the newest publish date whatever the array order', () => {
    const episodes = [episode('older', '2025-11-08'), episode('newest', '2026-02-20'), episode('mid', '2026-01-16')];
    expect(latestEpisode(episodes)?.id).toBe('newest');
  });

  it('returns null for no episodes', () => {
    expect(latestEpisode([])).toBeNull();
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
  it('names an episode, and the newest dated post in the blog listing as the essay', () => {
    expect(LATEST_EPISODE).not.toBeNull();
    const newest = [...generatedBlogPreviews].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
    expect(LATEST_ESSAY).toEqual({ title: newest.title, slug: newest.slug.current, publishedAt: newest.publishedAt });
  });
});
