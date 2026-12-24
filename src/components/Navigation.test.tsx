import { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router-dom';
import type Lenis from 'lenis';
import Navigation from './Navigation';
import { LenisContext } from '../hooks/useLenis';
import { NAVIGATION_CONFIG } from '../routes';

vi.mock('../utils/routeManifest', () => ({ prefetchRoute: vi.fn() }));

const transitionSpy = vi.fn();
vi.mock('../hooks/useViewTransitionNavigate', () => ({
  useViewTransitionNavigate: () => transitionSpy,
}));

const DESKTOP_QUERY = '(min-width: 64rem)';
const originalMatchMedia = window.matchMedia;

/** A matchMedia whose desktop query can be flipped, notifying its listeners. */
function stubViewport() {
  let desktop = false;
  const listeners = new Set<() => void>();
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    get matches() {
      return query === DESKTOP_QUERY && desktop;
    },
    addEventListener: (_: string, fn: () => void) => {
      listeners.add(fn);
    },
    removeEventListener: (_: string, fn: () => void) => {
      listeners.delete(fn);
    },
  })) as unknown as typeof window.matchMedia;
  return {
    setDesktop(value: boolean) {
      desktop = value;
      act(() => listeners.forEach((fn) => fn()));
    },
  };
}

/** The router's navigate, for a navigation the nav itself did not start (back/forward). */
const probe: { navigate: NavigateFunction | null } = { navigate: null };
const NavigateProbe = () => {
  const navigate = useNavigate();
  useEffect(() => {
    probe.navigate = navigate;
  }, [navigate]);
  return null;
};
const navigateTo = (path: string) => act(() => probe.navigate!(path));

const lenis = { stop: vi.fn(), start: vi.fn() };

/** The nav with the page regions it makes inert, as App.tsx lays them out. */
const renderNav = (path = '/about') =>
  render(
    <LenisContext.Provider value={{ lenis: lenis as unknown as Lenis, scrollTo: vi.fn() }}>
      <MemoryRouter initialEntries={[path]}>
        <NavigateProbe />
        <Navigation />
        <main id="main-content">
          <a href="#x">Page link</a>
        </main>
        <footer data-vt-persist="footer">
          <a href="#y">Footer link</a>
        </footer>
        <aside aria-label="Chat with Alti">
          <div data-vt-persist="chat-widget">
            <button type="button">Open chat</button>
          </div>
        </aside>
      </MemoryRouter>
    </LenisContext.Provider>,
  );

const menuButton = () => screen.getByRole('button', { name: /(open|close) menu/i });
const openMenu = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Open menu' }));
  // useFocusTrap places focus on a 10ms timer.
  act(() => vi.advanceTimersByTime(20));
};
const sheet = () => document.getElementById('mobile-menu');

beforeEach(() => {
  vi.useFakeTimers();
  lenis.stop.mockClear();
  lenis.start.mockClear();
  transitionSpy.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
  window.matchMedia = originalMatchMedia;
});

describe('Navigation: mobile sheet', () => {
  it('ties the menu button to the sheet with aria-controls and aria-expanded', () => {
    renderNav();
    expect(menuButton()).toHaveAttribute('aria-controls', 'mobile-menu');
    expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    expect(sheet()).toBeNull();

    openMenu();
    expect(sheet()).not.toBeNull();
    expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
    expect(menuButton()).toHaveAccessibleName('Close menu');
    // Focus stays on the button (now "Close menu"); Tab continues into the sheet.
    expect(menuButton()).toHaveFocus();
  });

  it('wraps Tab from the last sheet link to the start of the bar, and Shift+Tab back', () => {
    renderNav();
    openMenu();
    const links = within(sheet()!).getAllByRole('link');
    const last = links[links.length - 1];
    const wordmark = screen.getByRole('link', { name: 'Christian Perez thechrisgrey, home' });

    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(wordmark).toHaveFocus();

    fireEvent.keyDown(wordmark, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });

  it('does not trap Tab while the sheet is closed', () => {
    renderNav();
    const wordmark = screen.getByRole('link', { name: 'Christian Perez thechrisgrey, home' });
    wordmark.focus();
    const event = fireEvent.keyDown(wordmark, { key: 'Tab', shiftKey: true });
    // Not prevented: the browser moves focus out of the nav as usual.
    expect(event).toBe(true);
    expect(wordmark).toHaveFocus();
  });

  it('closes on Escape and returns focus to the menu button', () => {
    renderNav();
    openMenu();
    const link = within(sheet()!).getAllByRole('link')[2];
    link.focus();

    fireEvent.keyDown(link, { key: 'Escape' });
    expect(sheet()).toBeNull();
    expect(menuButton()).toHaveAccessibleName('Open menu');
    expect(menuButton()).toHaveFocus();
  });

  it('closes on Escape even when focus is on the page body', () => {
    renderNav();
    openMenu();
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(sheet()).toBeNull();
    expect(menuButton()).toHaveFocus();
  });

  it('makes <main> and the footer inert and stops Lenis while open, and undoes both on close', () => {
    renderNav();
    const main = document.getElementById('main-content')!;
    const footer = document.querySelector('footer')!;
    expect(main).not.toHaveAttribute('inert');

    openMenu();
    expect(main).toHaveAttribute('inert');
    expect(footer).toHaveAttribute('inert');
    expect(lenis.stop).toHaveBeenCalledTimes(1);

    fireEvent.click(menuButton());
    expect(main).not.toHaveAttribute('inert');
    expect(footer).not.toHaveAttribute('inert');
    expect(lenis.start).toHaveBeenCalledTimes(1);
  });

  it('makes the chat launcher inert while open, since it sits outside <main> and the footer', () => {
    renderNav();
    // The whole landmark goes inert, so no empty "Chat with Alti" landmark is
    // left in the accessibility tree beside the sheet.
    const landmark = screen.getByRole('complementary', { name: 'Chat with Alti' });
    expect(landmark).not.toHaveAttribute('inert');

    openMenu();
    expect(landmark).toHaveAttribute('inert');

    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(landmark).not.toHaveAttribute('inert');
  });

  it('sizes the sheet to the viewport below the bar, not to its links', () => {
    renderNav();
    openMenu();
    expect(sheet()!.className).toContain('h-[calc(100dvh-var(--nav-height)-var(--consent-bottom,0px))]');
    expect(sheet()!.className).not.toContain('max-h-');
  });

  it('closes when a sheet link is followed, releasing the page before it navigates', () => {
    renderNav();
    openMenu();
    fireEvent.click(within(sheet()!).getByRole('link', { name: 'Blog' }));
    expect(sheet()).toBeNull();
    expect(document.getElementById('main-content')).not.toHaveAttribute('inert');
    expect(transitionSpy).toHaveBeenCalledWith('/blog');
  });

  it('closes when the location changes under it (back/forward)', () => {
    renderNav();
    openMenu();
    navigateTo('/blog');
    expect(sheet()).toBeNull();
    expect(document.getElementById('main-content')).not.toHaveAttribute('inert');
    expect(lenis.start).toHaveBeenCalledTimes(1);
  });

  it('closes when the viewport widens to the desktop bar, so the page is never left inert', () => {
    const viewport = stubViewport();
    renderNav();
    openMenu();
    viewport.setDesktop(true);
    expect(sheet()).toBeNull();
    expect(document.getElementById('main-content')).not.toHaveAttribute('inert');

    // Narrowing again does not bring back a sheet nobody reopened.
    viewport.setDesktop(false);
    expect(sheet()).toBeNull();
  });

  it('lists every top-level entry, QDEV INC as an outbound link, then the About entries with badges', () => {
    renderNav();
    openMenu();
    const scope = within(sheet()!);
    const qdev = scope.getByRole('link', { name: /^QDEV INC ?\(opens in a new tab\)$/ });
    expect(qdev).toHaveAttribute('href', 'https://quantumdev.io');
    expect(qdev).toHaveAttribute('target', '_blank');
    expect(qdev).toHaveAttribute('rel', 'noopener noreferrer');
    expect(scope.getByRole('link', { name: 'Podcast' })).toHaveAttribute('href', '/podcast');
    expect(scope.getByRole('link', { name: 'thechrisgrey Blueprint (coming soon)' })).toHaveTextContent('Soon');
    expect(scope.getAllByRole('link')).toHaveLength(
      NAVIGATION_CONFIG.mainNav.length + NAVIGATION_CONFIG.aboutDropdown.length,
    );
  });

  it('marks the current page with aria-current in the sheet', () => {
    renderNav('/about');
    openMenu();
    const scope = within(sheet()!);
    expect(scope.getByRole('link', { name: /Personal Biography/ })).toHaveAttribute('aria-current', 'page');
    expect(scope.getByRole('link', { name: 'Blog' })).not.toHaveAttribute('aria-current');
  });
});

describe('Navigation: contrast over a red hero', () => {
  /** The sheet's About links that are not the current page. */
  const restingAboutLinks = () =>
    NAVIGATION_CONFIG.aboutDropdown
      .map((item) => sheet()!.querySelector(`a[href="${item.path}"]`)!)
      .filter((link) => !link.hasAttribute('aria-current'));

  it('sets the sheet’s About links in full ink over the red hero (85% ink is 3.72:1 there)', () => {
    renderNav('/');
    openMenu();
    const links = restingAboutLinks();
    expect(links).toHaveLength(NAVIGATION_CONFIG.aboutDropdown.length);
    for (const link of links) expect(link.className).not.toMatch(/text-ink\/\d/);
  });

  it('keeps them at 85% on a page without a red hero', () => {
    renderNav('/aws');
    openMenu();
    const links = restingAboutLinks();
    expect(links).toHaveLength(NAVIGATION_CONFIG.aboutDropdown.length - 1);
    for (const link of links) expect(link.className).toContain('text-ink/85');
  });
});

describe('Navigation: data-live, which ends the pre-hydration bar rule in index.css', () => {
  const bar = () => document.querySelector('nav[data-vt-persist="navigation"]');

  it('is absent from the server markup and set once React tracks the scroll', () => {
    const app = (
      <MemoryRouter initialEntries={['/about']}>
        <Navigation />
      </MemoryRouter>
    );
    const container = document.createElement('div');
    container.innerHTML = renderToString(app);
    document.body.appendChild(container);
    expect(bar()).not.toHaveAttribute('data-live');

    render(app, { container, hydrate: true });
    expect(bar()).toHaveAttribute('data-live');
  });

  it('is never set in the prerender crawl, which saves some pages from the client render', () => {
    const flagged = window as unknown as { __PRERENDER__?: boolean };
    flagged.__PRERENDER__ = true;
    try {
      renderNav('/about');
      expect(bar()).not.toHaveAttribute('data-live');
    } finally {
      delete flagged.__PRERENDER__;
    }
  });
});

describe('Navigation: wordmark', () => {
  it('has a name that contains its visible text, so voice control finds it (WCAG 2.5.3)', () => {
    // Asserted here, not through axe: its label-content-name-mismatch rule
    // needs a canvas and is always "incomplete" in jsdom.
    renderNav('/about');
    const wordmark = screen.getByRole('link', { name: 'Christian Perez thechrisgrey, home' });
    expect(wordmark.textContent).toBe('CHRISTIAN PEREZ thechrisgrey');
    expect(wordmark.getAttribute('aria-label')!.toLowerCase()).toContain(wordmark.textContent!.toLowerCase());
  });
});

describe('Navigation: desktop bar and About menu', () => {
  const aboutButton = () => screen.getByRole('button', { name: 'About menu' });
  const menuItem = (name: RegExp) => within(screen.getByRole('menu')).getByRole('menuitem', { name });

  it('marks the current top-level page with aria-current', () => {
    renderNav('/blog');
    const bar = screen.getAllByRole('link', { name: 'Blog' });
    expect(bar[0]).toHaveAttribute('aria-current', 'page');
    expect(screen.getAllByRole('link', { name: 'Podcast' })[0]).not.toHaveAttribute('aria-current');
  });

  it('opened with the mouse, leaves focus on the button and paints no item as current', () => {
    renderNav('/blog');
    aboutButton().focus();
    fireEvent.click(aboutButton(), { detail: 1 });
    act(() => vi.advanceTimersByTime(20));

    expect(aboutButton()).toHaveFocus();
    const first = menuItem(/Personal Biography/);
    expect(first).not.toHaveAttribute('aria-current');
    expect(first.className).not.toMatch(/(^|\s)bg-accent(\s|$)/);
    // ArrowDown then starts at the first item.
    fireEvent.keyDown(aboutButton(), { key: 'ArrowDown' });
    expect(first).toHaveFocus();
  });

  it('opened from the keyboard (Enter/Space, a click with detail 0), focuses the first item', () => {
    renderNav('/blog');
    aboutButton().focus();
    fireEvent.click(aboutButton(), { detail: 0 });
    const first = menuItem(/Personal Biography/);
    expect(first).toHaveFocus();
    // Focus is shown by the focus ring and a faint wash, never the current-page fill.
    expect(first.className).not.toMatch(/(^|\s)bg-accent(\s|$)/);
    expect(first.className).toContain('focus-visible:bg-ink/10');
  });

  it('fills and marks only the current page', () => {
    renderNav('/claude');
    fireEvent.click(aboutButton(), { detail: 1 });
    const current = menuItem(/Claude/);
    expect(current).toHaveAttribute('aria-current', 'page');
    expect(current.className).toMatch(/(^|\s)bg-accent(\s|$)/);
    expect(menuItem(/Altivum Inc/)).not.toHaveAttribute('aria-current');
  });

  it('shows the Soon badge on Blueprint, and no longer lists the podcast under About', () => {
    renderNav('/blog');
    fireEvent.click(aboutButton(), { detail: 1 });
    expect(menuItem(/thechrisgrey Blueprint/)).toHaveAccessibleName('thechrisgrey Blueprint (coming soon)');
    expect(within(screen.getByRole('menu')).queryByRole('menuitem', { name: /Podcast/ })).toBeNull();
    expect(within(screen.getByRole('menu')).getAllByRole('menuitem')).toHaveLength(
      NAVIGATION_CONFIG.aboutDropdown.length,
    );
  });

  it('has QDEV INC in the bar as an outbound link that opens in a new tab', () => {
    renderNav('/blog');
    const [qdev] = screen.getAllByRole('link', { name: /^QDEV INC ?\(opens in a new tab\)$/ });
    expect(qdev).toHaveAttribute('href', 'https://quantumdev.io');
    expect(qdev).toHaveAttribute('target', '_blank');
  });
});
