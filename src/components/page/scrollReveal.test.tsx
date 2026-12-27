import { Fragment } from 'react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { PageHero, PhotoFrame, SectionHeading } from './PagePrimitives';
import { Parallax } from './ScrollDrift';
import { Reveal, RuleDraw } from './ScrollMotion';
import { MAX_ENTER_ORDER, REVEAL_ROOT_MARGIN } from './scrollReveal';
import type { ResponsiveImageSource } from '../ResponsiveImage';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

/**
 * A hand-driven IntersectionObserver: the test decides what each report says.
 * scrollReveal keeps one observer for the whole page, so one instance serves
 * every test in this file; each test's unmount releases what it observed.
 */
class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];
  readonly observed = new Set<Element>();
  readonly observe = vi.fn((element: Element) => void this.observed.add(element));
  readonly unobserve = vi.fn((element: Element) => void this.observed.delete(element));
  readonly disconnect = vi.fn();

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
}

const observer = () => FakeIntersectionObserver.instances[0];
const LINE = () => window.innerHeight * 0.85;

/** Deliver one observer callback; each report gives an element's top and whether it is past the line. */
const report = (...reports: { target: Element; top: number; isIntersecting?: boolean }[]) =>
  act(() => {
    observer().callback(
      reports.map(({ target, top, isIntersecting = false }) => ({
        target,
        isIntersecting,
        boundingClientRect: { top } as DOMRectReadOnly,
        rootBounds: { bottom: LINE() } as DOMRectReadOnly,
      })) as IntersectionObserverEntry[],
      observer() as unknown as IntersectionObserver,
    );
  });

const photo: ResponsiveImageSource = {
  fallback: { src: '/photo.jpg', width: 800, height: 1000 },
  avif: [],
  webp: [],
  width: 800,
  height: 1000,
};

const frame = (props: Partial<Parameters<typeof PhotoFrame>[0]> = {}) => (
  <PhotoFrame src={photo} alt="Afghanistan" sizes="50vw" className="aspect-[4/5]" {...props} />
);

const figureOf = (alt: string) => screen.getByAltText(alt).closest('figure')!;

describe('primitive scroll reveals', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  });

  beforeEach(() => {
    document.documentElement.classList.add('motion-ok');
    observer()?.observe.mockClear();
  });

  afterEach(() => {
    document.documentElement.classList.remove('motion-ok');
    delete (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;
  });

  describe('PhotoFrame', () => {
    it('renders the finished frame, with nothing hidden until the observer has measured it', () => {
      render(frame());
      const figure = figureOf('Afghanistan');

      expect(figure).toHaveAttribute('data-frame-reveal', 'wipe');
      expect(figure).not.toHaveAttribute('data-enter');
      expect(observer().observed.has(figure)).toBe(true);
      expect(observer().options?.rootMargin).toBe(REVEAL_ROOT_MARGIN);
    });

    it('arms a frame that starts below the viewport, then shows it once its top crosses the line', () => {
      render(frame());
      const figure = figureOf('Afghanistan');

      report({ target: figure, top: window.innerHeight + 400 });
      expect(figure).toHaveAttribute('data-enter', 'armed');

      report({ target: figure, top: LINE() - 1, isIntersecting: true });
      expect(figure).toHaveAttribute('data-enter', 'shown');
      expect(figure.style.getPropertyValue('--enter-order')).toBe('0');
      expect(observer().observed.has(figure)).toBe(false);
    });

    it('never hides a frame that is already on screen when first measured', () => {
      render(frame());
      const figure = figureOf('Afghanistan');

      report({ target: figure, top: 120, isIntersecting: true });

      expect(figure).not.toHaveAttribute('data-enter');
      expect(observer().observed.has(figure)).toBe(false);
    });

    it('leaves a frame above the viewport (a restored scroll position) as it is', () => {
      render(frame());
      const figure = figureOf('Afghanistan');

      report({ target: figure, top: -900 });

      expect(figure).not.toHaveAttribute('data-enter');
    });

    it('watches a root that reaches far above the viewport, down to the reveal line', () => {
      // An observer reports only changes of isIntersecting. With a root that
      // ended at the viewport's top, a jump from below the line to above the
      // viewport would change nothing, and the frame would stay hidden.
      const [top, right, bottom, left] = REVEAL_ROOT_MARGIN.split(' ');

      expect(parseFloat(top)).toBeGreaterThanOrEqual(100000);
      expect([right, left]).toEqual(['0px', '0px']);
      expect(bottom).toBe('-15%');
    });

    it('shows an armed frame that a jump carried above the viewport, which the root still holds', () => {
      render(frame());
      const figure = figureOf('Afghanistan');
      report({ target: figure, top: window.innerHeight + 50 });

      report({ target: figure, top: -2000, isIntersecting: true });

      expect(figure).toHaveAttribute('data-enter', 'shown');
    });

    it('keeps a frame armed while it is reported outside the root, below the line', () => {
      render(frame());
      const figure = figureOf('Afghanistan');
      report({ target: figure, top: window.innerHeight + 50 });

      report({ target: figure, top: window.innerHeight + 900, isIntersecting: false });

      expect(figure).toHaveAttribute('data-enter', 'armed');
      expect(observer().observed.has(figure)).toBe(true);
    });

    it('staggers frames that cross together in document order, capping the delay', () => {
      const alts = ['one', 'two', 'three', 'four', 'five'];
      render(
        <div>
          {alts.map((alt) => (
            <Fragment key={alt}>{frame({ alt })}</Fragment>
          ))}
        </div>,
      );
      const figures = alts.map(figureOf);
      report(...figures.map((target) => ({ target, top: window.innerHeight + 100 })));

      // Reported out of order: the stagger still follows the page.
      report(...[...figures].reverse().map((target) => ({ target, top: LINE() - 10, isIntersecting: true })));

      expect(figures.map((figure) => figure.style.getPropertyValue('--enter-order'))).toEqual([
        '0',
        '1',
        '2',
        String(MAX_ENTER_ORDER),
        String(MAX_ENTER_ORDER),
      ]);
    });

    it('keeps badges and certificates still unless asked', () => {
      render(
        <>
          {frame({ alt: 'Badge', color: true })}
          {frame({ alt: 'Certificate', color: true, reveal: true })}
          {frame({ alt: 'Still photo', reveal: false })}
        </>,
      );

      expect(figureOf('Badge')).not.toHaveAttribute('data-frame-reveal');
      expect(observer().observed.has(figureOf('Badge'))).toBe(false);
      expect(figureOf('Certificate')).toHaveAttribute('data-frame-reveal', 'wipe');
      expect(figureOf('Still photo')).not.toHaveAttribute('data-frame-reveal');
      expect(observer().observed.has(figureOf('Still photo'))).toBe(false);
    });

    it('only opens the frame inside a Parallax, which owns the picture’s transform', () => {
      render(<Parallax>{frame()}</Parallax>);

      expect(figureOf('Afghanistan')).toHaveAttribute('data-frame-reveal', 'clip');
      expect(observer().observed.has(figureOf('Afghanistan'))).toBe(true);
    });

    it('adds no reveal inside a Reveal, which already plays an entrance, even through a Parallax', () => {
      render(
        <Reveal>
          <Parallax>{frame()}</Parallax>
        </Reveal>,
      );

      expect(figureOf('Afghanistan')).not.toHaveAttribute('data-frame-reveal');
      expect(observer().observed.has(figureOf('Afghanistan'))).toBe(false);
    });

    it('stops watching and drops its state on unmount', () => {
      const { unmount } = render(frame());
      const figure = figureOf('Afghanistan');
      report({ target: figure, top: window.innerHeight + 300 });

      unmount();

      expect(observer().unobserve).toHaveBeenCalledWith(figure);
      expect(figure).not.toHaveAttribute('data-enter');
    });

    it('arms nothing during the prerender crawl', () => {
      (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ = true;
      render(frame());

      expect(observer().observe).not.toHaveBeenCalled();
    });

    it('arms nothing for a visitor who asked for reduced motion', () => {
      const matchMedia = window.matchMedia;
      window.matchMedia = ((query: string) => ({ ...matchMedia(query), matches: true })) as typeof window.matchMedia;
      try {
        render(frame());
        expect(observer().observe).not.toHaveBeenCalled();
      } finally {
        window.matchMedia = matchMedia;
      }
    });

    it('arms nothing without html.motion-ok, where the CSS would never play it in', () => {
      document.documentElement.classList.remove('motion-ok');
      render(frame());

      expect(observer().observe).not.toHaveBeenCalled();
    });

    it('server-renders the finished frame', () => {
      const html = renderToString(frame());

      expect(html).toContain('data-frame-reveal="wipe"');
      expect(html).not.toContain('data-enter');
    });
  });

  describe('SectionHeading and RuleDraw', () => {
    it('draws a hairline beside the eyebrow once the heading scrolls in', () => {
      render(<SectionHeading eyebrow="Early life">Boston</SectionHeading>);
      const rule = document.querySelector<HTMLElement>('[data-rule-draw]')!;

      expect(screen.getByRole('heading', { level: 2, name: 'Boston' })).toHaveAttribute('id', 'boston');
      expect(screen.getByText('Early life')).toBeInTheDocument();
      expect(rule).toHaveAttribute('aria-hidden', 'true');
      expect(rule.parentElement).toBe(screen.getByText('Early life').parentElement);

      report({ target: rule, top: window.innerHeight + 200 });
      expect(rule).toHaveAttribute('data-enter', 'armed');
      report({ target: rule, top: LINE() - 1, isIntersecting: true });
      expect(rule).toHaveAttribute('data-enter', 'shown');
    });

    it('lands an in-page link on the eyebrow: the heading scroll margin is exactly the eyebrow row', () => {
      render(<SectionHeading eyebrow="Early life">Boston</SectionHeading>);
      const heading = screen.getByRole('heading', { level: 2, name: 'Boston' });
      const row = screen.getByText('Early life').parentElement!;

      // h-4 (1rem) + mb-3 (0.75rem) = scroll-mt-7 (1.75rem). Change them together.
      expect(row).toHaveClass('h-4', 'mb-3');
      expect(heading).toHaveClass('scroll-mt-7');
    });

    it('keeps the rule without an eyebrow', () => {
      render(<SectionHeading>Episodes</SectionHeading>);

      expect(document.querySelector('[data-rule-draw]')).toBeInTheDocument();
    });

    it('leaves a rule that is on screen at load drawn', () => {
      render(<RuleDraw />);
      const rule = document.querySelector<HTMLElement>('[data-rule-draw]')!;

      report({ target: rule, top: 300, isIntersecting: true });

      expect(rule).not.toHaveAttribute('data-enter');
    });
  });

  describe('Reveal', () => {
    const renderRows = () =>
      render(
        <Reveal as="ol">
          <li>
            <div data-reveal>
              One <a href="https://example.com/vetroi">VetROI</a>
            </div>
          </li>
          <li>
            <div data-reveal>Two</div>
          </li>
          <li>
            <div data-reveal>Three</div>
          </li>
        </Reveal>,
      );
    const row = (text: string) => screen.getByText(text, { exact: false }).closest<HTMLElement>('[data-reveal]')!;

    it('watches each marked row on its own, not the block', () => {
      renderRows();

      expect(observer().observed.has(row('One'))).toBe(true);
      expect(observer().observed.has(row('Three'))).toBe(true);
      expect(observer().observed.has(screen.getByRole('list'))).toBe(false);
    });

    it('arms only the rows below the viewport, and shows rows that cross together in order', () => {
      renderRows();
      report(
        { target: row('One'), top: 200, isIntersecting: true },
        { target: row('Two'), top: window.innerHeight + 40 },
        { target: row('Three'), top: window.innerHeight + 300 },
      );

      expect(row('One')).not.toHaveAttribute('data-enter');
      expect(row('Two')).toHaveAttribute('data-enter', 'armed');

      report(
        { target: row('Three'), top: LINE() - 1, isIntersecting: true },
        { target: row('Two'), top: LINE() - 200, isIntersecting: true },
      );
      expect(row('Two')).toHaveAttribute('data-enter', 'shown');
      expect(row('Two').style.getPropertyValue('--enter-order')).toBe('0');
      expect(row('Three').style.getPropertyValue('--enter-order')).toBe('1');
    });

    it('never sets visibility or display, so an armed row stays reachable to the keyboard and to agents', () => {
      renderRows();
      report({ target: row('One'), top: window.innerHeight + 40 });

      expect(row('One')).toHaveAttribute('data-enter', 'armed');
      for (const element of [screen.getByRole('list'), ...document.querySelectorAll<HTMLElement>('[data-reveal]')]) {
        expect(element.style.visibility).toBe('');
        expect(element.style.display).toBe('');
      }
      expect(screen.getByRole('link', { name: 'VetROI' })).toBeVisible();
    });

    it('reveals the block itself when no row is marked', () => {
      render(
        <Reveal>
          <p>Statement</p>
        </Reveal>,
      );
      const block = screen.getByText('Statement').parentElement!;

      expect(block).toHaveAttribute('data-reveal-scope');
      expect(observer().observed.has(block)).toBe(true);
    });

    it('leaves the rows of a Reveal nested inside it to that Reveal', () => {
      render(
        <Reveal>
          <div data-reveal>Outer</div>
          <Reveal>
            <div data-reveal>Inner</div>
          </Reveal>
        </Reveal>,
      );

      expect(observer().observe.mock.calls.filter(([element]) => element === row('Inner'))).toHaveLength(1);
    });

    it('drops its state on unmount', () => {
      const { unmount } = renderRows();
      const first = row('One');
      report({ target: first, top: window.innerHeight + 40 });

      unmount();

      expect(observer().unobserve).toHaveBeenCalledWith(first);
      expect(first).not.toHaveAttribute('data-enter');
    });

    it('arms nothing during the prerender crawl', () => {
      (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__ = true;
      renderRows();

      expect(observer().observe).not.toHaveBeenCalled();
    });

    it('server-renders every row finished', () => {
      const html = renderToString(
        <Reveal>
          <div data-reveal>One</div>
        </Reveal>,
      );

      expect(html).not.toContain('data-enter');
      expect(html).not.toContain('style');
    });
  });

  describe('PageHero', () => {
    const renderHero = () =>
      render(
        <PageHero
          breadcrumbs={[{ name: 'Home', url: 'https://thechrisgrey.com/' }]}
          eyebrow="Founder"
          title="Christian Perez"
          summary="Summary of the page."
          actions={<a href="#story">Read the story</a>}
          footnote={<p>12 episodes</p>}
          media={frame({ alt: 'Portrait', priority: true })}
          below={<ul aria-label="Facts" />}
        />,
      );

    it('is a hero intro of its own, with each slot in its place in the entrance', () => {
      renderHero();
      const hero = screen.getByRole('heading', { level: 1 }).closest('section')!;
      const introOf = (element: Element) => element.closest('[data-intro]') as HTMLElement | null;

      expect(hero).toHaveAttribute('data-hero-intro');
      expect(introOf(screen.getByText('Read the story'))?.style.getPropertyValue('--i')).toBe('1');
      expect(introOf(screen.getByText('12 episodes'))?.style.getPropertyValue('--i')).toBe('2');
      expect(introOf(screen.getByRole('list', { name: 'Facts' }))?.style.getPropertyValue('--i')).toBe('3');
      expect(hero.querySelector('[data-aio-summary]')).toHaveTextContent('Summary of the page.');
    });

    it('keeps the picture in place from the first paint; only the decoration behind it rises', () => {
      renderHero();
      const picture = screen.getByAltText('Portrait');

      expect(picture.closest('[data-intro]')).toBeNull();
      expect(document.querySelectorAll('[aria-hidden="true"][data-intro]')).toHaveLength(2);
    });

    it('runs no GSAP for the entrance: the h1 is never given an inline hidden state', () => {
      renderHero();

      expect(screen.getByRole('heading', { level: 1 }).getAttribute('style')).toBeNull();
    });
  });
});
