import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import userEvent from '@testing-library/user-event';
import EpisodeCard from './EpisodeCard';
import { axeViolations } from '../test/axe';
import type { PodcastEpisode } from '../types/podcast';

// Pin a negative-offset US timezone so the date-rendering assertions below would
// catch the bare-date off-by-one bug on any machine/CI (runtime process.env.TZ
// reassignment is honored by Intl in Node). publishedAt uses the bare
// 'YYYY-MM-DD' shape the real generated episode data ships.
const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = 'America/Los_Angeles';
});
afterAll(() => {
  process.env.TZ = ORIGINAL_TZ;
});

// The build-time transcript list, pinned so the tests do not follow the real episodes.
const TRANSCRIBED_ID = 'yt-transcribed';
vi.mock('../data/podcastTranscripts', () => ({
  transcriptPathFor: ({ id }: { id: string }) =>
    id === 'yt-transcribed' ? '/podcast/transcripts/episode-1.txt' : undefined,
}));

const baseEpisode: PodcastEpisode = {
  id: 'ep-1',
  title: 'Test Episode',
  description: 'A test episode description',
  publishedAt: '2026-01-10',
  duration: '45:00',
  episodeNumber: 1,
  seasonNumber: 1,
  links: {
    spotify: 'https://spotify.com/ep1',
    apple: 'https://apple.com/ep1',
    youtube: 'https://youtube.com/ep1',
  },
};

describe('EpisodeCard', () => {
  describe('standard variant', () => {
    it('should render the episode title', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText('Test Episode')).toBeInTheDocument();
    });

    it('should render episode number and season', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText(/S1 Episode 1/i)).toBeInTheDocument();
    });

    it('should render duration', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText('45:00')).toBeInTheDocument();
    });

    it('should render description', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText('A test episode description')).toBeInTheDocument();
    });

    it('should render platform links', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText('Spotify')).toBeInTheDocument();
      expect(screen.getByText('Apple')).toBeInTheDocument();
      expect(screen.getByText('YouTube')).toBeInTheDocument();
    });

    it('should not render links for missing platforms', () => {
      const episode = { ...baseEpisode, links: { spotify: 'https://spotify.com/ep1' } };
      render(<EpisodeCard episode={episode} />);
      expect(screen.getByText('Spotify')).toBeInTheDocument();
      expect(screen.queryByText('Apple')).not.toBeInTheDocument();
      expect(screen.queryByText('YouTube')).not.toBeInTheDocument();
    });

    // NOTE: `guests` and `topics` rendering branches were removed from
    // EpisodeCard — the generator emits topics:[] and never emits guests
    // (podcast guests come from a separate Sanity model rendered elsewhere).
    // The previously-dead "Featuring:" and topic-chip branches are unreachable
    // for production data, so they no longer render even when those fields are
    // present on the episode object.
    it('should not render a guests/topics section even when those fields are present', () => {
      const episode = {
        ...baseEpisode,
        guests: [{ name: 'John Doe', title: 'CEO' }],
        topics: ['AI', 'Leadership'],
      };
      render(<EpisodeCard episode={episode} />);
      expect(screen.queryByText('Featuring:')).not.toBeInTheDocument();
      expect(screen.queryByText(/John Doe/)).not.toBeInTheDocument();
      expect(screen.queryByText('AI')).not.toBeInTheDocument();
      expect(screen.queryByText('Leadership')).not.toBeInTheDocument();
    });
  });

  describe('featured variant', () => {
    it('should render thumbnail when provided', () => {
      const episode = { ...baseEpisode, thumbnail: 'https://example.com/thumb.jpg' };
      render(<EpisodeCard episode={episode} variant="featured" />);
      const img = screen.getByAltText('Test Episode');
      expect(img).toHaveAttribute('src', 'https://example.com/thumb.jpg');
    });

    it('should render fallback when no thumbnail', () => {
      const episode = { ...baseEpisode, thumbnail: undefined };
      render(<EpisodeCard episode={episode} variant="featured" />);
      expect(screen.getByText(/S1 E1/)).toBeInTheDocument();
    });
  });

  describe('compact variant', () => {
    it('should render as a collapsible button', () => {
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const button = screen.getByRole('button');
      expect(button).toHaveAttribute('aria-expanded', 'false');
    });

    it('should show episode number in compact view', () => {
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      expect(screen.getByText('Ep 1')).toBeInTheDocument();
    });

    describe('row layout', () => {
      const LONG_TITLE =
        'Service Beyond the Military: Brittinie Wick on Women Veterans, AI in Defense & the Power of Purpose, with a Second Guest Named at the End';
      const row = (container: HTMLElement) => container.querySelector('article > .group > div')!;

      it('never cuts the title: no clamp or truncation, and a long word can break', () => {
        const episode = { ...baseEpisode, title: `${LONG_TITLE} Pneumonoultramicroscopicsilicovolcanoconiosis` };
        render(<EpisodeCard episode={episode} variant="compact" />);
        const heading = screen.getByRole('heading', { level: 3 });
        expect(heading).toHaveTextContent(episode.title);
        expect(heading.className).not.toMatch(/line-clamp|truncate|text-ellipsis|overflow-hidden|whitespace-nowrap/);
        // A flex or grid item only wraps a long word if it may shrink below it.
        expect(heading).toHaveClass('min-w-0', 'wrap-anywhere');
      });

      // Where each piece is drawn is the browser check's to hold (verify:rendering).
      it('holds number, title, date and duration, then the actions, in reading order at every width', () => {
        const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        const [number, heading, meta, actions] = [...row(container).children];

        expect(number).toHaveTextContent('Ep 1');
        expect(heading).toBe(screen.getByRole('heading', { level: 3 }));
        expect([...meta.children].map((piece) => piece.textContent)).toEqual(['January 10, 2026', '45:00']);
        // Shown at every width: nothing in the caption waits for a breakpoint.
        for (const piece of [number, meta, ...meta.children]) {
          expect(piece.className).not.toMatch(/(^|\s)hidden(\s|$)/);
        }
        // The plus closes the row.
        expect(actions.lastElementChild!.tagName.toLowerCase()).toBe('svg');
      });

      it('prints the date once per row, as a time element, and the duration once', () => {
        const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        const dates = screen.getAllByText('January 10, 2026');
        expect(dates).toHaveLength(1);
        expect(dates[0].tagName).toBe('TIME');
        expect(dates[0]).toHaveAttribute('datetime', '2026-01-10');
        // In the row, not the closed panel.
        expect(dates[0].closest('[hidden]')).toBeNull();
        expect(row(container)).toContainElement(dates[0]);
        expect(screen.getAllByText('45:00')).toHaveLength(1);
        expect(row(container)).toContainElement(screen.getByText('45:00'));
      });

      it('keeps a space between every piece in the extracted text', () => {
        const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        expect(row(container).textContent).toBe('Ep 1 Test Episode January 10, 2026 45:00 ');
        // The row, its notes and each listen link stay apart too.
        const transcribed: PodcastEpisode = { ...baseEpisode, id: TRANSCRIBED_ID };
        const whole = renderToString(<EpisodeCard episode={transcribed} variant="compact" />)
          .replace(/<[^>]+>/g, '')
          .replace(/\s+/g, ' ');
        expect(whole).toContain('Transcript A test episode description YouTube Spotify');
        const html = renderToString(<EpisodeCard episode={baseEpisode} variant="compact" />);
        expect(html.replace(/<!-- -->/g, '')).toMatch(/January 10, 2026<\/time> <span[^>]*>45:00</);
      });

      it('turns every piece of the row to the on-accent colour on the flood', () => {
        const transcribed: PodcastEpisode = { ...baseEpisode, id: TRANSCRIBED_ID };
        const { container } = render(<EpisodeCard episode={transcribed} variant="compact" />);
        const [number, heading, meta, actions] = [...row(container).children];
        for (const piece of [
          number,
          heading,
          meta,
          actions.querySelector('a')!,
          actions.querySelector(':scope > svg')!,
        ]) {
          expect(piece).toHaveClass('group-hover:text-on-accent', 'group-has-focus-visible:text-on-accent');
        }
        // The date and the duration take the caption's colour.
        for (const piece of meta.children) expect(piece.className).not.toMatch(/text-(muted|ink|accent)/);
      });

      it('lays out an episode without a number, a duration or a transcript', async () => {
        const episode: PodcastEpisode = { ...baseEpisode, episodeNumber: undefined, duration: '' };
        const { container } = render(<EpisodeCard episode={episode} variant="compact" />);
        const [number, heading, meta, actions] = [...row(container).children];

        // The number and duration columns stay from lg, so the titles and dates
        // keep their lines; below lg the caption starts at the date.
        expect(number).toBeEmptyDOMElement();
        expect(meta).toHaveTextContent(/^January 10, 2026$/);
        const duration = meta.querySelector('span')!;
        expect(duration).toBeEmptyDOMElement();
        // So does the transcript's, empty and out of the accessibility tree.
        const placeholder = actions.firstElementChild!;
        expect(placeholder).toBeEmptyDOMElement();
        expect(placeholder).toHaveAttribute('aria-hidden', 'true');
        expect(screen.queryByRole('link', { name: /^Transcript/ })).not.toBeInTheDocument();

        expect(container.querySelector('article')).toHaveAttribute('id', 'episode-test-episode');
        const button = screen.getByRole('button', { name: 'Test Episode' });
        expect(button).toHaveAttribute('aria-labelledby', heading.id);
        expect(button.parentElement!.lastElementChild).toBe(button);
        expect(await axeViolations(container)).toEqual([]);
      });

      it('prints the date and the duration in the row only, not again in the notes', () => {
        render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        const notes = screen.getByText('A test episode description').parentElement!;
        expect(notes).not.toHaveTextContent('45:00');
        expect(notes).not.toHaveTextContent('January 10, 2026');
      });
    });

    it('keeps the closed panel in the markup, hidden, and shows it on click', async () => {
      const user = userEvent.setup();
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);

      const description = screen.getByText('A test episode description');
      expect(description).toBeInTheDocument();
      expect(description).not.toBeVisible();

      await user.click(screen.getByRole('button'));

      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
      expect(description).toBeVisible();
    });

    it('should collapse on second click', async () => {
      const user = userEvent.setup();
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);

      await user.click(screen.getByRole('button'));
      expect(screen.getByText('A test episode description')).toBeVisible();

      await user.click(screen.getByRole('button'));
      expect(screen.getByText('A test episode description')).not.toBeVisible();
    });

    it('carries every listen link in the markup, closed or open', async () => {
      const user = userEvent.setup();
      const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const hrefs = () => [...container.querySelectorAll('a')].map((a) => a.getAttribute('href'));

      expect(hrefs()).toEqual(['https://youtube.com/ep1', 'https://spotify.com/ep1', 'https://apple.com/ep1']);
      await user.click(screen.getByRole('button'));
      expect(screen.getByRole('link', { name: 'YouTube' })).toBeVisible();
      expect(screen.getByRole('link', { name: 'Spotify' })).toBeVisible();
    });

    it('server-renders the closed panel with its notes and links', () => {
      const html = renderToString(<EpisodeCard episode={baseEpisode} variant="compact" />);
      expect(html).toContain('id="episode-1-panel" hidden=""');
      expect(html).toContain('A test episode description');
      expect(html).toContain('href="https://youtube.com/ep1"');
    });

    it('lets find-in-page reach a closed panel and open the row', () => {
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const panel = document.getElementById('episode-1-panel')!;
      expect(panel).toHaveAttribute('hidden', 'until-found');

      act(() => {
        panel.dispatchEvent(new Event('beforematch'));
      });

      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
      expect(panel).not.toHaveAttribute('hidden');
    });

    it('associates the toggle button with its panel via aria-controls, closed or open', async () => {
      const user = userEvent.setup();
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);

      const button = screen.getByRole('button');
      const panelId = button.getAttribute('aria-controls');
      expect(panelId).toBeTruthy();
      expect(document.getElementById(panelId as string)).toContainElement(
        screen.getByText('A test episode description'),
      );

      await user.click(button);

      const panel = document.getElementById(panelId as string);
      expect(panel).toBeInTheDocument();
      expect(panel).toContainElement(screen.getByText('A test episode description'));
    });

    it('is the fragment target of links to the episode, with a slug-form title id', () => {
      const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const row = container.querySelector('article')!;
      expect(row).toHaveAttribute('id', 'episode-1');
      expect(screen.getByRole('heading', { level: 3, name: 'Test Episode' })).toHaveAttribute('id', 'episode-1-title');
    });

    it('floods with the accent on hover and on keyboard focus, instantly under reduced motion', () => {
      const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const row = container.querySelector('article > .group')!;
      const flood = row.querySelector(':scope > span[aria-hidden="true"]')!;
      expect(flood).toHaveClass(
        'bg-accent',
        'scale-y-0',
        'origin-bottom',
        'group-hover:scale-y-100',
        // The button is a child of the row, so the row reacts to its focus.
        'group-has-focus-visible:scale-y-100',
        'ease-[cubic-bezier(0.19,1,0.22,1)]',
        'motion-reduce:transition-none',
      );
      expect(screen.getByRole('heading', { level: 3 })).toHaveClass(
        'group-hover:text-on-accent',
        'group-has-focus-visible:text-on-accent',
      );
      expect(row).toContainElement(screen.getByRole('button'));
    });

    it('keeps the heading out of the button: the button covers the row and is named by the title', async () => {
      const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      const heading = screen.getByRole('heading', { level: 3, name: 'Test Episode' });
      const button = screen.getByRole('button', { name: 'Test Episode' });

      expect(button).toHaveAttribute('aria-labelledby', heading.id);
      expect(button).toBeEmptyDOMElement();
      expect(button.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
      expect(heading.closest('button')).toBeNull();
      // A transparent layer over the whole row, after the row's content so it is on top.
      expect(button).toHaveClass('absolute', 'inset-0');
      expect(button.parentElement!.lastElementChild).toBe(button);
      expect(await axeViolations(container)).toEqual([]);

      await userEvent.setup().click(button);
      expect(button).toHaveAttribute('aria-expanded', 'true');
      expect(await axeViolations(container)).toEqual([]);
    });

    it('opens when a link lands on it, and can still be closed', async () => {
      const user = userEvent.setup();
      const { rerender } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false');

      // The page learns the fragment after hydration, so the prop turns true after mount.
      rerender(<EpisodeCard episode={baseEpisode} variant="compact" landed />);
      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Spotify')).toBeVisible();

      await user.click(screen.getByRole('button'));
      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
    });

    it('starts open when it is landed on from the first render', () => {
      render(<EpisodeCard episode={baseEpisode} variant="compact" landed />);
      expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'true');
    });

    describe('transcript link', () => {
      const transcribed: PodcastEpisode = { ...baseEpisode, id: TRANSCRIBED_ID };

      it('links the transcript from the closed row, named by the episode, above the row button', async () => {
        const { container } = render(<EpisodeCard episode={transcribed} variant="compact" />);
        expect(screen.getByRole('button')).toHaveAttribute('aria-expanded', 'false');

        const link = screen.getByRole('link', { name: 'Transcript of Test Episode' });
        expect(link).toHaveAttribute('href', '/podcast/transcripts/episode-1.txt');
        // Its visible word (from sm) starts its name (WCAG 2.5.3); a phone shows the icon alone.
        expect(link).toHaveTextContent(/^Transcript$/);
        // A text file, not a route: no new tab, no router.
        expect(link).not.toHaveAttribute('target');
        expect(link).toHaveClass('relative', 'z-10', 'min-h-11', 'min-w-11');
        // No ancestor inside the row may make a stacking context (a transform,
        // a z-index), or the link's z-10 would sit under the row's button.
        for (let box = link.parentElement!; !box.classList.contains('group'); box = box.parentElement!) {
          expect(box.className).not.toMatch(/(^|[\s:])(-?translate-|scale-|rotate-|z-\d|isolate|opacity-)/);
        }
        // Its ring stays visible on the accent flood its own focus raises.
        expect(link).toHaveStyle({ outlineColor: 'var(--color-on-accent)' });
        // The button stays last, the layer over the row, and the heading stays out of the link.
        const button = screen.getByRole('button', { name: 'Test Episode' });
        expect(button.parentElement!.lastElementChild).toBe(button);
        expect(link.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
        expect(await axeViolations(container)).toEqual([]);
      });

      it('shows no transcript link for an episode without one', () => {
        render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        expect(screen.queryByRole('link', { name: /^Transcript/ })).not.toBeInTheDocument();
      });
    });

    describe('scroll reveal', () => {
      let callback: IntersectionObserverCallback | undefined;
      class FakeIntersectionObserver {
        constructor(cb: IntersectionObserverCallback) {
          callback = cb;
        }
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      }
      const report = (target: Element, top: number, isIntersecting = false) =>
        act(() =>
          callback!(
            [{ target, isIntersecting, boundingClientRect: { top } as DOMRectReadOnly } as IntersectionObserverEntry],
            {} as IntersectionObserver,
          ),
        );

      beforeAll(() => vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver));
      afterAll(() => vi.unstubAllGlobals());
      beforeEach(() => document.documentElement.classList.add('motion-ok'));
      afterEach(() => document.documentElement.classList.remove('motion-ok'));

      it('renders the finished row, then hides and plays in only a row that starts below the viewport', () => {
        const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        const row = container.querySelector('article')!;
        expect(row).not.toHaveAttribute('data-enter');

        report(row, window.innerHeight + 200);
        expect(row).toHaveAttribute('data-enter', 'armed');

        report(row, window.innerHeight * 0.8, true);
        expect(row).toHaveAttribute('data-enter', 'shown');
      });

      it('never hides a row that is on screen when it is measured', () => {
        const { container } = render(<EpisodeCard episode={baseEpisode} variant="compact" />);
        const row = container.querySelector('article')!;
        report(row, 100);
        expect(row).not.toHaveAttribute('data-enter');
      });
    });
  });

  describe('date rendering (timezone-safe)', () => {
    it('shows the intended calendar date in the standard variant', () => {
      render(<EpisodeCard episode={baseEpisode} />);
      expect(screen.getByText('January 10, 2026')).toBeInTheDocument();
    });

    it('shows the intended calendar date in the featured variant', () => {
      render(<EpisodeCard episode={baseEpisode} variant="featured" />);
      expect(screen.getByText('January 10, 2026')).toBeInTheDocument();
    });

    it('shows the intended calendar date in the compact variant (collapsed + expanded)', async () => {
      const user = userEvent.setup();
      render(<EpisodeCard episode={baseEpisode} variant="compact" />);
      // One copy, in the row, so it shows whether the row is closed or open.
      expect(screen.getByText('January 10, 2026')).toBeVisible();
      await user.click(screen.getByRole('button'));
      expect(screen.getByText('January 10, 2026')).toBeVisible();
    });
  });
});
