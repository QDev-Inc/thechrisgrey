import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Podcast from '../../pages/Podcast';
import { PODCAST_EPISODES, PODCAST_PLATFORMS } from '../../data/podcastEpisodes';
import { IMAGERY } from '../../data/imagery';
import type { PodcastGuest } from '../../sanity';
import { slugify } from '../../utils/slugify';

const { mockFetch, seed, mockIsPrerender } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  seed: { guests: [] as unknown[] },
  mockIsPrerender: vi.fn(() => false),
}));

// Guests come from Sanity; the page must render fully without them.
vi.mock('../../sanity', () => {
  // Records the size asked for, so the srcset can be checked.
  const podcastUrlFor = () => {
    const params: string[] = [];
    const builder = {
      width: (w: number) => (params.push(`w=${w}`), builder),
      height: (h: number) => (params.push(`h=${h}`), builder),
      auto: () => builder,
      quality: () => builder,
      url: () => `https://cdn.sanity.io/guest.jpg?${params.join('&')}`,
    };
    return builder;
  };
  return {
    podcastClient: { fetch: mockFetch },
    podcastUrlFor,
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

const renderPodcast = (url = '/podcast') =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[url]}>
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
    expect(cover).not.toHaveClass('grayscale');
    expect(cover).toHaveAttribute('sizes', '(min-width: 24.25rem) 248px, 64vw');
  });

  it('shows the latest episode under the poster, its thumbnail loaded lazily in black and white', () => {
    const { container } = renderPodcast();
    const thumbnail = container.querySelector('section')!.querySelector('img[src*="i.ytimg.com"]');
    // Below the first screen: it must not compete with the cover for bandwidth.
    expect(thumbnail).toHaveAttribute('loading', 'lazy');
    expect(thumbnail).not.toHaveAttribute('fetchpriority');
    expect(thumbnail).not.toHaveClass('grayscale');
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

  it('keeps the FAQ on the page, every answer shown', () => {
    const { container } = renderPodcast();
    const answers = container.querySelectorAll('[data-aio-faq] [data-aio-answer]');
    expect(answers.length).toBeGreaterThan(0);
    expect(container.querySelector('[data-aio-faq] details')).toBeNull();
    answers.forEach((answer) => expect(answer).toBeVisible());
  });
  describe('All episodes', () => {
    const list = () => screen.getByRole('heading', { level: 2, name: 'All episodes' }).closest('section')!;
    const rows = () => [...list().querySelectorAll('article')];

    it('lists every episode, the latest first, each row anchored by its number', () => {
      renderPodcast();
      const shown = rows();
      expect(shown).toHaveLength(PODCAST_EPISODES.length);
      expect(shown[0]).toHaveAttribute('id', `episode-${PODCAST_EPISODES[0].episodeNumber}`);
      expect(shown[0]).toHaveTextContent(PODCAST_EPISODES[0].title);
      // The hero names the latest episode by its title slug; the row never takes that id.
      expect(list().querySelector(`#${slugify(PODCAST_EPISODES[0].title)}`)).toBeNull();
      shown.forEach((row) => expect(row).toHaveAttribute('data-row-reveal'));
      expect(screen.queryByRole('button', { name: /show all/i })).not.toBeInTheDocument();
    });

    it("carries every episode's notes and listen links in the markup, with no click", () => {
      renderPodcast();
      PODCAST_EPISODES.forEach((episode, index) => {
        const row = rows()[index];
        expect(row).toHaveTextContent(episode.description);
        for (const href of Object.values(episode.links).filter(Boolean)) {
          expect(row.querySelector(`a[href="${href}"]`)).toBeInTheDocument();
        }
      });
    });

    it('points every toggle at a panel that exists', () => {
      renderPodcast();
      for (const button of list().querySelectorAll('button[aria-controls]')) {
        expect(document.getElementById(button.getAttribute('aria-controls')!)).toBeInTheDocument();
      }
    });

    it('opens the row a link to the latest episode lands on', () => {
      const latest = PODCAST_EPISODES[0];
      renderPodcast(`/podcast#episode-${latest.episodeNumber}`);
      const row = document.getElementById(`episode-${latest.episodeNumber}`)!;
      expect(within(row).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
      // The other rows stay closed.
      rows()
        .filter((r) => r !== row)
        .forEach((r) => expect(within(r).getByRole('button')).toHaveAttribute('aria-expanded', 'false'));
    });

    it('opens the row of an older episode a link lands on', () => {
      const oldest = PODCAST_EPISODES[PODCAST_EPISODES.length - 1];
      renderPodcast(`/podcast#episode-${oldest.episodeNumber}`);
      const row = document.getElementById(`episode-${oldest.episodeNumber}`)!;
      expect(within(row).getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    });

    it('ignores a fragment that names no episode', () => {
      renderPodcast('/podcast#%E0%A4%A');
      expect(rows()).toHaveLength(PODCAST_EPISODES.length);
      rows().forEach((r) => expect(within(r).getByRole('button')).toHaveAttribute('aria-expanded', 'false'));
    });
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

    it('shows each guest as a lazy black-and-white 3:4 portrait sized to its column', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderPodcast();
      const portrait = screen.getByAltText('Riley Gruppo');
      expect(portrait).toHaveAttribute('loading', 'lazy');
      expect(portrait).toHaveClass('object-cover');
      expect(portrait).not.toHaveClass('grayscale');
      expect(portrait.getAttribute('sizes')).toContain('(min-width: 64rem) calc(33.33vw - 54px)');
      // No dimensions on the fixture: the standard widths, each cut at 3:4.
      expect(portrait.getAttribute('srcset')).toBe(
        [320, 480, 640, 800]
          .map((w) => `https://cdn.sanity.io/guest.jpg?w=${w}&h=${Math.round((w * 4) / 3)} ${w}w`)
          .join(', '),
      );
      expect(portrait.closest('figure')).toHaveClass('aspect-[3/4]');
      expect(screen.getByRole('heading', { level: 3, name: 'Riley Gruppo' })).toHaveClass('type-display');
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
      // The page brings GSAP in after hydration. A guest that lands before it needs
      // no refresh (the triggers do not exist yet), so this is the other order.
      await import('../../utils/gsap');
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
