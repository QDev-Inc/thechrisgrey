import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BlogPostCard from './BlogPostCard';
import type { SanityPostPreview } from '../sanity/types';

const post = {
  _id: 'p1',
  title: 'The Imperative',
  slug: { current: 'the-imperative' },
  excerpt: 'An excerpt long enough to matter.',
  category: 'Veterans in Tech',
  publishedAt: '2026-01-14T00:00:00Z',
  readingTime: 5,
  tags: [{ _id: 't1', title: 'Business', slug: { current: 'business' } }],
} as unknown as SanityPostPreview;

const renderCard = (compactOnMobile: boolean) =>
  render(
    <MemoryRouter>
      <BlogPostCard post={post} variant="listing" compactOnMobile={compactOnMobile} />
    </MemoryRouter>,
  );

describe('BlogPostCard compactOnMobile', () => {
  it('hides the excerpt, tags and read-article link below md only', () => {
    renderCard(true);
    expect(screen.getByText(post.excerpt).className).toContain('max-md:hidden');
    expect(screen.getByRole('link', { name: 'Business' }).parentElement?.className).toContain('max-md:hidden');
    expect(screen.getByText(/read article/i).className).toContain('max-md:hidden');
    // The row is marked with a data attribute, not the old `blog-card-compact`
    // class: that class shrank the title to 17px through index.css, which the
    // display-type rows no longer want.
    expect(screen.getByRole('article')).toHaveAttribute('data-compact');
  });

  it('keeps the reading time on phones, beside the category and date', () => {
    renderCard(true);
    const readingTime = screen.getByText('5 min read');
    expect(readingTime.className).not.toContain('max-md:hidden');
    expect(readingTime.parentElement?.className ?? '').not.toContain('max-md:hidden');
  });

  it('renders exactly one heading and one title link, so ids are not duplicated', () => {
    renderCard(true);
    expect(screen.getAllByRole('heading', { name: post.title })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: post.title })).toHaveLength(1);
  });

  it('leaves the default listing card untouched', () => {
    renderCard(false);
    expect(screen.getByText(post.excerpt).className).not.toContain('max-md:hidden');
    expect(screen.getByRole('article')).not.toHaveAttribute('data-compact');
  });
});
