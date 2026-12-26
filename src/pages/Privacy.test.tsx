import { readFileSync } from 'node:fs';
import { act, render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Privacy from './Privacy';
import { SOCIAL_LINKS } from '../constants/links';
import { setConsent, clearConsent } from '../utils/consent';

vi.mock('../utils/posthog', async (original) => ({
  ...(await original<typeof import('../utils/posthog')>()),
  isPostHogConfigured: () => true,
}));

const show = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/privacy']}>
        <Privacy />
      </MemoryRouter>
    </HelmetProvider>,
  );
const pageText = () => (document.body.textContent ?? '').replace(/\s+/g, ' ');
const source = (path: string) => readFileSync(path, 'utf8');

describe('/privacy', () => {
  beforeEach(() => clearConsent());

  it('offers to change the analytics choice after an acceptance and after a decline, and not before a choice', () => {
    const button = () => screen.queryByRole('button', { name: 'Reset analytics preference' });
    const first = show();
    expect(button()).toBeNull();
    first.unmount();
    for (const choice of ['granted', 'denied'] as const) {
      setConsent(choice);
      const view = show();
      expect(button(), choice).toBeInTheDocument();
      view.unmount();
    }
  });

  it('shows the button as soon as the visitor chooses on the strip while reading this page', () => {
    show();
    const button = () => screen.queryByRole('button', { name: 'Reset analytics preference' });
    expect(button()).toBeNull();
    act(() => setConsent('denied'));
    expect(button()).toBeInTheDocument();
  });

  it('states the retention periods the back end is configured with', () => {
    show();
    const text = pageText();
    expect(source('lambda/chat-stream/memory.mjs')).toMatch(/MEMORY_TTL_SECONDS = 90 \* 24 \* 60 \* 60/);
    expect(text).toContain('kept for 90 days');
    expect(text).toContain('90 days from when each one is saved');

    expect(source('lambda/shared/contactConfirmation.mjs')).toMatch(/= (86400|24 \* 60 \* 60)/);
    expect(text).toContain('up to 24 hours');
    expect(source('lambda/shared/pii.mjs')).toContain('{10,}');
    expect(text).toContain('10 or more digits');

    const template = source('infra/personal-account-services.yaml');
    const retention = [...template.matchAll(/RetentionInDays: (\d+)/g)].map(([, days]) => days);
    expect(new Set(retention)).toEqual(new Set(['30']));
    expect(text).toContain('Server logs: 30 days');
  });

  it('gives the address /contact gives for Christian, and no other', () => {
    show();
    const address = SOCIAL_LINKS.email.replace('mailto:', '');
    expect(screen.getByRole('link', { name: address })).toHaveAttribute('href', SOCIAL_LINKS.email);
    const mailLinks = [...document.querySelectorAll('a[href^="mailto:"]')].map((link) => link.getAttribute('href'));
    expect(mailLinks).toEqual([SOCIAL_LINKS.email]);
  });

  it('names every company the site sends visitor data to', () => {
    show();
    const text = pageText();
    for (const name of ['Cloudflare', 'Amazon Web Services', 'Resend', 'Sanity', 'YouTube', 'Spotify', 'PostHog'])
      expect(text).toContain(`${name}`);
    // In the code and off in production: add it back with VITE_SENTRY_DSN.
    expect(source('.github/workflows/deploy-pages.yml')).not.toContain('VITE_SENTRY_DSN');
    expect(text).not.toContain('Sentry');
  });
});
