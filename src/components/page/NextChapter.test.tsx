import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NextChapter, { type RelatedPage } from './NextChapter';
import { IMAGERY } from '../../data/imagery';
import { backdropSizes } from './nextChapterTarget';

// ViewTransitionLink prefetches on hover/focus; keep the real route manifest out.
vi.mock('../../utils/routeManifest', () => ({ prefetchRoute: vi.fn() }));

const NEWSLETTER = {
  source: 'about',
  heading: "Want to follow Christian's work?",
  blurb: 'New pieces in your inbox.',
};

const renderBand = (from: string, related?: readonly RelatedPage[]) =>
  render(
    <MemoryRouter initialEntries={[from]}>
      <NextChapter from={from} newsletter={NEWSLETTER} related={related} />
    </MemoryRouter>,
  );

const forwardLink = () =>
  within(screen.getByRole('navigation', { name: 'Keep reading' })).getByRole('link', { name: /^next chapter/i });

describe('NextChapter', () => {
  it('keeps the newsletter signup, under a heading with the slug id of its copy', () => {
    renderBand('/about');

    expect(screen.getByRole('heading', { level: 2, name: NEWSLETTER.heading })).toHaveAttribute(
      'id',
      'want-to-follow-christians-work',
    );
    expect(screen.getByText(NEWSLETTER.blurb)).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Subscribe' })).toBeInTheDocument();
  });

  it('links forward to the next page in the reading order, named by its title', () => {
    renderBand('/about');

    const link = forwardLink();
    expect(link).toHaveAttribute('href', '/altivum');
    expect(link).toHaveAccessibleName('Next chapter Altivum Inc');
    // The place in the order is shown, but not read out as part of the link.
    expect(within(link).getByText('02 / 07')).toHaveAttribute('aria-hidden', 'true');
  });

  it('wraps from the last chapter back to the first', () => {
    renderBand('/podcast');

    expect(forwardLink()).toHaveAttribute('href', '/about');
    expect(within(forwardLink()).getByText('01 / 07')).toBeInTheDocument();
  });

  it("sets the next page's black-and-white photograph behind its title, lazily and as decoration", () => {
    renderBand('/about');

    const picture = forwardLink().querySelector('img');
    expect(picture).not.toBeNull();
    expect(picture).toHaveAttribute('src', IMAGERY.altivum.src.fallback.src);
    expect(picture).toHaveAttribute('alt', '');
    expect(picture).toHaveAttribute('aria-hidden', 'true');
    expect(picture).toHaveAttribute('loading', 'lazy');
    // The width object-cover draws the picture at in its square frame (nextChapterTarget.test.ts).
    expect(picture).toHaveAttribute('sizes', backdropSizes(IMAGERY.altivum));
    expect(picture).toHaveClass('grayscale');
  });

  it('sets no picture when the next page leads with issuer art in its own colours', () => {
    // /beyond-the-assessment leads to /aws, whose primary is the AWS badge art.
    renderBand('/beyond-the-assessment');

    expect(forwardLink()).toHaveAttribute('href', '/aws');
    expect(forwardLink().querySelector('img')).toBeNull();
  });

  it('sets no picture when the next page leads with cover art or has none yet', () => {
    renderBand('/claude');
    expect(forwardLink()).toHaveAttribute('href', '/podcast');
    expect(forwardLink().querySelector('img')).toBeNull();
  });

  it('lists the related pages, without the next chapter or the page itself', () => {
    renderBand('/altivum', [
      { to: '/foundation', label: 'Altivum Foundation' },
      { to: '/aws', label: 'AWS Work' },
      { to: '/altivum', label: 'Altivum Inc.' },
      { to: '/about', label: 'About Christian' },
    ]);

    const nav = screen.getByRole('navigation', { name: 'Keep reading' });
    const related = within(within(nav).getByRole('list'))
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('href')]);
    expect(related).toEqual([
      ['AWS Work', '/aws'],
      ['About Christian', '/about'],
    ]);
  });

  it('adds no heading besides the newsletter heading, so the page outline is unchanged', () => {
    renderBand('/altivum', [{ to: '/about', label: 'About Christian' }]);

    expect(screen.getAllByRole('heading').map((heading) => heading.textContent)).toEqual([NEWSLETTER.heading]);
  });

  it('keeps the newsletter row and drops the forward link for a page outside the reading order', () => {
    renderBand('/contact', [{ to: '/about', label: 'About Christian' }]);

    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
  });
});
