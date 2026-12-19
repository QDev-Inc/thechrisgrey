import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, Suspense, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { useHydrated } from './useHydrated';
import { useMediaQuery } from './useMediaQuery';
import { useMotionDisabled } from './useReducedMotion';
import { useSessionStorage } from './useSessionStorage';
import { lazyPage, preloadPage } from '../utils/lazyPage';

// These hooks exist so a visitor's first render matches the prerendered server
// markup. Each test renders on the "server" with react-dom/server, hydrates
// that markup in jsdom with the browser state set differently, and asserts
// React neither reported a mismatch nor replaced the server nodes.

let container: HTMLDivElement;
let root: Root | null = null;
let recoverable: unknown[] = [];

async function serverRenderThenHydrate(ui: () => ReactNode, browserState: () => void = () => {}) {
  container.innerHTML = renderToString(ui());
  const serverNode = container.firstElementChild;
  browserState();
  await act(async () => {
    root = hydrateRoot(container, ui(), { onRecoverableError: (error) => recoverable.push(error) });
  });
  return { serverNode };
}

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  recoverable = [];
  window.sessionStorage.clear();
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  vi.unstubAllGlobals();
  window.sessionStorage.clear();
});

describe('hydration-safe hooks', () => {
  it('useHydrated is false on the server and in the hydration render, then true', async () => {
    const seen: boolean[] = [];
    const Probe = () => {
      const hydrated = useHydrated();
      seen.push(hydrated);
      return <p>{hydrated ? 'client' : 'server'}</p>;
    };
    const { serverNode } = await serverRenderThenHydrate(() => <Probe />);

    expect(recoverable).toEqual([]);
    expect(container.firstElementChild).toBe(serverNode);
    expect(container.textContent).toBe('client');
    expect(seen[0]).toBe(false);
  });

  it('useMediaQuery hydrates with the server value, then switches to the real match', async () => {
    const Probe = () => <p className={useMediaQuery('(min-width: 768px)') ? 'desktop' : 'phone'}>layout</p>;
    const { serverNode } = await serverRenderThenHydrate(
      () => <Probe />,
      () => mockMatchMedia(true),
    );

    expect(recoverable).toEqual([]);
    expect(container.firstElementChild).toBe(serverNode);
    expect(container.firstElementChild?.className).toBe('desktop');
  });

  it('useMotionDisabled hydrates still, then reports the visitor allows motion', async () => {
    const Probe = () => <p>{useMotionDisabled() ? 'still' : 'moving'}</p>;
    const { serverNode } = await serverRenderThenHydrate(
      () => <Probe />,
      () => mockMatchMedia(false),
    );

    expect(recoverable).toEqual([]);
    expect(container.firstElementChild).toBe(serverNode);
    expect(container.textContent).toBe('moving');
  });

  it('useSessionStorage hydrates with the initial value, then restores the stored one without rewriting it', async () => {
    const Probe = () => {
      const [value] = useSessionStorage('hydration-test', 'initial');
      return <p>{value}</p>;
    };
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    const { serverNode } = await serverRenderThenHydrate(
      () => <Probe />,
      () => {
        window.sessionStorage.setItem('hydration-test', JSON.stringify('stored'));
        setItem.mockClear();
      },
    );

    expect(recoverable).toEqual([]);
    expect(container.firstElementChild).toBe(serverNode);
    expect(container.textContent).toBe('stored');
    expect(window.sessionStorage.getItem('hydration-test')).toBe(JSON.stringify('stored'));
    expect(setItem).not.toHaveBeenCalledWith('hydration-test', JSON.stringify('initial'));
  });
});

describe('lazyPage', () => {
  it('renders a preloaded page in the hydration pass instead of suspending', async () => {
    const Page = () => <h1>Page body</h1>;
    const importer = vi.fn(async () => ({ default: Page }));
    const LazyPage = lazyPage(importer);
    await preloadPage(importer);

    const ui = () => (
      <Suspense fallback={<p>Loading</p>}>
        <LazyPage />
      </Suspense>
    );
    const { serverNode } = await serverRenderThenHydrate(ui);

    expect(recoverable).toEqual([]);
    expect(container.firstElementChild).toBe(serverNode);
    expect(container.textContent).toBe('Page body');
    expect(importer).toHaveBeenCalledTimes(1);
  });

  it('loads on demand when the page was not preloaded', async () => {
    const Page = () => <h1>Later</h1>;
    const importer = vi.fn(async () => ({ default: Page }));
    const LazyPage = lazyPage(importer);

    await act(async () => {
      root = createRoot(container);
      root.render(
        <Suspense fallback={<p>Loading</p>}>
          <LazyPage />
        </Suspense>,
      );
    });

    expect(importer).toHaveBeenCalledTimes(1);
    expect(container.textContent).toBe('Later');
  });

  it('preloadPage imports a module once', async () => {
    const importer = vi.fn(async () => ({ default: () => null }));
    await preloadPage(importer);
    await preloadPage(importer);
    expect(importer).toHaveBeenCalledTimes(1);
  });
});
