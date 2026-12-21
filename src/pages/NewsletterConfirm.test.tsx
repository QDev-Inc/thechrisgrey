import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { renderToString } from 'react-dom/server';
import NewsletterConfirm from './NewsletterConfirm';

beforeEach(() => window.history.replaceState({}, '', `/newsletter/confirm#${'a'.repeat(43)}`));
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, '', '/');
});

it('removes the token from the address and waits for explicit confirmation before activation', async () => {
  const request = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ source: 'blueprint' }) });
  vi.stubGlobal('fetch', request);
  render(
    <HelmetProvider>
      <MemoryRouter>
        <NewsletterConfirm />
      </MemoryRouter>
    </HelmetProvider>,
  );
  expect(window.location.hash).toBe('');
  expect(request).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Confirm subscription' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Blueprint waitlist'));
  expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({ confirmationToken: 'a'.repeat(43) });
});

it('explains an expired link without claiming the subscription succeeded', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false }));
  render(
    <HelmetProvider>
      <MemoryRouter>
        <NewsletterConfirm />
      </MemoryRouter>
    </HelmetProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Confirm subscription' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('expired or already been used'));
});

it('tells a reader without JavaScript (an agent, a mail preview) how to confirm, in the server-rendered page', () => {
  const html = renderToString(
    <HelmetProvider>
      <MemoryRouter>
        <NewsletterConfirm />
      </MemoryRouter>
    </HelmetProvider>,
  );
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const noscript = doc.querySelector('noscript');
  expect(noscript).not.toBeNull();
  // A parser with scripting on reads <noscript> as text; parse its markup again.
  const fallback = new DOMParser().parseFromString(noscript!.innerHTML, 'text/html').body;
  expect(fallback.textContent).toContain('Confirming needs a web browser with JavaScript turned on');
  expect(fallback.querySelector('a')?.getAttribute('href')).toBe('mailto:christian.perez@altivum.ai');
});
