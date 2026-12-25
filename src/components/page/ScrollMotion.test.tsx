import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { HeroIntro, Reveal, RuleDraw } from './ScrollMotion';
import { REDUCED_MOTION_QUERY, staggerStyle } from '../../utils/motion';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

describe('HeroIntro', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderIntro = () =>
    render(
      <HeroIntro className="relative">
        <h1>Altivum Inc.</h1>
        <p data-aio-summary>Summary</p>
        <div data-intro style={staggerStyle(1)}>
          Actions
        </div>
      </HeroIntro>,
    );

  it('marks its wrapper for the CSS entrance and keeps the className', () => {
    const { container } = renderIntro();

    const wrapper = container.firstElementChild as HTMLElement;
    expect(wrapper).toHaveAttribute('data-hero-intro');
    expect(wrapper).toHaveClass('relative');
  });

  it('runs no GSAP entrance, so the hydrated heading is never hidden and replayed', () => {
    renderIntro();

    expect(gsap.from).not.toHaveBeenCalled();
    expect(gsap.timeline).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 }).getAttribute('style')).toBeNull();
  });

  it("passes each follower's stagger order through as --i", () => {
    renderIntro();

    expect(screen.getByText('Actions').style.getPropertyValue('--i')).toBe('1');
  });
});

const defaultMatchMedia = window.matchMedia;

/** Answers the reduced-motion query with `reduce`; every other query is false. */
function setReducedMotion(reduce: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: reduce && query === REDUCED_MOTION_QUERY,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

describe('scroll reveals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setReducedMotion(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = defaultMatchMedia;
  });

  describe('Reveal', () => {
    it('renders its rows in their final state, with no hiding style in the markup', () => {
      render(
        <Reveal as="ol" className="grid">
          <li data-reveal>One</li>
          <li data-reveal>Two</li>
        </Reveal>,
      );
      const list = screen.getByRole('list');
      expect(list.tagName).toBe('OL');
      expect(list).toHaveClass('grid');
      for (const item of screen.getAllByRole('listitem')) expect(item.getAttribute('style')).toBeNull();
    });

    it('runs no GSAP tween: the rows are a CSS reveal (scrollReveal.test.tsx)', () => {
      render(
        <Reveal>
          <p data-reveal>One</p>
        </Reveal>,
      );
      expect(gsap.from).not.toHaveBeenCalled();
    });
  });

  describe('RuleDraw', () => {
    const observed: Element[] = [];

    beforeEach(() => {
      observed.length = 0;
      document.documentElement.classList.add('motion-ok');
      vi.stubGlobal(
        'IntersectionObserver',
        class {
          observe = (element: Element) => observed.push(element);
          unobserve = () => {};
          disconnect = () => {};
        },
      );
    });

    afterEach(() => {
      document.documentElement.classList.remove('motion-ok');
      vi.unstubAllGlobals();
    });

    it('renders a drawn, decorative hairline', () => {
      const { container } = render(<RuleDraw className="mt-4" />);
      const rule = container.querySelector('[data-rule-draw]')!;
      expect(rule).toHaveAttribute('aria-hidden', 'true');
      expect(rule).toHaveClass('mt-4');
      expect(rule).not.toHaveAttribute('data-enter');
    });

    it('watches for its own reveal on its own', () => {
      const { container } = render(<RuleDraw />);
      expect(observed).toEqual([container.querySelector('[data-rule-draw]')]);
    });

    it('leaves the entrance to a Reveal around it', () => {
      const { container } = render(
        <Reveal>
          <RuleDraw />
        </Reveal>,
      );
      expect(observed).not.toContain(container.querySelector('[data-rule-draw]'));
    });

    it('never arms under reduced motion', () => {
      setReducedMotion(true);
      render(<RuleDraw />);
      expect(observed).toEqual([]);
    });
  });
});
