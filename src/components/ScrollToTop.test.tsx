import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter, MemoryRouter, useNavigate } from 'react-router-dom';
import type Lenis from 'lenis';
import ScrollToTop from './ScrollToTop';
import { LenisContext } from '../hooks/useLenis';

/**
 * A first visit to `path`. ScrollToTop remembers positions per history key for
 * the page's lifetime, and MemoryRouter gives every first entry the key
 * "default", so each test opens its URL under a key no earlier test scrolled.
 */
let visits = 0;
const firstVisit = (path: string) => {
  const url = new URL(path, 'https://thechrisgrey.com');
  return [{ pathname: url.pathname, hash: url.hash, key: `first-visit-${++visits}` }];
};

const setScrollY = (value: number) => Object.defineProperty(window, 'scrollY', { configurable: true, value });

describe('ScrollToTop', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.scrollTo
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => setScrollY(0));

  /** The next animation frame, when a scheduled second restore would run. */
  const nextFrame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

  it('leaves the browser’s position alone on the first load', async () => {
    // A reload the browser restored, or a visitor who scrolled before React attached.
    setScrollY(900);
    render(
      <MemoryRouter initialEntries={firstVisit('/about')}>
        <ScrollToTop />
      </MemoryRouter>,
    );
    await nextFrame();

    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('keeps that position when StrictMode runs the effect twice', async () => {
    setScrollY(900);
    render(
      <StrictMode>
        <MemoryRouter initialEntries={firstVisit('/about')}>
          <ScrollToTop />
        </MemoryRouter>
      </StrictMode>,
    );
    await nextFrame();

    // The second run restores what the first one remembered: the same place.
    for (const [options] of vi.mocked(window.scrollTo).mock.calls as unknown as [ScrollToOptions][]) {
      expect(options.top).toBe(900);
    }
  });

  it('starts at the top, instantly, when the visitor navigates to another page', async () => {
    render(
      <MemoryRouter initialEntries={firstVisit('/links')}>
        <HistoryControls />
      </MemoryRouter>,
    );
    setScrollY(900);
    fireEvent.scroll(window);
    fireEvent.click(screen.getByText('Next'));

    expect(window.scrollTo).toHaveBeenCalledTimes(1);
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
    // And once more after layout settles.
    await nextFrame();
    expect(window.scrollTo).toHaveBeenCalledTimes(2);
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('returns to the top on Back to a first page that was never scrolled', () => {
    render(
      <MemoryRouter initialEntries={firstVisit('/links')}>
        <HistoryControls />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByText('Next'));
    setScrollY(700);
    fireEvent.scroll(window);
    vi.mocked(window.scrollTo).mockClear();

    fireEvent.click(screen.getByText('Back'));

    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('should render nothing (return null)', () => {
    const { container } = render(
      <MemoryRouter>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(container.innerHTML).toBe('');
  });
});

function HistoryControls() {
  const navigate = useNavigate();
  return (
    <>
      <ScrollToTop />
      <button onClick={() => navigate('/about')}>Next</button>
      <button onClick={() => navigate(-1)}>Back</button>
    </>
  );
}

it('restores a previous page position when navigating back', () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  render(
    <MemoryRouter initialEntries={['/blog']}>
      <HistoryControls />
    </MemoryRouter>,
  );
  setScrollY(700);
  fireEvent.scroll(window);
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Back'));
  expect(scroll).toHaveBeenLastCalledWith({ top: 700, left: 0, behavior: 'instant' });
  setScrollY(0);
});

describe('ScrollToTop with a URL fragment', () => {
  let target: HTMLElement;
  let scrollIntoView: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.mocked(window.scrollTo).mockClear();
    target = document.createElement('h2');
    target.id = 'boston';
    document.body.appendChild(target);
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView as unknown as Element['scrollIntoView'];
  });

  afterEach(() => {
    target.remove();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
  });

  it('lands the target of a URL opened with a fragment, not the top of the page', () => {
    render(
      <MemoryRouter initialEntries={firstVisit('/about#boston')}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
    expect(scrollIntoView.mock.contexts[0]).toBe(target);
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('lands it through Lenis when Lenis runs, which honours scroll-padding-top', () => {
    const lenis = { scrollTo: vi.fn(), resize: vi.fn() } as unknown as Lenis;
    render(
      <LenisContext.Provider value={{ lenis, scrollTo: () => {} }}>
        <MemoryRouter initialEntries={firstVisit('/about#boston')}>
          <ScrollToTop />
        </MemoryRouter>
      </LenisContext.Provider>,
    );

    expect(lenis.scrollTo).toHaveBeenCalledWith(target, { immediate: true });
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('re-measures the page before Lenis lands, so a stale scroll limit cannot clamp it short', () => {
    // Lenis clamps to a limit refreshed on a 250ms debounce: right after a
    // client navigation it still holds the previous page's height.
    const order: string[] = [];
    const lenis = {
      resize: vi.fn(() => order.push('resize')),
      scrollTo: vi.fn(() => order.push('scrollTo')),
    } as unknown as Lenis;
    render(
      <LenisContext.Provider value={{ lenis, scrollTo: () => {} }}>
        <MemoryRouter initialEntries={firstVisit('/about#boston')}>
          <ScrollToTop />
        </MemoryRouter>
      </LenisContext.Provider>,
    );

    expect(order.slice(0, 2)).toEqual(['resize', 'scrollTo']);
  });

  it('decodes the fragment', () => {
    target.id = 'what is it';
    render(
      <MemoryRouter initialEntries={firstVisit('/about#what%20is%20it')}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(scrollIntoView.mock.contexts[0]).toBe(target);
  });

  it('leaves a first load alone when the fragment names nothing on the page', () => {
    render(
      <MemoryRouter initialEntries={firstVisit('/about#nowhere')}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('starts at the top when a link’s fragment names nothing on the next page', () => {
    function LinkAway() {
      const navigate = useNavigate();
      return (
        <>
          <ScrollToTop />
          <button onClick={() => navigate('/about#nowhere')}>Nowhere</button>
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={firstVisit('/links')}>
        <LinkAway />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Nowhere'));

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
  });

  it('lands and focuses the target of a link to another page’s fragment', () => {
    function LinkAway() {
      const navigate = useNavigate();
      return (
        <>
          <ScrollToTop />
          <button onClick={() => navigate('/about#boston')}>Boston</button>
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={['/links']}>
        <LinkAway />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Boston'));

    expect(scrollIntoView.mock.contexts.at(-1)).toBe(target);
    expect(target).toHaveAttribute('tabindex', '-1');
    expect(document.activeElement).toBe(target);
  });

  describe('when the next page renders after the location commits', () => {
    // A page whose chunk is still loading commits on the loading fallback:
    // the fragment names nothing until the page renders.
    function LinkToLatePage() {
      const navigate = useNavigate();
      return (
        <>
          <ScrollToTop />
          <main />
          <button onClick={() => navigate('/contact#send-a-message')}>Discuss a project</button>
        </>
      );
    }
    const arrive = async () => {
      const heading = document.createElement('h2');
      heading.id = 'send-a-message';
      await act(async () => {
        document.body.appendChild(heading);
        // MutationObserver callbacks are microtasks.
        await Promise.resolve();
      });
      return heading;
    };
    let late: HTMLElement | undefined;
    afterEach(() => late?.remove());

    it('starts at the top, then lands and focuses the target once it is rendered', async () => {
      render(
        <MemoryRouter initialEntries={firstVisit('/')}>
          <LinkToLatePage />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByText('Discuss a project'));
      expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 0, left: 0, behavior: 'instant' });
      expect(document.activeElement).toBe(document.querySelector('main'));

      late = await arrive();

      expect(scrollIntoView.mock.contexts.at(-1)).toBe(late);
      expect(document.activeElement).toBe(late);
    });

    it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])(
      'leaves the page alone if the visitor has taken over (%s)',
      async (type) => {
        render(
          <MemoryRouter initialEntries={firstVisit('/')}>
            <LinkToLatePage />
          </MemoryRouter>,
        );
        fireEvent.click(screen.getByText('Discuss a project'));
        // The navigation's own settling pass runs on the next frame. No
        // visitor acts inside that frame, so the input comes after it.
        await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
        fireEvent(window, new Event(type));

        late = await arrive();

        expect(scrollIntoView).not.toHaveBeenCalled();
        expect(document.activeElement).not.toBe(late);
      },
    );

    it('does not pull focus back from where the visitor moved it', async () => {
      render(
        <MemoryRouter initialEntries={firstVisit('/')}>
          <LinkToLatePage />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByText('Discuss a project'));
      // Focus moved without a key or pointer event this hook hears, as a
      // script or assistive technology moves it.
      screen.getByText('Discuss a project').focus();

      late = await arrive();

      expect(scrollIntoView.mock.contexts.at(-1)).toBe(late);
      expect(document.activeElement).toBe(screen.getByText('Discuss a project'));
    });

    it('stops waiting when the visitor navigates on', async () => {
      function TwoLinks() {
        const navigate = useNavigate();
        return (
          <>
            <ScrollToTop />
            <button onClick={() => navigate('/contact#send-a-message')}>Discuss a project</button>
            <button onClick={() => navigate('/blog')}>Blog</button>
          </>
        );
      }
      render(
        <MemoryRouter initialEntries={firstVisit('/')}>
          <TwoLinks />
        </MemoryRouter>,
      );
      fireEvent.click(screen.getByText('Discuss a project'));
      fireEvent.click(screen.getByText('Blog'));

      late = await arrive();

      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('gives up after its budget, so a late id cannot move a page the visitor is reading', async () => {
      vi.useFakeTimers();
      try {
        render(
          <MemoryRouter initialEntries={firstVisit('/')}>
            <LinkToLatePage />
          </MemoryRouter>,
        );
        fireEvent.click(screen.getByText('Discuss a project'));
        act(() => {
          vi.advanceTimersByTime(8000);
        });
      } finally {
        vi.useRealTimers();
      }

      late = await arrive();

      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('does not wait on the first load, which keeps the place the browser gave it', async () => {
      render(
        <MemoryRouter initialEntries={firstVisit('/contact#send-a-message')}>
          <ScrollToTop />
        </MemoryRouter>,
      );

      late = await arrive();

      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(window.scrollTo).not.toHaveBeenCalled();
    });
  });

  it('restores a remembered position on back, ahead of the fragment', () => {
    function History() {
      const navigate = useNavigate();
      return (
        <>
          <ScrollToTop />
          <button onClick={() => navigate('/blog')}>Next</button>
          <button onClick={() => navigate(-1)}>Back</button>
        </>
      );
    }
    render(
      <MemoryRouter initialEntries={firstVisit('/about#boston')}>
        <History />
      </MemoryRouter>,
    );
    setScrollY(2400);
    fireEvent.scroll(window);
    fireEvent.click(screen.getByText('Next'));
    scrollIntoView.mockClear();

    fireEvent.click(screen.getByText('Back'));

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 2400, left: 0, behavior: 'instant' });
    setScrollY(0);
  });
});

describe('ScrollToTop when Lenis arrives after a navigation', () => {
  it('neither scrolls nor moves focus again when only the Lenis instance changes', () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const lenis = { scrollTo: vi.fn(), resize: vi.fn() } as unknown as Lenis;
    function Navigate() {
      const navigate = useNavigate();
      return (
        <>
          <ScrollToTop />
          <button onClick={() => navigate('/about')}>Next</button>
          <main>
            <a href="#later">Later</a>
          </main>
        </>
      );
    }
    function Tree({ instance }: { instance: Lenis | null }) {
      return (
        <LenisContext.Provider value={{ lenis: instance, scrollTo: () => {} }}>
          <MemoryRouter initialEntries={firstVisit('/links')}>
            <Navigate />
          </MemoryRouter>
        </LenisContext.Provider>
      );
    }
    const { rerender } = render(<Tree instance={null} />);

    // A PUSH before the lazy Lenis chunk has loaded.
    fireEvent.click(screen.getByText('Next'));
    // The visitor moves on: tabs into the page.
    const later = screen.getByText('Later');
    later.focus();
    vi.mocked(window.scrollTo).mockClear();

    rerender(<Tree instance={lenis} />);

    expect(lenis.scrollTo).not.toHaveBeenCalled();
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(later);
  });
});

describe('ScrollToTop when a fragment is added to the page already open', () => {
  // The real router and the real History API: the bug was in what React Router
  // makes of the entry a browser adds for a fragment. Each test loads the module
  // afresh, because the positions it remembers outlive a render and the
  // document's first entry always has the key "default".
  let target: HTMLElement;
  let scrollIntoView: ReturnType<typeof vi.fn>;
  let Fresh: typeof ScrollToTop;

  beforeEach(async () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    vi.mocked(window.scrollTo).mockClear();
    target = document.createElement('h2');
    target.id = 'send-a-message';
    document.body.appendChild(target);
    scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView as unknown as Element['scrollIntoView'];
    vi.resetModules();
    ({ default: Fresh } = await import('./ScrollToTop'));
  });

  afterEach(() => {
    target.remove();
    delete (Element.prototype as Partial<Element>).scrollIntoView;
    setScrollY(0);
  });

  function Page() {
    const navigate = useNavigate();
    return (
      <>
        <Fresh />
        <main />
        <button onClick={() => navigate('/blog')}>Blog</button>
      </>
    );
  }

  /** A document opened at `path`: its first entry carries no state, as in a browser. */
  const openPage = (path: string) => {
    window.history.pushState(null, '', path);
    return render(
      <BrowserRouter>
        <Page />
      </BrowserRouter>,
    );
  };

  const scrollPageTo = (top: number) => {
    setScrollY(top);
    fireEvent.scroll(window);
  };

  /**
   * What a browser does with a fragment this app's click handler did not take
   * (typed into the address bar, set by a script, an agent's goto): a new entry
   * with no state, `popstate`, and its own jump to the target, which Chromium
   * makes before React has committed the new location.
   */
  const browserFragmentNavigation = (hash: string, jumpsTo?: number) =>
    act(() => {
      window.history.pushState(null, '', hash);
      window.dispatchEvent(new PopStateEvent('popstate', { state: null }));
      if (jumpsTo !== undefined) scrollPageTo(jumpsTo);
    });

  /** Back (-1) or Forward (1), with the scroll the browser restores by itself before React commits. */
  const traverse = (delta: number, browserRestoresTo?: number) =>
    act(async () => {
      const popped = new Promise<void>((resolve) => {
        window.addEventListener(
          'popstate',
          () => {
            if (browserRestoresTo !== undefined) scrollPageTo(browserRestoresTo);
            resolve();
          },
          { once: true },
        );
      });
      window.history.go(delta);
      await popped;
    });

  const nextFrame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
  const lastScrollTop = () => (vi.mocked(window.scrollTo).mock.lastCall?.[0] as ScrollToOptions | undefined)?.top;

  it('lands and focuses the target, instead of restoring the first entry’s position', async () => {
    openPage('/contact');
    scrollPageTo(300);

    await browserFragmentNavigation('#send-a-message', 857);
    await nextFrame();

    expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'instant' });
    expect(scrollIntoView.mock.contexts.every((context) => context === target)).toBe(true);
    // The bug: the page was scrolled back to where the first entry had been.
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target);
    expect(target).toHaveAttribute('tabindex', '-1');
  });

  it('lands it through Lenis when Lenis runs', async () => {
    const { LenisContext: FreshContext } = await import('../hooks/useLenis');
    const lenis = { scrollTo: vi.fn(), resize: vi.fn() } as unknown as Lenis;
    window.history.pushState(null, '', '/contact');
    render(
      <FreshContext.Provider value={{ lenis, scrollTo: () => {} }}>
        <BrowserRouter>
          <Page />
        </BrowserRouter>
      </FreshContext.Provider>,
    );
    vi.mocked(lenis.scrollTo).mockClear();

    await browserFragmentNavigation('#send-a-message');

    expect(lenis.scrollTo).toHaveBeenCalledWith(target, { immediate: true });
    expect(lenis.scrollTo).not.toHaveBeenCalledWith(0, expect.anything());
  });

  it('gives the browser’s entry a key of its own, and leaves the first entry’s alone', async () => {
    openPage('/contact');
    expect((window.history.state as { key?: string }).key).toBeUndefined();

    await browserFragmentNavigation('#send-a-message');

    // `idx: null` is what React Router assumes for an entry without state.
    expect(window.history.state).toEqual({ idx: null, key: expect.stringMatching(/^[a-z0-9]+$/) });
  });

  it('returns to where the visitor was on Back, not to where the browser jumped', async () => {
    openPage('/contact');
    scrollPageTo(300);
    await browserFragmentNavigation('#send-a-message', 857);
    scrollIntoView.mockClear();

    await traverse(-1);

    expect(lastScrollTop()).toBe(300);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('restores the fragment entry’s own position on Forward, not its target again', async () => {
    openPage('/contact');
    scrollPageTo(300);
    await browserFragmentNavigation('#send-a-message', 857);
    scrollPageTo(1000);
    await traverse(-1);
    scrollIntoView.mockClear();
    const focused = document.activeElement;

    await traverse(1);

    expect(lastScrollTop()).toBe(1000);
    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(focused);
  });

  it('moves nothing for a fragment that names nothing, then lands it if it is rendered', async () => {
    openPage('/contact');
    scrollPageTo(300);

    await browserFragmentNavigation('#later');
    await nextFrame();

    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();

    const late = document.createElement('h2');
    late.id = 'later';
    await act(async () => {
      document.body.appendChild(late);
      await Promise.resolve();
    });
    try {
      expect(scrollIntoView.mock.contexts.at(-1)).toBe(late);
    } finally {
      late.remove();
    }
  });

  it('goes to the top when the fragment is emptied, and back to the place on Back', async () => {
    openPage('/contact');
    await browserFragmentNavigation('#send-a-message', 857);
    scrollIntoView.mockClear();

    await browserFragmentNavigation('#');

    expect(lastScrollTop()).toBe(0);
    expect(scrollIntoView).not.toHaveBeenCalled();

    await traverse(-1);

    expect(lastScrollTop()).toBe(857);
  });

  it('leaves the same fragment again to the browser', async () => {
    openPage('/contact');
    await browserFragmentNavigation('#send-a-message', 857);
    await nextFrame();
    scrollPageTo(1200);
    vi.mocked(window.scrollTo).mockClear();
    scrollIntoView.mockClear();
    const state = window.history.state;

    // Chromium does nothing at all; a browser that fires `popstate` for it
    // keeps the entry and its state.
    await act(() => {
      window.dispatchEvent(new PopStateEvent('popstate', { state }));
    });
    await nextFrame();

    expect(window.history.state).toEqual(state);
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('stays out of an in-page link the app handles by rewriting the entry', async () => {
    openPage('/contact');
    scrollPageTo(300);
    const state = window.history.state;

    // useLenisInstance scrolls, then writes the hash without a new entry.
    window.history.replaceState(window.history.state, '', '#send-a-message');
    scrollPageTo(900);
    await nextFrame();

    expect(window.history.state).toEqual(state);
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();

    // A visit to another page and Back restores the place, ahead of the fragment.
    fireEvent.click(screen.getByText('Blog'));
    await traverse(-1);

    expect(lastScrollTop()).toBe(900);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('keeps the first load where the browser put it', async () => {
    setScrollY(500);
    openPage('/contact');
    await nextFrame();

    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('does not remember the browser’s own restoration for the page being left', async () => {
    openPage('/contact');
    scrollPageTo(700);
    fireEvent.click(screen.getByText('Blog'));
    scrollPageTo(200);

    // Back: the browser restores /contact's 700 while /blog is still the committed page.
    await traverse(-1, 700);
    expect(lastScrollTop()).toBe(700);

    await traverse(1);

    expect(lastScrollTop()).toBe(200);
  });

  describe('while the landed target is still being revealed', () => {
    // An episode row rises 1.5rem as it comes into view: measured low, it would
    // rest that far above the anchor line.
    let transitions: object[];
    const inTransition = (element: Element) => ({
      transitionProperty: 'translate',
      playState: 'running',
      effect: { target: element },
    });

    beforeEach(() => {
      transitions = [];
      Object.defineProperty(document, 'getAnimations', { configurable: true, value: () => transitions });
    });
    afterEach(() => {
      delete (document as Partial<Document>).getAnimations;
    });

    it('lands it again every frame its transition runs, and once more when it ends', async () => {
      openPage('/podcast');
      await browserFragmentNavigation('#send-a-message');
      await nextFrame();
      scrollIntoView.mockClear();

      // Nothing around the target moves: it is landed once and left alone.
      await nextFrame();
      expect(scrollIntoView).not.toHaveBeenCalled();

      transitions = [inTransition(document.body)];
      await nextFrame();
      await nextFrame();
      expect(scrollIntoView.mock.calls.length).toBeGreaterThanOrEqual(2);

      transitions = [];
      scrollIntoView.mockClear();
      await nextFrame();
      await nextFrame();
      await nextFrame();
      expect(scrollIntoView).toHaveBeenCalledTimes(1);
    });

    it('ignores a transition on an element the target is not inside', async () => {
      const elsewhere = document.createElement('div');
      document.body.appendChild(elsewhere);
      try {
        openPage('/podcast');
        await browserFragmentNavigation('#send-a-message');
        await nextFrame();
        scrollIntoView.mockClear();

        transitions = [inTransition(elsewhere)];
        await nextFrame();
        await nextFrame();

        expect(scrollIntoView).not.toHaveBeenCalled();
      } finally {
        elsewhere.remove();
      }
    });

    it.each(['wheel', 'touchstart', 'pointerdown', 'keydown'])(
      'lets go when the visitor takes over (%s)',
      async (type) => {
        openPage('/podcast');
        await browserFragmentNavigation('#send-a-message');
        await nextFrame();
        transitions = [inTransition(target)];
        await nextFrame();
        scrollIntoView.mockClear();

        fireEvent(window, new Event(type));
        await nextFrame();
        await nextFrame();

        expect(scrollIntoView).not.toHaveBeenCalled();
      },
    );

    it('lets go when something else has scrolled the page (a dragged scrollbar, a script)', async () => {
      openPage('/podcast');
      await browserFragmentNavigation('#send-a-message');
      await nextFrame();
      transitions = [inTransition(target)];
      await nextFrame();
      scrollIntoView.mockClear();

      setScrollY(400);
      await nextFrame();
      await nextFrame();

      expect(scrollIntoView).not.toHaveBeenCalled();
    });
  });
});
