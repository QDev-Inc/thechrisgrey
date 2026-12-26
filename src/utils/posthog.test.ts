import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { isPostHogConfigured, capturePostHogEvent, capturePostHogPageview, disablePostHog } from './posthog';

describe('posthog (consent-gated)', () => {
  it('isPostHogConfigured reports a boolean based on env config', () => {
    expect(typeof isPostHogConfigured()).toBe('boolean');
  });

  it('capture/disable are safe no-ops before PostHog is initialized', () => {
    // Without enablePostHog() (no consent), these must never throw — analytics
    // can never break the page.
    expect(() => capturePostHogEvent('Some Event', { source: 'home' })).not.toThrow();
    expect(() => capturePostHogPageview()).not.toThrow();
    expect(() => disablePostHog()).not.toThrow();
  });
});

describe('withdrawing consent', () => {
  const KEY = 'phc_test';

  it('deletes PostHog’s cookie and storage, and nothing else', async () => {
    vi.stubEnv('VITE_POSTHOG_KEY', KEY);
    vi.resetModules();
    const { purgePostHogStorage } = await import('./posthog');
    localStorage.setItem(`ph_${KEY}_posthog`, '{}');
    localStorage.setItem(`__ph_opt_in_out_${KEY}`, '0');
    localStorage.setItem('alti-device-id', 'keep');
    sessionStorage.setItem(`ph_${KEY}_window_id`, 'w');
    document.cookie = `ph_${KEY}_posthog=1; path=/`;
    document.cookie = 'other=1; path=/';

    purgePostHogStorage();

    expect(Object.keys(localStorage)).toEqual(['alti-device-id']);
    expect(Object.keys(sessionStorage)).toEqual([]);
    expect(document.cookie).toBe('other=1');
    localStorage.clear();
    document.cookie = 'other=; path=/; max-age=0';
    vi.unstubAllEnvs();
    vi.resetModules();
  });
});

describe('the real library, after consent is withdrawn', () => {
  const KEY = 'phc_real';
  const sent = vi.fn();
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  const load = async () => {
    vi.resetModules();
    const { default: library } = await import('posthog-js');
    return { library, posthog: await import('./posthog'), consent: await import('./consent') };
  };
  const stored = () =>
    [...Object.keys(localStorage), ...Object.keys(sessionStorage), document.cookie].filter((name) => /ph_/.test(name));

  beforeEach(() => {
    vi.stubEnv('VITE_POSTHOG_KEY', KEY);
    sent.mockClear();
    vi.stubGlobal('fetch', (url: string) => {
      sent(String(url));
      return Promise.resolve(new Response('{}'));
    });
    vi.stubGlobal('XMLHttpRequest', undefined);
    Object.defineProperty(navigator, 'sendBeacon', {
      configurable: true,
      value: (url: string) => {
        sent(String(url));
        return true;
      },
    });
  });
  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('sends nothing more, stores nothing more, and starts again under a new ID', async () => {
    const { library, posthog, consent } = await load();
    consent.setConsent('granted');
    await posthog.enablePostHog();
    const firstId = library.get_distinct_id();
    expect(stored()).not.toEqual([]);

    consent.clearConsent();
    posthog.disablePostHog();
    await settle();
    sent.mockClear();
    posthog.capturePostHogPageview();
    library.capture('$pageview');
    library.reloadFeatureFlags();
    window.dispatchEvent(new Event('pagehide'));
    window.dispatchEvent(new Event('beforeunload'));
    await settle();
    expect(sent.mock.calls).toEqual([]);
    expect(stored()).toEqual([]);

    consent.setConsent('granted');
    await posthog.enablePostHog();
    window.dispatchEvent(new Event('pagehide'));
    expect(sent.mock.calls.flat().some((url) => url.includes('/e/'))).toBe(true);
    expect(library.get_distinct_id()).not.toBe(firstId);
    expect(stored()).not.toEqual([]);
    consent.clearConsent();
    posthog.disablePostHog();
  });

  it('never starts when consent is withdrawn while it loads', async () => {
    const { posthog, consent } = await load();
    consent.setConsent('granted');
    const loading = posthog.enablePostHog();
    consent.clearConsent();
    posthog.disablePostHog();
    await loading;
    await settle();
    expect(sent.mock.calls).toEqual([]);
    expect(stored()).toEqual([]);
  });
});
