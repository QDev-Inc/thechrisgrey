import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useLenisInstance, useLenisContext, samePageAnchorTarget } from './useLenis';

// Shared Lenis instance so we can assert teardown wiring. Hoisted so it exists
// before vi.mock's factory runs. The instance now also exposes on/off, which the
// GSAP ScrollTrigger bridge in useLenis depends on.
const { lenisInstance } = vi.hoisted(() => ({
  lenisInstance: {
    destroy: vi.fn(),
    raf: vi.fn(),
    scrollTo: vi.fn(),
    on: vi.fn(),
    off: vi.fn(),
    isStopped: false,
  },
}));

// vitest 4 no longer treats `vi.fn(() => obj)` as a constructable function
// when used with `new` (arrow-function impls have no [[Construct]] slot).
// Use a class whose constructor explicitly returns the hoisted instance so
// `new Lenis(...)` in useLenis.ts produces the same shared object the tests
// inspect for destroy()/off() calls.
vi.mock('lenis', () => ({
  default: class MockLenis {
    constructor() {
      return lenisInstance;
    }
  },
}));

describe('useLenisInstance', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    let called = false;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => {
      if (!called) {
        called = true;
      }
      return 1;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('initializes Lenis, loaded on demand, when reduced motion is not preferred', async () => {
    const { result } = renderHook(() => useLenisInstance());
    // Lenis is a dynamic import, so the first render has no instance yet.
    expect(result.current.lenis).toBeNull();
    await waitFor(() => expect(result.current.lenis).not.toBeNull());
    expect(lenisInstance.on).toHaveBeenCalledWith('scroll', expect.any(Function));
  });

  it('does not initialize Lenis when prefers-reduced-motion is active', () => {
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

    const { result } = renderHook(() => useLenisInstance());
    expect(result.current.lenis).toBeNull();
  });

  it('scrollTo falls back to window.scrollTo when lenis is null', () => {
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

    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { result } = renderHook(() => useLenisInstance());
    result.current.scrollTo(100);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 100, left: 0, behavior: 'instant' });
  });

  it('cleans up on unmount (removes the scroll listener and destroys Lenis)', async () => {
    const { result, unmount } = renderHook(() => useLenisInstance());
    await waitFor(() => expect(result.current.lenis).not.toBeNull());
    unmount();
    expect(lenisInstance.off).toHaveBeenCalledWith('scroll', expect.any(Function));
    expect(lenisInstance.destroy).toHaveBeenCalled();
  });

  it('never constructs Lenis when unmounted before the chunk arrives', async () => {
    const { unmount } = renderHook(() => useLenisInstance());
    unmount();
    // Let the pending dynamic import settle.
    await import('lenis');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lenisInstance.on).not.toHaveBeenCalled();
    expect(lenisInstance.destroy).not.toHaveBeenCalled();
  });
});

describe('useLenisContext', () => {
  it('returns default context value when not wrapped in provider', () => {
    const { result } = renderHook(() => useLenisContext());
    expect(result.current.lenis).toBeNull();
    expect(typeof result.current.scrollTo).toBe('function');
  });
});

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

describe('same-page anchor links', () => {
  let target: HTMLElement;
  let link: HTMLAnchorElement;

  const addLink = (href: string, attrs: Record<string, string> = {}) => {
    const a = document.createElement('a');
    a.setAttribute('href', href);
    a.textContent = 'Jump';
    for (const [name, value] of Object.entries(attrs)) a.setAttribute(name, value);
    document.body.appendChild(a);
    return a;
  };

  // Whether the hook cancelled the browser's own action, read once the click
  // has passed the document. The listener then cancels it anyway, because
  // jsdom cannot carry out a real navigation.
  let cancelledByHook = false;
  const settle = (event: Event) => {
    cancelledByHook = event.defaultPrevented;
    event.preventDefault();
  };

  /** Clicks like a mouse would; returns whether the hook cancelled the browser's jump. */
  const click = (el: Element, init: MouseEventInit = {}) => {
    cancelledByHook = false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
    return cancelledByHook;
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    window.history.replaceState({ usr: null, key: 'abc', idx: 2 }, '', '/about');
    target = document.createElement('h2');
    target.id = 'boston';
    target.textContent = 'Boston';
    target.scrollIntoView = vi.fn();
    document.body.appendChild(target);
    link = addLink('#boston');
    window.addEventListener('click', settle);
  });

  afterEach(() => {
    window.removeEventListener('click', settle);
    document.body.innerHTML = '';
    lenisInstance.isStopped = false;
    vi.restoreAllMocks();
  });

  /** Mounts the hook and waits for the on-demand Lenis to attach. */
  const mountWithLenis = async () => {
    const hook = renderHook(() => useLenisInstance());
    await waitFor(() => expect(hook.result.current.lenis).not.toBeNull());
    return hook;
  };

  it('scrolls smoothly through Lenis instead of letting the browser jump', async () => {
    await mountWithLenis();
    expect(click(link)).toBe(true);
    expect(lenisInstance.scrollTo).toHaveBeenCalledWith(target);
    expect(target.scrollIntoView).not.toHaveBeenCalled();
  });

  it('writes the hash without a new history entry and keeps the router state', async () => {
    const popstate = vi.fn();
    window.addEventListener('popstate', popstate);
    await mountWithLenis();
    const length = window.history.length;
    click(link);
    expect(window.location.hash).toBe('#boston');
    expect(window.history.length).toBe(length);
    expect(window.history.state).toEqual({ usr: null, key: 'abc', idx: 2 });
    expect(popstate).not.toHaveBeenCalled();
    window.removeEventListener('popstate', popstate);
  });

  it('moves focus to the target so the next Tab continues from there', async () => {
    await mountWithLenis();
    click(link);
    expect(document.activeElement).toBe(target);
    expect(target.getAttribute('tabindex')).toBe('-1');
  });

  it('jumps instantly before the on-demand Lenis has attached', async () => {
    const { result } = renderHook(() => useLenisInstance());
    expect(click(link)).toBe(true);
    expect(lenisInstance.scrollTo).not.toHaveBeenCalled();
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    await waitFor(() => expect(result.current.lenis).not.toBeNull());
  });

  it('jumps without animation when motion is reduced (no Lenis), still cancelling the native jump', () => {
    reduceMotion();
    const { result } = renderHook(() => useLenisInstance());
    expect(result.current.lenis).toBeNull();
    expect(click(link)).toBe(true);
    expect(target.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(document.activeElement).toBe(target);
  });

  it('uses the instant jump while Lenis is stopped (an overlay holds the page)', async () => {
    lenisInstance.isStopped = true;
    await mountWithLenis();
    click(link);
    expect(lenisInstance.scrollTo).not.toHaveBeenCalled();
    expect(target.scrollIntoView).toHaveBeenCalled();
  });

  it.each([
    ['a modifier key', () => click(link, { metaKey: true })],
    ['a middle click', () => click(link, { button: 1 })],
    ['a link to another page', () => click(addLink('/links#boston'))],
    ['a link into a new window', () => click(addLink('#boston', { target: '_blank' }))],
    ['a download', () => click(addLink('#boston', { download: '' }))],
    ['an unknown fragment', () => click(addLink('#nowhere'))],
  ])('leaves %s to the browser', async (_label, act) => {
    await mountWithLenis();
    expect(act()).toBe(false);
    expect(lenisInstance.scrollTo).not.toHaveBeenCalled();
  });

  it('leaves a click another handler already took', async () => {
    await mountWithLenis();
    link.addEventListener('click', (event) => event.preventDefault());
    click(link);
    expect(lenisInstance.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).not.toBe(target);
  });

  it('stops listening on unmount', () => {
    const { unmount } = renderHook(() => useLenisInstance());
    unmount();
    expect(click(link)).toBe(false);
  });
});

describe('samePageAnchorTarget', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('resolves an encoded fragment to its element', () => {
    window.history.replaceState(null, '', '/links');
    const el = document.createElement('section');
    el.id = 'café';
    document.body.appendChild(el);
    const a = document.createElement('a');
    a.href = '#caf%C3%A9';
    expect(samePageAnchorTarget(a)).toBe(el);
  });

  it('ignores a malformed fragment, an empty one, and another query string', () => {
    window.history.replaceState(null, '', '/links?a=1');
    const a = document.createElement('a');
    a.href = '#%E0%A4%A';
    expect(samePageAnchorTarget(a)).toBeNull();
    a.href = '#';
    expect(samePageAnchorTarget(a)).toBeNull();
    a.href = '/links?a=2#x';
    expect(samePageAnchorTarget(a)).toBeNull();
  });
});
