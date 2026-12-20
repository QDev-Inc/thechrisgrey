import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import type Lenis from 'lenis';
import ScrollToTop from './ScrollToTop';
import { LenisContext } from '../hooks/useLenis';

describe('ScrollToTop', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock window.scrollTo
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('should call window.scrollTo on initial render', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 0,
      left: 0,
      behavior: 'instant',
    });
  });

  it('should call window.scrollTo when pathname changes', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/page1']}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(window.scrollTo).toHaveBeenCalledTimes(1);

    unmount();

    // Re-render with a different path
    render(
      <MemoryRouter initialEntries={['/page2']}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(window.scrollTo).toHaveBeenCalledTimes(2);
  });

  it('should render nothing (return null)', () => {
    const { container } = render(
      <MemoryRouter>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(container.innerHTML).toBe('');
  });

  it('should scroll to top with instant behavior', () => {
    render(
      <MemoryRouter initialEntries={['/about']}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'instant' }));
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
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 700 });
  fireEvent.scroll(window);
  fireEvent.click(screen.getByText('Next'));
  fireEvent.click(screen.getByText('Back'));
  expect(scroll).toHaveBeenLastCalledWith({ top: 700, left: 0, behavior: 'instant' });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
});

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

  it('starts at the top when the fragment names nothing on the page', () => {
    render(
      <MemoryRouter initialEntries={firstVisit('/about#nowhere')}>
        <ScrollToTop />
      </MemoryRouter>,
    );

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, left: 0, behavior: 'instant' });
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
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 2400 });
    fireEvent.scroll(window);
    fireEvent.click(screen.getByText('Next'));
    scrollIntoView.mockClear();

    fireEvent.click(screen.getByText('Back'));

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(window.scrollTo).toHaveBeenLastCalledWith({ top: 2400, left: 0, behavior: 'instant' });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 });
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
