import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import SplitReveal from './SplitReveal';

const { gsapFrom, contextRevert, isInViewport } = vi.hoisted(() => ({
  gsapFrom: vi.fn(),
  contextRevert: vi.fn(),
  isInViewport: vi.fn(() => false),
}));

vi.mock('gsap', () => {
  const gsap = {
    registerPlugin: vi.fn(),
    from: gsapFrom,
    context: (callback: () => void) => {
      callback();
      return { revert: contextRevert };
    },
  };
  return { default: gsap, gsap };
});

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { isInViewport } }));

const reduceMotion = () =>
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));

describe('SplitReveal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    isInViewport.mockReturnValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('splits the text into one masked span per word', () => {
    const { container } = render(<SplitReveal>Hello World Test</SplitReveal>);
    const inner = Array.from(container.querySelectorAll('.split-word-inner')).map((n) => n.textContent);
    expect(inner).toEqual(['Hello', 'World', 'Test']);
    for (const word of container.querySelectorAll('.split-word-inner')) {
      expect(word.parentElement).toHaveClass('overflow-hidden');
    }
  });

  it('gives assistive technology the sentence once: a visually hidden copy, the words hidden', () => {
    const { container } = render(<SplitReveal as="p">you are always being assessed.</SplitReveal>);
    const p = container.querySelector('p')!;
    expect(p.querySelector('.sr-only')?.textContent).toBe('you are always being assessed.');
    expect(p.querySelector('.split-word-inner')?.closest('[aria-hidden="true"]')).not.toBeNull();
    // What a screen reader sees: the paragraph's text minus aria-hidden subtrees.
    expect(screen.getByText('you are always being assessed.')).toHaveClass('sr-only');
  });

  it('keeps real spaces between the words, so the line wraps like plain text', () => {
    const { container } = render(<SplitReveal>Two Words</SplitReveal>);
    const words = container.querySelector('[aria-hidden="true"]')!;
    expect(words.textContent).toBe('Two Words');
  });

  it('renders the requested tag, id, className and style', () => {
    const { container } = render(
      <SplitReveal as="h2" id="key-point" className="test-class" style={{ fontSize: '20px' }}>
        Key Point
      </SplitReveal>,
    );
    const h2 = container.querySelector('h2')!;
    expect(h2.id).toBe('key-point');
    expect(h2).toHaveClass('test-class');
    expect(h2).toHaveStyle({ fontSize: '20px' });
  });

  it('plays once from below the masks when the line scrolls into view', () => {
    render(
      <SplitReveal as="p" stagger={0.05} delay={0.4} triggerStart="top 75%">
        Rise into place
      </SplitReveal>,
    );
    expect(gsapFrom).toHaveBeenCalledTimes(1);
    const [targets, vars] = gsapFrom.mock.calls[0];
    expect(targets).toBe('.split-word-inner');
    expect(vars).toMatchObject({ yPercent: expect.any(Number), stagger: 0.05, delay: 0.4 });
    expect(vars.yPercent).toBeGreaterThan(100);
    expect(vars.scrollTrigger).toMatchObject({ start: 'top 75%', once: true });
    expect(vars.scrollTrigger.scrub).toBeUndefined();
    expect(vars).not.toHaveProperty('opacity');
  });

  it('never hides a line that is already on screen when the effect runs', () => {
    isInViewport.mockReturnValue(true);
    render(<SplitReveal>Already visible</SplitReveal>);
    expect(gsapFrom).not.toHaveBeenCalled();
  });

  it('reverts the tween on unmount', () => {
    const { unmount } = render(<SplitReveal>Bye now</SplitReveal>);
    unmount();
    expect(contextRevert).toHaveBeenCalled();
  });

  it('does not animate when the visitor prefers reduced motion, and shows the same markup', () => {
    reduceMotion();
    const { container } = render(<SplitReveal as="h3">Plain Text</SplitReveal>);
    expect(gsapFrom).not.toHaveBeenCalled();
    expect(container.querySelectorAll('.split-word-inner')).toHaveLength(2);
  });

  it('does not animate during the prerender crawl', () => {
    (window as unknown as { __PRERENDER__: boolean }).__PRERENDER__ = true;
    try {
      render(<SplitReveal as="h3">Personal Biography</SplitReveal>);
      expect(gsapFrom).not.toHaveBeenCalled();
    } finally {
      delete (window as unknown as { __PRERENDER__?: boolean }).__PRERENDER__;
    }
  });

  it('hydrates the server markup without a mismatch, then animates', async () => {
    // The server render is the motion-disabled render; the markup must not
    // depend on it, or hydration would throw the prerendered words away.
    const html = renderToString(<SplitReveal as="p">Words already on the page</SplitReveal>);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const serverNode = host.querySelector('.split-word-inner');
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    const recoverable = vi.fn();

    await act(async () => {
      hydrateRoot(host, <SplitReveal as="p">Words already on the page</SplitReveal>, {
        onRecoverableError: recoverable,
      });
    });

    expect(recoverable).not.toHaveBeenCalled();
    expect(errors).not.toHaveBeenCalled();
    expect(host.querySelector('.split-word-inner')).toBe(serverNode);
    expect(gsapFrom).toHaveBeenCalledTimes(1);
    host.remove();
  });
});
