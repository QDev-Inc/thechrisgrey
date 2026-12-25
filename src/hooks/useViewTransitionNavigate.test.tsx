import { describe, it, expect, vi, beforeEach, afterEach, type Mock } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { HOME_CONTEXT, ROUTES_BY_PATH } from '../routes';
import {
  COMMIT_BUDGET_MS,
  PRELOAD_BUDGET_MS,
  useRouteCommitSignal,
  useViewTransitionNavigate,
} from './useViewTransitionNavigate';

const { preloadPage } = vi.hoisted(() => ({ preloadPage: vi.fn() }));
vi.mock('../utils/lazyPage', () => ({ preloadPage }));

type UpdateCallback = () => Promise<void> | void;
type DocumentWithVT = { startViewTransition?: (callback: UpdateCallback) => unknown };
const doc = document as unknown as DocumentWithVT;

/** Captures the update callbacks instead of running them, as the browser does a frame later. */
let callbacks: UpdateCallback[];
let startViewTransition: Mock<(callback: UpdateCallback) => void>;

const location = { current: '' };
/** The router's own navigate, standing in for a plain link or a redirect. */
const plainNavigate: { current: NavigateFunction | null } = { current: null };

/** Renders the hook under a router whose root calls useRouteCommitSignal, as App does. */
function renderNavigate() {
  function Root({ children }: { children: React.ReactNode }) {
    useRouteCommitSignal();
    const { pathname, search } = useLocation();
    location.current = pathname + search;
    plainNavigate.current = useNavigate();
    return <>{children}</>;
  }
  return renderHook(() => useViewTransitionNavigate(), {
    wrapper: ({ children }) => (
      <MemoryRouter initialEntries={['/']}>
        <Root>{children}</Root>
      </MemoryRouter>
    ),
  });
}

function mockReducedMotion(reduce: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
    matches: reduce && query === '(prefers-reduced-motion: reduce)',
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
}

/** Lets pending promise callbacks run. */
const flush = () => act(async () => {});

describe('useViewTransitionNavigate', () => {
  beforeEach(() => {
    preloadPage.mockReset();
    preloadPage.mockResolvedValue(undefined);
    mockReducedMotion(false);
    callbacks = [];
    startViewTransition = vi.fn((callback: UpdateCallback) => {
      callbacks.push(callback);
    });
    doc.startViewTransition = startViewTransition;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    delete doc.startViewTransition;
  });

  it('navigates directly when startViewTransition is not supported', () => {
    delete doc.startViewTransition;
    const { result } = renderNavigate();
    act(() => result.current('/about'));
    expect(location.current).toBe('/about');
    expect(preloadPage).not.toHaveBeenCalled();
  });

  it('navigates directly when prefers-reduced-motion is active', () => {
    mockReducedMotion(true);
    const { result } = renderNavigate();
    act(() => result.current('/about'));
    expect(location.current).toBe('/about');
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it('loads the target page before starting the transition, so the browser snapshots the page and not the fallback', async () => {
    let finishLoading!: () => void;
    preloadPage.mockReturnValue(new Promise<void>((resolve) => (finishLoading = resolve)));
    const { result } = renderNavigate();

    act(() => result.current('/blog/some-post?ref=home'));
    await flush();
    expect(preloadPage).toHaveBeenCalledWith(ROUTES_BY_PATH.get('/blog/:slug')!.importer);
    expect(startViewTransition).not.toHaveBeenCalled();

    await act(async () => finishLoading());
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it(`starts the transition anyway after ${PRELOAD_BUDGET_MS}ms`, async () => {
    vi.useFakeTimers();
    preloadPage.mockReturnValue(new Promise<void>(() => {}));
    const { result } = renderNavigate();

    act(() => result.current('/podcast'));
    await act(async () => vi.advanceTimersByTime(PRELOAD_BUDGET_MS - 1));
    expect(startViewTransition).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1));
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('still navigates when the page chunk fails to load', async () => {
    preloadPage.mockRejectedValue(new Error('chunk failed'));
    const { result } = renderNavigate();
    act(() => result.current('/contact'));
    await flush();
    act(() => void callbacks[0]());
    expect(location.current).toBe('/contact');
  });

  it('loads Home the same way: it is a lazy page too', async () => {
    let finishLoading!: () => void;
    preloadPage.mockReturnValue(new Promise<void>((resolve) => (finishLoading = resolve)));
    const { result } = renderNavigate();

    act(() => result.current('/'));
    await flush();
    expect(preloadPage).toHaveBeenCalledWith(HOME_CONTEXT.importer);
    expect(startViewTransition).not.toHaveBeenCalled();

    await act(async () => finishLoading());
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('starts at once for a target on the current page, which needs no chunk', async () => {
    const { result } = renderNavigate();
    act(() => result.current('?series=selection'));
    await flush();
    expect(preloadPage).not.toHaveBeenCalled();
    expect(startViewTransition).toHaveBeenCalledTimes(1);
  });

  it('holds the transition until the new route has committed', async () => {
    vi.useFakeTimers();
    const { result } = renderNavigate();
    act(() => result.current('/about'));
    await flush();

    let update!: Promise<void> | void;
    act(() => {
      update = callbacks[0]();
    });
    expect(update).toBeInstanceOf(Promise);
    // No timer has advanced: the commit, not the budget, settled it.
    let settled = false;
    void (update as Promise<void>).then(() => (settled = true));
    await flush();
    expect(settled).toBe(true);
    expect(location.current).toBe('/about');
  });

  it(`releases the transition after ${COMMIT_BUDGET_MS}ms if nothing signals a commit`, async () => {
    vi.useFakeTimers();
    // No useRouteCommitSignal in this tree, so only the budget can settle it.
    const { result } = renderHook(() => useViewTransitionNavigate(), {
      wrapper: ({ children }) => <MemoryRouter>{children}</MemoryRouter>,
    });
    act(() => result.current('/about'));
    await flush();

    let settled = false;
    act(() => {
      void (callbacks[0]() as Promise<void>).then(() => (settled = true));
    });
    await act(async () => vi.advanceTimersByTime(COMMIT_BUDGET_MS - 1));
    expect(settled).toBe(false);
    await act(async () => vi.advanceTimersByTime(1));
    expect(settled).toBe(true);
  });

  it('lets the later of two quick clicks win', async () => {
    const loads: Array<() => void> = [];
    preloadPage.mockImplementation(() => new Promise<void>((resolve) => loads.push(resolve)));
    const { result } = renderNavigate();

    act(() => result.current('/about'));
    act(() => result.current('/links'));
    await flush();
    await act(async () => loads.forEach((resolve) => resolve()));

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    act(() => void callbacks[0]());
    expect(location.current).toBe('/links');
  });

  it('drops a captured transition when a later click arrived first', async () => {
    const { result } = renderNavigate();
    act(() => result.current('/about'));
    await flush();
    mockReducedMotion(true);
    act(() => result.current('/links'));

    act(() => void callbacks[0]());
    expect(location.current).toBe('/links');
  });

  describe('when the visitor goes somewhere else while a click waits for its page', () => {
    /** A click whose page chunk is still loading; resolve it with the returned function. */
    async function pendingClick(result: { current: (to: string) => void }, to: string) {
      let finishLoading!: () => void;
      preloadPage.mockReturnValue(new Promise<void>((resolve) => (finishLoading = resolve)));
      act(() => result.current(to));
      await flush();
      return async () => act(async () => finishLoading());
    }

    afterEach(() => {
      window.history.replaceState(null, '');
    });

    it('drops the click when another navigation committed meanwhile (a plain link, a redirect)', async () => {
      const { result } = renderNavigate();
      const finishLoading = await pendingClick(result, '/about');

      act(() => plainNavigate.current!('/links'));
      expect(location.current).toBe('/links');
      await finishLoading();

      expect(startViewTransition).not.toHaveBeenCalled();
      expect(location.current).toBe('/links');
    });

    it('drops the click when the history entry changed before React committed it (a back press)', async () => {
      const { result } = renderNavigate();
      const finishLoading = await pendingClick(result, '/about');

      // BrowserRouter writes the new entry's key the moment the visitor goes
      // back; its commit can lag behind while the target page's chunk loads.
      window.history.replaceState({ usr: null, key: 'went-back', idx: 0 }, '');
      await finishLoading();

      expect(startViewTransition).not.toHaveBeenCalled();
      expect(location.current).toBe('/');
    });

    it('drops a captured transition when another navigation committed before its update ran', async () => {
      const { result } = renderNavigate();
      act(() => result.current('/about'));
      await flush();
      expect(startViewTransition).toHaveBeenCalledTimes(1);

      act(() => plainNavigate.current!('/links'));
      let update: Promise<void> | void;
      act(() => {
        update = callbacks[0]();
      });

      expect(update!).toBeUndefined();
      expect(location.current).toBe('/links');
    });

    it('still navigates when nothing else happened during the wait', async () => {
      const { result } = renderNavigate();
      const finishLoading = await pendingClick(result, '/about');
      await finishLoading();

      act(() => void callbacks[0]());
      expect(location.current).toBe('/about');
    });
  });

  it('returns a stable function reference', () => {
    const { result, rerender } = renderNavigate();
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
