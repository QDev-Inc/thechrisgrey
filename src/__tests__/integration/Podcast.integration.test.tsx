import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Podcast from '../../pages/Podcast';
import { PODCAST_EPISODES, PODCAST_PLATFORMS } from '../../data/podcastEpisodes';
import { IMAGERY } from '../../data/imagery';

// Guests come from Sanity; the page must render fully without them.
vi.mock('../../sanity', () => ({
  podcastClient: { fetch: vi.fn().mockResolvedValue([]) },
  PODCAST_GUESTS_QUERY: 'guests',
  classifySanityError: vi.fn(() => ({ kind: 'network', message: 'x' })),
  isPodcastGuestArray: (value: unknown) => Array.isArray(value),
}));

// The search box has its own tests and talks to the chat backend.
vi.mock('../../components/podcast/AskTheVector', () => ({ default: () => <section data-testid="ask-the-vector" /> }));

const renderPodcast = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/podcast']}>
        <Podcast />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('Podcast Page Integration', () => {
  it('opens with the show name as the h1 and the summary before any h2', async () => {
    const { container } = renderPodcast();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'The Vector Podcast - Hosted by Christian Perez',
    );
    const summary = container.querySelector('[data-aio-summary]')!;
    const firstH2 = container.querySelector('h2')!;
    expect(summary.compareDocumentPosition(firstH2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('ask-the-vector')).toBeInTheDocument());
  });

  it('puts every listening platform in the hero, with one gold button', () => {
    const { container } = renderPodcast();
    const hero = container.querySelector('section')!;
    for (const platform of PODCAST_PLATFORMS) {
      expect(hero.querySelector(`a[href="${platform.url}"]`)).not.toBeNull();
    }
    expect(hero.querySelectorAll('a.bg-accent')).toHaveLength(1);
    expect(screen.getByRole('link', { name: `Listen on ${PODCAST_PLATFORMS[0].name}` })).toBeInTheDocument();
  });

  it('shows the latest episode title and the episode count in the hero', () => {
    const { container } = renderPodcast();
    const hero = container.querySelector('section')!;
    expect(hero.textContent).toContain(PODCAST_EPISODES[0].title);
    expect(hero.textContent).toContain(`${PODCAST_EPISODES.length} episodes`);
  });

  it('loads the latest episode thumbnail first, in black and white', () => {
    const { container } = renderPodcast();
    const thumbnail = container.querySelector('section')!.querySelector('img[src*="i.ytimg.com"]');
    expect(thumbnail).toHaveAttribute('loading', 'eager');
    expect(thumbnail).toHaveAttribute('fetchpriority', 'high');
    expect(thumbnail).toHaveClass('grayscale');
  });

  it('uses short section headings and names the host', () => {
    renderPodcast();
    expect(screen.getByAltText(IMAGERY.podcastHost.alt)).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'All episodes' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Christian Perez' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /about the host/i })).toHaveAttribute('href', '/about');
  });

  it('omits the guests section when no guests load', async () => {
    renderPodcast();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Featured veterans' })).not.toBeInTheDocument());
  });

  it('keeps the FAQ on the page, folded closed', () => {
    const { container } = renderPodcast();
    const items = container.querySelectorAll('[data-aio-faq] details');
    expect(items.length).toBeGreaterThan(0);
    items.forEach((d) => expect(d).not.toHaveAttribute('open'));
  });
});
