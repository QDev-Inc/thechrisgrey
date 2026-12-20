import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ConsentBanner, { CONSENT_REVEAL_DELAY_MS } from './ConsentBanner';
import { getConsent, setConsent, clearConsent } from '../utils/consent';

// Control PostHog config + capture the enable call without loading posthog-js.
const enablePostHog = vi.fn();
let configured = true;
vi.mock('../utils/posthog', () => ({
  isPostHogConfigured: () => configured,
  enablePostHog: () => enablePostHog(),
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
});
