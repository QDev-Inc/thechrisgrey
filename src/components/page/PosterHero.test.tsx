import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import gsap from 'gsap';
import { PageHero } from './PagePrimitives';
import { POSTER_FRAMES, POSTER_SUMMARY_MAX_CHARS, posterLines } from './posterLayout';
import { AEO_SUMMARIES } from '../../data/aeoSummaries';
import { IMAGERY } from '../../data/imagery';
import { REDUCED_MOTION_QUERY } from '../../utils/motion';
import { peekScrollKit } from '../../utils/scrollKit';
import { launcherClearanceRegions } from '../chat/launcherClearance';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());
// No page has brought GSAP in, unless a test says so.
vi.mock('../../utils/scrollKit', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../utils/scrollKit')>()),
  peekScrollKit: vi.fn(() => null),
}));

const SUMMARY = 'Christian Perez is a former Green Beret and the founder of QDEV INC.';

const poster = (props: { frame?: 'photo' | 'artwork'; breakAfter?: number } = {}) => (
  <MemoryRouter>
    <PageHero
      variant="poster"
      breadcrumbs={[
        { name: 'Home', url: '/' },
        { name: 'About', url: '/about' },
      ]}
      eyebrow="Founder"
      titlePrefix="About"
      title="Christian Perez"
      summary={SUMMARY}
      poster={{ image: props.frame === 'artwork' ? IMAGERY.podcast : IMAGERY.about, ...props }}
      actions={<a href="#boston">Read the story</a>}
      footnote={<p>Footnote</p>}
      below={<h2>Facts</h2>}
    />
  </MemoryRouter>
);

describe('posterLines', () => {
  it('splits the title after the given number of words', () => {
    expect(posterLines('Christian Perez')).toEqual(['Christian', 'Perez']);
    expect(posterLines('The Vector Podcast', 2)).toEqual(['The Vector', 'Podcast']);
  });

  it('never leaves a line empty', () => {
    expect(posterLines('Altivum Inc.', 5)).toEqual(['Altivum', 'Inc.']);
    expect(posterLines('Altivum Inc.', 0)).toEqual(['Altivum', 'Inc.']);
    expect(posterLines('  Solo  ')).toEqual(['Solo', '']);
  });
});

describe('poster pages', () => {
  const PAGES = resolve(dirname(fileURLToPath(import.meta.url)), '../../pages');
  // The pages that open on the poster hero, and the summary each one passes it.
  const posterSummaries = readdirSync(PAGES)
    .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    .map((file) => readFileSync(resolve(PAGES, file), 'utf-8'))
    .filter((source) => source.includes('variant="poster"'))
    .map((source) => source.match(/AEO_SUMMARIES\['([^']+)'\]/)?.[1]);

  it('are found', () => {
    expect(posterSummaries.length).toBeGreaterThan(0);
  });

  it('carry a summary short enough to be whole on the first screen of a tall phone and from lg', () => {
    // Its start is on the first screen of any portrait phone whatever its
    // length (--poster-room in src/index.css reserves the eyebrow and two
    // lines); its end is on the first screen of a 390x844 phone and of the lg
    // column only up to this length.
    for (const route of posterSummaries) {
      expect(route, 'a poster page passes its summary from AEO_SUMMARIES').toBeDefined();
      expect(AEO_SUMMARIES[route!].length, route).toBeLessThanOrEqual(POSTER_SUMMARY_MAX_CHARS);
    }
  });
});

describe('PageHero variant="poster"', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('keeps one h1 that reads as the whole title, the prefix included', () => {
    render(poster());

    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading).toHaveAccessibleName('About Christian Perez');
    expect(heading.textContent).toBe('About Christian Perez');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('puts the direct-answer summary ahead of the first h2', () => {
    const { container } = render(poster());

    const summary = container.querySelector('[data-aio-summary]')!;
    const h2 = screen.getByRole('heading', { level: 2 });
    expect(summary).toHaveTextContent(SUMMARY);
    expect(summary.compareDocumentPosition(h2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('opens on the red band', () => {
    const { container } = render(poster());

    expect(container.querySelector('[data-hero-variant="poster"] > div')).toHaveClass('band-signal');
  });

  it('fills the first screen at every width, a short title and summary included', () => {
    const { container } = render(poster());
    const band = container.querySelector('[data-hero-variant="poster"] > div')!;

    // Below lg the band is a column sized by its content, so it is held to the
    // viewport's height and the black introduction takes up the rest; from lg
    // it is at least the viewport's height, between a floor and a ceiling, and
    // grows rather than clip a column taller than that.
    expect(band).toHaveClass('min-h-svh', 'lg:min-h-[max(38rem,min(100svh,62rem))]');
    expect(band.className).not.toMatch(/\blg:(h|max-h)-/);
    const intro = screen.getByText(SUMMARY).closest('.band-ink');
    expect(intro).toHaveClass('flex-1');
  });

  it('loads the picture first, in black and white, at the width its window draws', () => {
    render(poster());

    const img = screen.getByRole('img', { name: IMAGERY.about.alt });
    expect(img).toHaveAttribute('fetchpriority', 'high');
    expect(img).toHaveAttribute('loading', 'eager');
    expect(img).toHaveAttribute('sizes', POSTER_FRAMES.photo.sizes);
    expect(img).toHaveClass('grayscale', 'contrast-[1.08]');
    img
      .closest('picture')!
      .querySelectorAll('source')
      .forEach((source) => expect(source).toHaveAttribute('sizes', POSTER_FRAMES.photo.sizes));
  });

  it('draws small artwork in the artwork window, never larger', () => {
    render(poster({ frame: 'artwork', breakAfter: 2 }));

    const img = screen.getByRole('img', { name: IMAGERY.podcast.alt });
    expect(img).toHaveAttribute('sizes', POSTER_FRAMES.artwork.sizes);
    expect(img.closest('[data-poster-frame]')).toHaveAttribute('data-poster-frame', 'artwork');
  });

  it('sizes the lines from their lengths in CSS, not from a measurement', () => {
    const { container } = render(poster());

    const comp = container.querySelector<HTMLElement>('[data-poster-comp]')!;
    expect(comp.style.getPropertyValue('--poster-back-chars')).toBe('9');
    expect(comp.style.getPropertyValue('--poster-front-chars')).toBe('5');
  });

  describe('entrance and drift', () => {
    const order = (el: Element) => (el as HTMLElement).style.getPropertyValue('--i');

    it('leaves the entrance to CSS: no GSAP from() tween or timeline hides painted markup', () => {
      render(poster());

      expect(gsap.from).not.toHaveBeenCalled();
      expect(gsap.fromTo).not.toHaveBeenCalled();
      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('carries the entrance order in the server markup, and renders everything visible', () => {
      const html = renderToStaticMarkup(poster());

      expect(html).toMatch(/data-poster-word="true" class="block" style="--i:0">Christian</);
      expect(html).toMatch(/data-poster-word="true" class="block" style="--i:1">Perez</);
      expect(html).not.toMatch(/opacity:\s*0|visibility:\s*hidden/);
    });

    it('never nests a data-intro inside another rising element', () => {
      const { container } = render(poster());

      const rising = container.querySelectorAll('[data-intro]');
      expect(rising.length).toBeGreaterThan(0);
      rising.forEach((el) => {
        expect(el.parentElement!.closest('[data-intro], [data-aio-summary]')).toBeNull();
        expect(el.querySelector('[data-intro], [data-aio-summary]')).toBeNull();
        expect(order(el)).not.toBe('');
      });
    });

    it('drifts only the wrappers, never an element a CSS entrance animates', async () => {
      const { container } = render(poster());
      await waitFor(() => expect(gsap.to).toHaveBeenCalled());

      const targets = vi.mocked(gsap.to).mock.calls.map(([target]) => target);
      expect(targets).toEqual(['[data-poster-back]', '[data-poster-front]', '[data-poster-figure]']);
      const entrance = '[data-poster-word], [data-intro], [data-aio-summary], h1';
      for (const target of targets) {
        const elements = [...container.querySelectorAll(target as string)];
        expect(elements).toHaveLength(1);
        elements.forEach((el) => {
          expect(el.matches(entrance), `${String(target)} runs a CSS entrance`).toBe(false);
          // Nor may it hold the space between the lines as a sibling: GSAP
          // re-parents an element it measures in some environments.
          expect(el.parentElement!.hasAttribute('data-poster-title')).toBe(false);
        });
      }
    });

    it('fetches GSAP after mount, and starts the drift once however late it arrives', async () => {
      render(poster());
      expect(gsap.to).not.toHaveBeenCalled();
      await waitFor(() => expect(gsap.to).toHaveBeenCalledTimes(3));
    });

    it('starts at once when an earlier page already brought GSAP in', () => {
      vi.mocked(peekScrollKit).mockReturnValueOnce({ gsap, ScrollTrigger: {} } as never);
      render(poster());
      expect(gsap.to).toHaveBeenCalledTimes(3);
    });

    it('reverts the drift on unmount, and never starts it after one', async () => {
      const revert = vi.fn();
      const context = vi.spyOn(gsap, 'context').mockReturnValue({ revert } as never);
      const arrived = render(poster());
      await waitFor(() => expect(context).toHaveBeenCalledTimes(1));
      arrived.unmount();
      expect(revert).toHaveBeenCalledTimes(1);

      render(poster()).unmount();
      await act(async () => {
        await import('../../utils/gsap');
      });
      expect(context).toHaveBeenCalledTimes(1);
      context.mockRestore();
    });

    it('does not drift under reduced motion, nor look for GSAP', () => {
      const matchMedia = vi.spyOn(window, 'matchMedia').mockImplementation(
        (query: string) =>
          ({
            matches: query === REDUCED_MOTION_QUERY,
            media: query,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
          }) as unknown as MediaQueryList,
      );
      render(poster());

      expect(gsap.to).not.toHaveBeenCalled();
      expect(peekScrollKit).not.toHaveBeenCalled();
      matchMedia.mockRestore();
    });
  });

  describe('chat launcher clearance', () => {
    it('reserves the summary and actions while mounted, and releases them on unmount', () => {
      const { container, unmount } = render(poster());

      const regions = launcherClearanceRegions();
      expect(regions).toHaveLength(1);
      expect(regions[0]).toContainElement(container.querySelector('[data-aio-summary]') as HTMLElement);
      expect(regions[0]).toContainElement(screen.getByRole('link', { name: 'Read the story' }));
      expect(regions[0]).toHaveAttribute('data-launcher-clearance');

      unmount();
      expect(launcherClearanceRegions()).toEqual([]);
    });
  });

  it('leaves the compact hero as it was by default', () => {
    const { container } = render(
      <MemoryRouter>
        <PageHero breadcrumbs={[{ name: 'Home', url: '/' }]} eyebrow="Eyebrow" title="Compact" summary={SUMMARY} />
      </MemoryRouter>,
    );

    expect(container.querySelector('[data-hero-variant="poster"]')).toBeNull();
    expect(container.querySelector('[data-poster-comp]')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Compact');
  });
});
