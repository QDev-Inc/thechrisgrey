import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ChapterStory, { PINNED_QUERY, type StoryChapter } from './ChapterStory';
import { REDUCED_MOTION_QUERY } from '../../utils/motion';
import type { ResponsiveImageSource } from '../ResponsiveImage';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

const photo = (name: string): ResponsiveImageSource => ({
  fallback: { src: `/${name}.jpg`, width: 800, height: 1000 },
  avif: [],
  webp: [],
  width: 800,
  height: 1000,
});

const CHAPTERS: StoryChapter[] = [
  {
    title: 'Boston',
    eyebrow: 'Early life',
    marker: 'Early life',
    photo: { src: photo('boston'), alt: 'Boston photo' },
    body: <p>Boston text</p>,
  },
  {
    title: 'Service',
    eyebrow: '2012',
    marker: '2012',
    photo: { src: photo('service'), alt: 'Service photo' },
    body: <p>Service text</p>,
  },
  {
    title: 'Why tech',
    eyebrow: 'February 2025',
    marker: '2025',
    photo: { src: photo('tech'), alt: 'Tech photo' },
    body: <p>Tech text</p>,
  },
];

const story = () => (
  <MemoryRouter>
    <ChapterStory chapters={CHAPTERS} />
  </MemoryRouter>
);

/** Answers matchMedia: a wide screen, with reduced motion on or off. */
function stubScreen({ wide, reduced }: { wide: boolean; reduced: boolean }) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === PINNED_QUERY ? wide : query === REDUCED_MOTION_QUERY ? reduced : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

/** requestAnimationFrame callbacks held until the test flushes them, as one frame. */
let frames: FrameRequestCallback[] = [];
const flushFrame = () =>
  act(() => {
    const pending = frames;
    frames = [];
    pending.forEach((callback) => callback(0));
  });

/** Places the chapter texts at these viewport tops (each 600px tall) and reports a scroll. */
function scrollTo(tops: number[]) {
  document.querySelectorAll<HTMLElement>('[data-chapter-text]').forEach((text, index) => {
    text.getBoundingClientRect = () => ({ top: tops[index], bottom: tops[index] + 600 }) as DOMRect;
  });
  window.dispatchEvent(new Event('scroll'));
  flushFrame();
}

const photoStates = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-chapter-photo]')).map((el) => el.dataset.state);
const markerStates = () =>
  Array.from(document.querySelectorAll<HTMLElement>('[data-chapter-marker]')).map((el) => el.dataset.state);
const progress = () =>
  document.querySelector<HTMLElement>('[data-chapter-rail-fill]')!.style.getPropertyValue('--story-progress');

describe('ChapterStory', () => {
  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.stubGlobal('innerHeight', 1000);
    document.documentElement.classList.add('motion-ok');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    document.documentElement.classList.remove('motion-ok');
  });

  describe('markup', () => {
    it('puts each photograph right before its chapter, so phones show it above the text', () => {
      stubScreen({ wide: false, reduced: false });
      render(story());
      const order = Array.from(document.querySelectorAll('img, h2')).map(
        (el) => (el as HTMLImageElement).alt || el.textContent,
      );
      expect(order).toEqual(['Boston photo', 'Boston', 'Service photo', 'Service', 'Tech photo', 'Why tech']);
    });

    it('keeps each heading a fragment target (#boston, #service, #why-tech)', () => {
      stubScreen({ wide: false, reduced: false });
      render(story());
      expect(screen.getByRole('heading', { level: 2, name: 'Boston' })).toHaveAttribute('id', 'boston');
      expect(screen.getByRole('heading', { level: 2, name: 'Service' })).toHaveAttribute('id', 'service');
      expect(screen.getByRole('heading', { level: 2, name: 'Why tech' })).toHaveAttribute('id', 'why-tech');
    });

    it('hides the decorative marker and rail from assistive technology', () => {
      stubScreen({ wide: false, reduced: false });
      render(story());
      const stage = document.querySelector('[data-chapter-stage]')!;
      expect(stage).toHaveAttribute('aria-hidden', 'true');
      expect(stage.textContent).toContain('02 / 03');
    });

    it('sets a chapter without a photograph in type where the photograph goes, from md only', () => {
      stubScreen({ wide: false, reduced: false });
      const [first, ...rest] = CHAPTERS;
      render(
        <MemoryRouter>
          <ChapterStory chapters={[{ ...first, photo: undefined }, ...rest]} />
        </MemoryRouter>,
      );
      const slots = Array.from(document.querySelectorAll<HTMLElement>('[data-chapter-photo]'));
      // Still a slot in the stack, so the pinned states line up with the chapters.
      expect(slots.map((slot) => slot.dataset.state)).toEqual(['active', 'after', 'after']);
      expect(slots[0].querySelector('img')).toBeNull();
      expect(slots[0]).toHaveClass('hidden', 'md:block');
      const placeholder = slots[0].querySelector('[data-chapter-placeholder]')!;
      expect(placeholder).toHaveAttribute('aria-hidden', 'true');
      expect(placeholder).toHaveTextContent('Boston');
      expect(slots[1]).not.toHaveClass('hidden');
    });

    it('server-renders the first chapter as active and every photograph with its alt text', () => {
      const html = renderToString(story());
      const states = Array.from(html.matchAll(/data-chapter-photo="[^"]*" data-state="(\w+)"/g), (match) => match[1]);
      expect(states).toEqual(['active', 'after', 'after']);
      for (const alt of ['Boston photo', 'Service photo', 'Tech photo']) expect(html).toContain(`alt="${alt}"`);
      expect(html).not.toContain('--story-progress');
    });
  });

  describe('pinned on a wide screen with motion allowed', () => {
    beforeEach(() => stubScreen({ wide: true, reduced: false }));

    it('measures once after mount, so a page opened mid-story shows the right chapter', () => {
      render(story());
      document.querySelectorAll<HTMLElement>('[data-chapter-text]').forEach((text, index) => {
        text.getBoundingClientRect = () => ({ top: [-700, -100, 500][index], bottom: 0 }) as DOMRect;
      });
      flushFrame();
      expect(photoStates()).toEqual(['before', 'before', 'active']);
    });

    it('hands over to each chapter as its text crosses the reading line, and back again', () => {
      render(story());
      scrollTo([900, 1500, 2100]);
      expect(photoStates()).toEqual(['active', 'after', 'after']);

      scrollTo([-100, 500, 1100]);
      expect(photoStates()).toEqual(['before', 'active', 'after']);
      expect(markerStates()).toEqual(['before', 'active', 'after']);

      scrollTo([400, 1000, 1600]);
      expect(photoStates()).toEqual(['active', 'after', 'after']);
      expect(markerStates()).toEqual(['active', 'after', 'after']);
    });

    it('lands on the right chapter after a jump across the story (an anchor or the End key)', () => {
      render(story());
      scrollTo([-1300, -700, 100]);
      expect(photoStates()).toEqual(['before', 'before', 'active']);
      scrollTo([800, 1400, 2000]);
      expect(photoStates()).toEqual(['active', 'after', 'after']);
    });

    it('re-measures on resize', () => {
      render(story());
      document.querySelectorAll<HTMLElement>('[data-chapter-text]').forEach((text, index) => {
        text.getBoundingClientRect = () => ({ top: [-700, 100, 700][index], bottom: 1300 }) as DOMRect;
      });
      window.dispatchEvent(new Event('resize'));
      flushFrame();
      expect(photoStates()).toEqual(['before', 'active', 'after']);
    });

    it('fills the rail with the reading progress through the story', () => {
      render(story());
      // Reading line at 550: first top 550 is 0, last bottom 550 is 1.
      scrollTo([550, 1150, 1750]);
      expect(progress()).toBe('0');
      scrollTo([-100, 500, 600]);
      expect(Number(progress())).toBeCloseTo(650 / 1300);
      scrollTo([-2000, -1400, -800]);
      expect(progress()).toBe('1');
    });

    it('measures at most once per frame however many scroll events arrive', () => {
      render(story());
      flushFrame();
      for (let i = 0; i < 5; i++) window.dispatchEvent(new Event('scroll'));
      expect(frames).toHaveLength(1);
    });

    it('stops listening when unmounted', () => {
      const { unmount } = render(story());
      flushFrame();
      unmount();
      window.dispatchEvent(new Event('scroll'));
      expect(frames).toHaveLength(0);
    });
  });

  describe('in flow', () => {
    it('never re-measures under reduced motion', () => {
      stubScreen({ wide: true, reduced: true });
      render(story());
      scrollTo([-1300, -700, 100]);
      expect(frames).toHaveLength(0);
      expect(photoStates()).toEqual(['active', 'after', 'after']);
    });

    it('never re-measures without html.motion-ok (the prerender crawl)', () => {
      document.documentElement.classList.remove('motion-ok');
      stubScreen({ wide: true, reduced: false });
      render(story());
      scrollTo([-1300, -700, 100]);
      expect(photoStates()).toEqual(['active', 'after', 'after']);
    });

    it('never re-measures below the wide breakpoint', () => {
      stubScreen({ wide: false, reduced: false });
      render(story());
      scrollTo([-1300, -700, 100]);
      expect(photoStates()).toEqual(['active', 'after', 'after']);
    });
  });
});
