import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConsentBanner, { CONSENT_REVEAL_DELAY_MS } from './ConsentBanner';
import { getConsent, setConsent, clearConsent } from '../utils/consent';

// Control PostHog config + capture the enable call without loading posthog-js.
const enablePostHog = vi.fn();
const disablePostHog = vi.fn();
let configured = true;
vi.mock('../utils/posthog', () => ({
  isPostHogConfigured: () => configured,
  enablePostHog: () => enablePostHog(),
  disablePostHog: () => disablePostHog(),
}));

const renderBanner = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <ConsentBanner />
    </MemoryRouter>,
  );

// The banner waits for the visitor's first scroll (any scroller) or a timeout.
// A viewport scroll is dispatched at the document, as browsers do.
const firstScroll = () => act(() => void fireEvent.scroll(document));
const renderRevealed = (path?: string) => {
  const result = renderBanner(path);
  firstScroll();
  return result;
};

const banner = () => screen.queryByRole('region', { name: /analytics consent/i });

// jsdom here provides only a partial localStorage; install a complete fresh mock
// per test so consent reads/writes are deterministic.
function installMockLocalStorage() {
  const store = new Map<string, string>();
  Object.defineProperty(window, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => void store.set(k, String(v)),
      removeItem: (k: string) => void store.delete(k),
      clear: () => store.clear(),
      key: (i: number) => [...store.keys()][i] ?? null,
      get length() {
        return store.size;
      },
    },
  });
}

describe('ConsentBanner', () => {
  beforeEach(() => {
    installMockLocalStorage();
    clearConsent();
    enablePostHog.mockClear();
    disablePostHog.mockClear();
    configured = true;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows when PostHog is configured and no choice has been made', () => {
    renderRevealed();
    expect(banner()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /accept/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /decline/i })).toBeInTheDocument();
  });

  it('stays hidden when PostHog is not configured', () => {
    configured = false;
    renderRevealed();
    expect(banner()).not.toBeInTheDocument();
  });

  it('stays hidden once a choice has already been made', () => {
    setConsent('denied');
    renderRevealed();
    expect(banner()).not.toBeInTheDocument();
  });

  it('Accept stores consent, enables PostHog, and dismisses the banner', () => {
    renderRevealed();
    fireEvent.click(screen.getByRole('button', { name: /accept/i }));
    expect(getConsent()).toBe('granted');
    expect(enablePostHog).toHaveBeenCalledTimes(1);
    expect(banner()).not.toBeInTheDocument();
  });

  it('Decline stores denial, does NOT enable PostHog, and dismisses the banner', () => {
    renderRevealed();
    fireEvent.click(screen.getByRole('button', { name: /decline/i }));
    expect(getConsent()).toBe('denied');
    expect(enablePostHog).not.toHaveBeenCalled();
    expect(disablePostHog).toHaveBeenCalledTimes(1);
    expect(banner()).not.toBeInTheDocument();
  });

  describe('timing', () => {
    // On a phone the hero's calls to action sit where the strip goes, so it is
    // not shown over the first screen the visitor sees.
    it('waits for the first scroll before asking', () => {
      renderBanner();
      expect(banner()).not.toBeInTheDocument();
      firstScroll();
      expect(banner()).toBeInTheDocument();
    });

    it('counts a scroll inside a nested scroller (the /chat transcript)', () => {
      renderBanner('/chat');
      const scroller = document.createElement('div');
      document.body.appendChild(scroller);
      act(() => void fireEvent.scroll(scroller));
      expect(banner()).toBeInTheDocument();
      scroller.remove();
    });

    it('asks anyway after a few seconds without a scroll', () => {
      vi.useFakeTimers();
      renderBanner();
      act(() => void vi.advanceTimersByTime(CONSENT_REVEAL_DELAY_MS - 1));
      expect(banner()).not.toBeInTheDocument();
      act(() => void vi.advanceTimersByTime(1));
      expect(banner()).toBeInTheDocument();
    });
  });

  describe('layout contract', () => {
    const rootStyle = () => document.documentElement.style;

    it('is a square strip with equal-weight buttons, no rounded corners or soft shadow', () => {
      renderRevealed();
      const region = banner()!;
      expect(region).toHaveClass('fixed', 'inset-x-0', 'bottom-0');
      for (const el of [region, ...Array.from(region.querySelectorAll('*'))]) {
        expect(el.getAttribute('class') ?? '').not.toMatch(/\brounded|shadow-\[/);
      }
    });

    it('publishes its height and pads the page so content can scroll clear of it', () => {
      renderRevealed('/about');
      expect(rootStyle().getPropertyValue('--consent-bottom')).toMatch(/px$/);
      expect(rootStyle().scrollPaddingBottom).toBe('var(--consent-bottom)');
      expect(document.body.style.paddingBottom).toBe('var(--consent-bottom)');

      fireEvent.click(screen.getByRole('button', { name: /decline/i }));
      expect(rootStyle().getPropertyValue('--consent-bottom')).toBe('');
      expect(rootStyle().scrollPaddingBottom).toBe('');
      expect(document.body.style.paddingBottom).toBe('');
    });

    it('does not pad an app-shell page, which fits its own shell above the strip', () => {
      // /chat subtracts --consent-bottom from its shell; body padding on top of
      // that would make the whole app shell scroll.
      renderRevealed('/chat');
      expect(rootStyle().getPropertyValue('--consent-bottom')).toMatch(/px$/);
      expect(rootStyle().scrollPaddingBottom).toBe('var(--consent-bottom)');
      expect(document.body.style.paddingBottom).toBe('');
    });
  });

  // The strip waits for the first scroll, and for a keyboard visitor that
  // scroll is Tab bringing a control up to the bottom edge: the strip then
  // came up over it and hid it whole. The scroll padding guides only the
  // browser's next scroll, so the control is scrolled clear as the strip lands.
  describe('a control the keyboard is on when the strip comes up', () => {
    // jsdom has no layout: a 390x844 phone with the strip across its last 61px.
    const STRIP = new DOMRect(0, 783, 390, 61);
    const UNDER_STRIP = new DOMRect(20, 796, 182, 48);
    const ABOVE_STRIP = new DOMRect(20, 600, 182, 48);

    let added: HTMLElement[] = [];
    const add = (element: HTMLElement, rect: DOMRect) => {
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect);
      // jsdom has no scrollIntoView. The spy records what the page looked like
      // when it was asked to scroll.
      const scrolled = vi.fn<(options?: ScrollIntoViewOptions) => { scrollPadding: string; bodyPadding: string }>(
        () => ({
          scrollPadding: document.documentElement.style.scrollPaddingBottom,
          bodyPadding: document.body.style.paddingBottom,
        }),
      );
      element.scrollIntoView = scrolled as unknown as Element['scrollIntoView'];
      if (!element.isConnected) document.body.appendChild(element);
      added.push(element);
      return scrolled;
    };
    const addLink = (rect: DOMRect) => {
      const link = document.createElement('a');
      link.href = '#apple-podcasts';
      return { link, scrolled: add(link, rect) };
    };
    // jsdom never matches :focus-visible on focus set by script.
    const focus = (control: HTMLElement, ring: boolean) => {
      vi.spyOn(control, 'matches').mockImplementation((selector) => ring && selector === ':focus-visible');
      act(() => control.focus());
    };

    beforeEach(() => {
      // The strip is the only <div> whose box is read.
      vi.spyOn(HTMLDivElement.prototype, 'getBoundingClientRect').mockReturnValue(STRIP);
    });

    afterEach(() => {
      added.forEach((element) => element.remove());
      added = [];
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('scrolls it clear, by the least the scroll padding asks', () => {
      const { link, scrolled } = addLink(UNDER_STRIP);
      focus(link, true);
      renderRevealed('/podcast');

      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(scrolled).toHaveBeenCalledWith({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      // Both paddings are in place first: one tells the browser where to stop,
      // the other lets the last control of the page move at all.
      expect(scrolled).toHaveReturnedWith({
        scrollPadding: 'var(--consent-bottom)',
        bodyPadding: 'var(--consent-bottom)',
      });
      expect(link).toHaveFocus();
    });

    it('leaves the page where it is when the strip does not touch the control', () => {
      const { link, scrolled } = addLink(ABOVE_STRIP);
      focus(link, true);
      renderRevealed();

      expect(scrolled).not.toHaveBeenCalled();
    });

    it('leaves a tapped or clicked link alone: the pointer is on it, and it draws no ring', () => {
      const { link, scrolled } = addLink(UNDER_STRIP);
      focus(link, false);
      renderRevealed();

      expect(scrolled).not.toHaveBeenCalled();
    });

    it('leaves what a navigation focused: <main> spans the page and is not a control', () => {
      const main = document.createElement('main');
      main.tabIndex = -1;
      const scrolled = add(main, new DOMRect(0, 0, 390, 4000));
      focus(main, true);
      renderRevealed();

      expect(scrolled).not.toHaveBeenCalled();
    });

    it('scrolls the card of a whole-card link, which is what its focus ring is drawn round', () => {
      // The title stands above the strip; the end of the row is under it.
      const row = document.createElement('article');
      const rowScrolled = add(row, new DOMRect(20, 730, 350, 77));
      const link = row.appendChild(document.createElement('h3')).appendChild(document.createElement('a'));
      link.href = '/elsewhere';
      link.className = 'stretched-link';
      const linkScrolled = add(link, new DOMRect(112, 744, 96, 26));
      vi.spyOn(link, 'offsetParent', 'get').mockReturnValue(row);
      focus(link, true);
      renderRevealed('/links');

      expect(rowScrolled).toHaveBeenCalledTimes(1);
      expect(linkScrolled).not.toHaveBeenCalled();
    });

    it('does not move the page for its own buttons', () => {
      renderRevealed();
      const accept = screen.getByRole('button', { name: /accept/i });
      const scrolled = add(accept, STRIP);
      focus(accept, true);
      // The strip is measured again whenever the window is resized.
      act(() => void fireEvent(window, new Event('resize')));

      expect(scrolled).not.toHaveBeenCalled();
    });

    it('scrolls again when the strip grows over the control, and not while it keeps its height', () => {
      let reportResize: () => void = () => {};
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            reportResize = callback;
          }
          observe() {}
          disconnect() {}
        },
      );
      const strip = vi.mocked(HTMLDivElement.prototype.getBoundingClientRect);
      // Clear of the strip at first: it ends 10px above it.
      const { link, scrolled } = addLink(new DOMRect(20, 725, 182, 48));
      focus(link, true);
      renderRevealed();
      expect(scrolled).not.toHaveBeenCalled();

      // The same height reported again (the observer's first report).
      act(() => reportResize());
      expect(scrolled).not.toHaveBeenCalled();

      // A narrower window wraps the strip's copy on to a second line.
      strip.mockReturnValue(new DOMRect(0, 763, 390, 81));
      act(() => reportResize());
      expect(scrolled).toHaveBeenCalledTimes(1);

      // Shorter again: nothing new is covered.
      strip.mockReturnValue(STRIP);
      act(() => reportResize());
      expect(scrolled).toHaveBeenCalledTimes(1);
    });
  });
});
