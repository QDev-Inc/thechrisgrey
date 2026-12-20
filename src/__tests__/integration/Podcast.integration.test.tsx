import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Podcast from '../../pages/Podcast';
import { PODCAST_EPISODES, PODCAST_PLATFORMS } from '../../data/podcastEpisodes';
import { IMAGERY } from '../../data/imagery';
import type { PodcastGuest } from '../../sanity';

const { mockFetch, seed, mockIsPrerender } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  seed: { guests: [] as unknown[] },
  mockIsPrerender: vi.fn(() => false),
}));

// Guests come from Sanity; the page must render fully without them.
vi.mock('../../sanity', () => {
  const builder = { width: () => builder, height: () => builder, url: () => 'https://cdn.sanity.io/guest.jpg' };
  return {
    podcastClient: { fetch: mockFetch },
    podcastUrlFor: () => builder,
    PODCAST_GUESTS_QUERY: 'guests',
    classifySanityError: vi.fn(() => ({ kind: 'network', message: 'x' })),
    isPodcastGuestArray: (value: unknown) => Array.isArray(value),
  };
});

// The guests as of the last build. Empty by default; the "Build-time guests"
// suite seeds it.
vi.mock('../../data/podcastGuests', () => ({
  get PODCAST_GUESTS_SEED() {
    return seed.guests;
  },
}));
vi.mock('../../utils/prerender', () => ({ isPrerender: mockIsPrerender }));
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

const guest = (id: string, name: string, order: number): PodcastGuest =>
  ({
    _id: id,
    name,
    role: 'Former U.S. Army officer',
    order,
    image: { asset: { _id: `image-${id}-1080x1080-jpg`, url: 'https://cdn.sanity.io/x.jpg' } },
  }) as unknown as PodcastGuest;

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
  beforeEach(() => {
    vi.clearAllMocks();
    seed.guests = [];
    mockIsPrerender.mockReturnValue(false);
    mockFetch.mockResolvedValue([]);
  });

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

  it('opens on the cover art, loaded first and drawn no wider than its 500px master holds', () => {
    const { container } = renderPodcast();
    const hero = container.querySelector('[data-hero-intro]')!;
    expect(hero).toHaveAttribute('data-hero-variant', 'poster');
    const cover = within(hero as HTMLElement).getByAltText(IMAGERY.podcast.alt);
    expect(cover).toHaveAttribute('loading', 'eager');
    expect(cover).toHaveAttribute('fetchpriority', 'high');
    expect(cover).toHaveClass('grayscale');
    expect(cover).toHaveAttribute('sizes', '(min-width: 64rem) 240px, (min-width: 48rem) 192px, 144px');
  });

  it('shows the latest episode under the poster, its thumbnail loaded lazily in black and white', () => {
    const { container } = renderPodcast();
    const thumbnail = container.querySelector('section')!.querySelector('img[src*="i.ytimg.com"]');
    // Below the first screen: it must not compete with the cover for bandwidth.
    expect(thumbnail).toHaveAttribute('loading', 'lazy');
    expect(thumbnail).not.toHaveAttribute('fetchpriority');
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
  describe('Build-time guests', () => {
    const builtGuests = [guest('a', 'Riley Gruppo', 1), guest('b', 'Brittinie Wick', 2)];

    beforeEach(() => {
      seed.guests = builtGuests;
    });

    it('shows the guests in the first render, before Sanity answers', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderPodcast();
      expect(screen.getByRole('heading', { level: 2, name: 'Featured veterans' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 3, name: 'Riley Gruppo' })).toHaveAttribute(
        'id',
        'guest-riley-gruppo',
      );
      expect(screen.getByText('Brittinie Wick')).toBeInTheDocument();
    });

    it('keeps the cards untouched when the revalidation returns the same guests', async () => {
      mockFetch.mockResolvedValue(builtGuests.map((g) => ({ ...g })));
      renderPodcast();
      const name = screen.getByText('Riley Gruppo');

      await waitFor(() => expect(mockFetch).toHaveBeenCalled());
      await Promise.resolve();
      expect(screen.getByText('Riley Gruppo')).toBe(name);
      expect(ScrollTrigger.refresh).not.toHaveBeenCalled();
    });

    it('shows a guest added since the build and re-measures the scroll triggers', async () => {
      mockFetch.mockResolvedValue([...builtGuests, guest('c', 'A Newer Guest', 3)]);
      renderPodcast();

      expect(await screen.findByText('A Newer Guest')).toBeInTheDocument();
      // The refresh is a passive effect of the commit that shows the guest, so
      // under a loaded run it can land a tick after the text does.
      await waitFor(() => expect(ScrollTrigger.refresh).toHaveBeenCalledTimes(1));
    });

    it('keeps the build-time guests when the revalidation fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockRejectedValue(new Error('offline'));
      renderPodcast();

      await waitFor(() => expect(errorSpy).toHaveBeenCalled());
      expect(screen.getByText('Riley Gruppo')).toBeInTheDocument();
      errorSpy.mockRestore();
    });

    it('does not fetch during the prerender crawl', () => {
      mockIsPrerender.mockReturnValue(true);
      renderPodcast();
      expect(mockFetch).not.toHaveBeenCalled();
      expect(screen.getByText('Riley Gruppo')).toBeInTheDocument();
    });
  });
});
