import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import SplitReveal from './SplitReveal';

const { gsapFrom, words, contextRevert, isInViewport, createTrigger } = vi.hoisted(() => {
  const words = { delay: vi.fn(), restart: vi.fn() };
  words.delay.mockReturnValue(words);
  words.restart.mockReturnValue(words);
  return {
    words,
    gsapFrom: vi.fn(() => words),
    contextRevert: vi.fn(),
    isInViewport: vi.fn(() => false),
    createTrigger: vi.fn(),
  };
});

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

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { isInViewport, create: createTrigger } }));

type TriggerVars = { trigger: Element; start: string; once: boolean; scrub?: unknown; onEnter: () => void };
const triggers = (): TriggerVars[] => createTrigger.mock.calls.map(([vars]) => vars as TriggerVars);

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
    const { container } = render(
      <SplitReveal as="p" stagger={0.05} triggerStart="top 75%">
        Rise into place
      </SplitReveal>,
    );
    expect(gsapFrom).toHaveBeenCalledTimes(1);
    const [targets, vars] = gsapFrom.mock.calls[0] as unknown as [string, Record<string, unknown>];
    expect(targets).toBe('.split-word-inner');
    expect(vars).toMatchObject({ yPercent: expect.any(Number), stagger: 0.05, paused: true });
    expect(vars.yPercent).toBeGreaterThan(100);
    expect(vars).not.toHaveProperty('opacity');
    expect(triggers()).toHaveLength(1);
    expect(triggers()[0]).toMatchObject({ trigger: container.querySelector('p'), start: 'top 75%', once: true });
    expect(triggers()[0].scrub).toBeUndefined();
    expect(words.restart).not.toHaveBeenCalled();

    triggers()[0].onEnter();
    expect(words.delay).toHaveBeenCalledWith(0);
    expect(words.restart).toHaveBeenCalledWith(true);
  });

  it('keeps a following line a beat behind a line that started just before it', () => {
    const now = vi.spyOn(performance, 'now');
    render(
      <p>
        <SplitReveal>Do not forget:</SplitReveal>{' '}
        <SplitReveal follow={0.45}>you are always being assessed.</SplitReveal>
      </p>,
    );
    const [warning, payoff] = triggers();

    now.mockReturnValue(100_000);
    warning.onEnter();
    now.mockReturnValue(100_100);
    payoff.onEnter();

    expect(words.delay.mock.calls.map(([wait]) => Number(wait.toFixed(3)))).toEqual([0, 0.35]);
  });

  it('plays a following line at once when it arrives on its own', () => {
    const now = vi.spyOn(performance, 'now');
    render(
      <p>
        <SplitReveal>Do not forget:</SplitReveal>{' '}
        <SplitReveal follow={0.45}>you are always being assessed.</SplitReveal>
      </p>,
    );
    const [warning, payoff] = triggers();

    now.mockReturnValue(200_000);
    warning.onEnter();
    now.mockReturnValue(201_500);
    payoff.onEnter();

    expect(words.delay.mock.calls.map(([wait]) => wait)).toEqual([0, 0]);
  });

  it('never hides a line that is already on screen when the effect runs', () => {
    isInViewport.mockReturnValue(true);
    render(<SplitReveal>Already visible</SplitReveal>);
    expect(gsapFrom).not.toHaveBeenCalled();
  });

  it('never hides a line the page is already scrolled past', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ top: -900, bottom: -800 } as DOMRect);
    render(<SplitReveal>Already read</SplitReveal>);
    expect(gsapFrom).not.toHaveBeenCalled();
    expect(createTrigger).not.toHaveBeenCalled();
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
