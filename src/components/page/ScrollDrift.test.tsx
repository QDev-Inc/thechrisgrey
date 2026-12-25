import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import gsap from 'gsap';
import { CountUp, Parallax, ScrubDrift } from './ScrollDrift';
import { REDUCED_MOTION_QUERY } from '../../utils/motion';

vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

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

/** Makes gsap.context hand back a revert the test can watch. */
function watchContextRevert() {
  const revert = vi.fn();
  vi.spyOn(gsap, 'context').mockImplementation(((callback: () => void) => {
    callback();
    return { revert };
  }) as never);
  return revert;
}

describe('GSAP scroll primitives', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setReducedMotion(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.matchMedia = defaultMatchMedia;
  });

  describe('Parallax', () => {
    const renderParallax = () =>
      render(
        <Parallax amount={8}>
          <img src="/photo.jpg" alt="A photograph" />
        </Parallax>,
      );

    it('renders the picture untouched and scrubs it across the pass', () => {
      renderParallax();
      expect(screen.getByAltText('A photograph').getAttribute('style')).toBeNull();
      expect(gsap.fromTo).toHaveBeenCalledWith(
        'img',
        { yPercent: -8, scale: 1.2 },
        expect.objectContaining({ yPercent: 8, scrollTrigger: expect.objectContaining({ scrub: 0.5 }) }),
      );
    });

    it('does nothing under reduced motion', () => {
      setReducedMotion(true);
      renderParallax();
      expect(gsap.fromTo).not.toHaveBeenCalled();
    });

    it('reverts on unmount', () => {
      const revert = watchContextRevert();
      const { unmount } = renderParallax();
      unmount();
      expect(revert).toHaveBeenCalledTimes(1);
    });
  });

  describe('CountUp', () => {
    it('always renders the final figure in the markup', () => {
      render(<CountUp value={12} pad={2} suffix="x" />);
      expect(screen.getByText('12x')).toHaveClass('tabular-nums');
    });

    it('counts from zero once it is seen, and lands back on the final figure on unmount', () => {
      const { unmount } = render(<CountUp value={7.5} decimals={1} prefix="$" />);
      const figure = screen.getByText('$7.5');
      expect(gsap.to).toHaveBeenCalledTimes(1);
      const [counter, vars] = vi.mocked(gsap.to).mock.calls[0] as unknown as [
        { n: number },
        { n: number; onUpdate: () => void; scrollTrigger: { once: boolean } },
      ];
      expect(vars).toMatchObject({ n: 7.5, scrollTrigger: { once: true } });

      counter.n = 3.2;
      vars.onUpdate();
      expect(figure.textContent).toBe('$3.2');

      unmount();
      expect(figure.textContent).toBe('$7.5');
    });

    it('leaves a zero target alone', () => {
      render(<CountUp value={0} />);
      expect(gsap.to).not.toHaveBeenCalled();
    });

    it('does not count under reduced motion', () => {
      setReducedMotion(true);
      render(<CountUp value={40} />);
      expect(gsap.to).not.toHaveBeenCalled();
      expect(screen.getByText('40')).toBeInTheDocument();
    });
  });

  describe('ScrubDrift', () => {
    it('renders the line in place and drifts it sideways across the pass', () => {
      render(
        <ScrubDrift from={4} to={-12}>
          <span>Display line</span>
        </ScrubDrift>,
      );
      const wrapper = screen.getByText('Display line').parentElement!;
      expect(wrapper.getAttribute('style')).toBeNull();
      const tl = vi.mocked(gsap.timeline).mock.results[0].value;
      expect(tl.fromTo).toHaveBeenCalledWith(wrapper, { xPercent: 4 }, { xPercent: -12, ease: 'none' });
    });

    it('does nothing under reduced motion', () => {
      setReducedMotion(true);
      render(<ScrubDrift>Display line</ScrubDrift>);
      expect(gsap.timeline).not.toHaveBeenCalled();
    });

    it('kills its timeline and trigger on unmount', () => {
      const { unmount } = render(<ScrubDrift>Display line</ScrubDrift>);
      const tl = vi.mocked(gsap.timeline).mock.results[0].value;
      unmount();
      expect(tl.kill).toHaveBeenCalledTimes(1);
      expect(tl.scrollTrigger.kill).toHaveBeenCalledTimes(1);
    });
  });
});
