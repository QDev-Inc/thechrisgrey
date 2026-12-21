import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BlogPostCard from './BlogPostCard';
import type { SanityPostPreview } from '../sanity/types';
import { axeViolations } from '../test/axe';

const post = {
  _id: 'p1',
  title: 'The Internet’s New Users Are Not Humans',
  slug: { current: 'the-internets-new-users-are-not-humans' },
  excerpt: 'An excerpt long enough to matter.',
  category: 'Artificial Intelligence',
  publishedAt: '2026-03-27T15:00:00Z',
  readingTime: 10,
  tags: [{ _id: 't1', title: 'Agents', slug: { current: 'agents' } }],
} as unknown as SanityPostPreview;

const variants = [
  ['a listing row', { variant: 'listing' }],
  ['the lead entry', { variant: 'listing', lead: true }],
  ['a read-next row', { variant: 'related' }],
] as const;

const renderCard = (props: (typeof variants)[number][1]) =>
  render(
    <MemoryRouter>
      <BlogPostCard post={post} {...props} />
    </MemoryRouter>,
  );

describe('BlogPostCard', () => {
  it.each(variants)('makes the title of %s its link, inside the heading, named by the title alone', (_name, props) => {
    const { container } = renderCard(props);

    const heading = screen.getByRole('heading', { level: 3 });
    const link = within(heading).getByRole('link');
    expect(link).toHaveAccessibleName(post.title);
    expect(link).toHaveAttribute('href', `/blog/${post.slug.current}`);
    expect(link).toHaveClass('stretched-link');
    // No heading inside any link: extraction reads "### [Title](url)".
    container.querySelectorAll('a').forEach((anchor) => {
      expect(anchor.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    });
  });

  it.each(variants.slice(0, 2))('reads the meta row of %s with spaces, and the date as a <time>', (_name, props) => {
    renderCard(props);

    const date = screen.getByText('March 27, 2026');
    expect(date.tagName).toBe('TIME');
    expect(date).toHaveAttribute('datetime', post.publishedAt);
    expect(date.parentElement?.textContent).toMatch(/Artificial Intelligence March 27, 2026 10 min read$/);
  });

  it('keeps each tag its own link, outside the box the title link covers', () => {
    renderCard({ variant: 'listing' });

    const tag = screen.getByRole('link', { name: 'Agents' });
    const covered = screen.getByRole('link', { name: post.title }).closest('.relative');
    expect(covered).not.toBeNull();
    expect(covered!.contains(tag)).toBe(false);
  });

  it.each(variants)('has no accessibility violations as %s', async (_name, props) => {
    const { container } = renderCard(props);
    expect(await axeViolations(container)).toEqual([]);
  });
});
