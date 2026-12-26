import { StrictMode } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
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
