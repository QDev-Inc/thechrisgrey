import { describe, it, expect, afterEach } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LatestBand, { type HomeLatest } from './LatestBand';
import generatedHomeLatest from '../../data/generatedHomeLatest.json';

const LATEST: HomeLatest = {
  essay: {
    title: 'Control the Controllable',
    slug: 'control-the-controllable',
    excerpt: 'What selection taught me about the variables worth worrying over.',
    category: 'Leadership',
    // 01:57 UTC on 21 June is still 20 June where the author publishes.
    publishedAt: '2026-06-21T01:57:37.880Z',
    readingTime: 6,
    cover: {
      src: 'https://cdn.sanity.io/images/k5950b3w/production/abc-1600x900.jpg?w=720',
      srcSet:
        'https://cdn.sanity.io/images/k5950b3w/production/abc-1600x900.jpg?w=480 480w, https://cdn.sanity.io/images/k5950b3w/production/abc-1600x900.jpg?w=720 720w',
      width: 1280,
      height: 720,
    },
  },
  episode: {
    title: 'Service Beyond the Military',
    episodeNumber: 9,
    seasonNumber: 1,
    duration: '40:12',
    publishedAt: '2026-02-20',
  },
};

const renderBand = (latest?: HomeLatest) =>
  render(
    <MemoryRouter>
      <LatestBand latest={latest} />
    </MemoryRouter>,
  );

describe('LatestBand', () => {
  const originalTZ = process.env.TZ;
  afterEach(() => {
    process.env.TZ = originalTZ;
  });

  it('is a labelled section with the newest essay and episode, each titled by its own link', () => {
    renderBand(LATEST);
    const band = screen.getByRole('region', { name: /new writing & episodes/i });

    const essay = within(band).getByRole('link', { name: 'Control the Controllable' });
    expect(essay).toHaveAttribute('href', '/blog/control-the-controllable');
    // Every h3 on a content page carries a slug id (VAL-AEO-005), prefixed so
    // a title can never take a section heading's id.
    expect(essay.closest('h3')).toHaveAttribute('id', 'latest-control-the-controllable');

    // The episode lands on its own row in the list on /podcast.
    const episode = within(band).getByRole('link', { name: 'Service Beyond the Military' });
    expect(episode).toHaveAttribute('href', '/podcast#episode-9');
    expect(within(band).getByRole('link', { name: /all essays/i })).toHaveAttribute('href', '/blog');
  });

  it('reads each caption row with a space between its items', () => {
    renderBand(LATEST);

    // Extraction reads the row's text: never "June 20, 20266 min read".
    const essayRow = screen.getByText('6 min read').parentElement!;
    expect(essayRow.textContent).toBe('Essay Leadership June 20, 2026 6 min read');
  });

  it('captions each entry: category, date and reading time; episode number, show, date and length', () => {
    renderBand(LATEST);
    expect(screen.getByText('Essay')).toBeInTheDocument();
    expect(screen.getByText('Leadership')).toBeInTheDocument();
    expect(screen.getByText('6 min read')).toBeInTheDocument();
    expect(screen.getByText('Episode 09')).toBeInTheDocument();
    expect(screen.getByText('The Vector Podcast')).toBeInTheDocument();
    expect(screen.getByText('February 20, 2026')).toBeInTheDocument();
    expect(screen.getByText('40:12')).toBeInTheDocument();
  });

  it('prints the publishing date, not the visitor’s, so server and client agree', () => {
    for (const zone of ['UTC', 'Asia/Tokyo', 'America/Los_Angeles']) {
      process.env.TZ = zone;
      const { unmount } = renderBand(LATEST);
      expect(screen.getByText('June 20, 2026')).toBeInTheDocument();
      unmount();
    }
  });

  it('loads both pictures lazily, hidden from assistive tech, the podcast art in colour', () => {
    const { container } = renderBand(LATEST);
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(2);
    images.forEach((img) => {
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('alt', '');
      expect(img.closest('[aria-hidden="true"]')).not.toBeNull();
    });
    const cover = images[0];
    expect(cover).toHaveClass('grayscale');
    expect(images[1]).not.toHaveClass('grayscale');
    expect(cover.getAttribute('srcset')).toContain('480w');
    expect(cover).toHaveAttribute('width', '1280');
    expect(cover).toHaveAttribute('height', '720');
  });

  it('never depends on a YouTube thumbnail', () => {
    const { container } = renderBand(LATEST);
    expect(container.innerHTML).not.toMatch(/ytimg|youtube/i);
  });

  it('sets a type panel in place of a missing cover', () => {
    const { container } = renderBand({ ...LATEST, essay: { ...LATEST.essay!, cover: null } });
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Control the Controllable' })).toBeInTheDocument();
  });

  it('swaps a cover that fails to load for the type panel, never a broken image', () => {
    const { container } = renderBand(LATEST);
    const cover = container.querySelector('img[srcset]')!;
    fireEvent.error(cover);
    expect(container.querySelector('img[srcset]')).toBeNull();
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Control the Controllable' })).toBeInTheDocument();
  });

  it('shows the entry it has when the other is missing', () => {
    renderBand({ essay: null, episode: LATEST.episode });
    expect(screen.getByRole('link', { name: 'Service Beyond the Military' })).toBeInTheDocument();
    expect(screen.queryByText('Essay')).not.toBeInTheDocument();
  });

  // Print sets two entries side by side (data-latest-grid in src/print.css);
  // one entry in that grid would take half the sheet beside an empty column.
  it('asks print for two columns only when it holds two entries', () => {
    const both = renderBand(LATEST);
    expect(both.container.querySelectorAll('[data-latest-grid]')).toHaveLength(1);
    both.unmount();

    const one = renderBand({ ...LATEST, episode: null });
    expect(one.container.querySelector('[data-latest-grid]')).toBeNull();
  });

  it('renders nothing at all when there is nothing to show', () => {
    const { container } = renderBand({ essay: null, episode: null });
    expect(container).toBeEmptyDOMElement();
  });

  it('defaults to the build-time data', () => {
    renderBand();
    const data = generatedHomeLatest as HomeLatest;
    if (data.essay) {
      expect(screen.getByRole('link', { name: data.essay.title })).toHaveAttribute('href', `/blog/${data.essay.slug}`);
    }
    if (data.episode) {
      expect(screen.getByRole('link', { name: data.episode.title })).toHaveAttribute(
        'href',
        `/podcast#episode-${data.episode.episodeNumber}`,
      );
    }
  });
});
