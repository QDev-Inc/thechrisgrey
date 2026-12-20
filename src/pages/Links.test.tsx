import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Links from './Links';
import { SOCIAL_LINKS } from '../constants/links';

vi.mock('../utils/routeManifest', () => ({ prefetchRoute: vi.fn() }));
vi.mock('../hooks/useViewTransitionNavigate', () => ({ useViewTransitionNavigate: () => vi.fn() }));

const renderLinks = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/links']}>
        <Links />
      </MemoryRouter>
    </HelmetProvider>,
  );

const h2s = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);

/** Whether `a` comes before `b` in document order. */
const precedes = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe('/links page order', () => {
  it('puts the three link lists straight under the hero, then the newsletter and AWS Builder', () => {
    renderLinks();
    expect(h2s().slice(0, 5)).toEqual([
      'Websites & Projects',
      'Personal - Social Media',
      'Company - Social Media',
      'The one link worth keeping',
      'AWS Community Builder',
    ]);
  });

  it('keeps the direct-answer summary ahead of the first H2 (AEO gate)', () => {
    const { container } = renderLinks();
    const summary = container.querySelector('[data-aio-summary]');
    expect(summary).not.toBeNull();
    expect(precedes(summary!, screen.getAllByRole('heading', { level: 2 })[0])).toBe(true);
  });

  it('opens the lists with QDEV INC, the first outbound link on the page', () => {
    const { container } = renderLinks();
    const firstOutbound = container.querySelector('a[target="_blank"]');
    expect(firstOutbound).toHaveAttribute('href', SOCIAL_LINKS.qdev);
    expect(within(firstOutbound as HTMLElement).getByRole('heading', { level: 3 })).toHaveTextContent('QDEV INC');
  });

  it('jumps to sections that exist, in the order they appear', () => {
    renderLinks();
    const jumps = within(screen.getByRole('navigation', { name: 'Sections on this page' })).getAllByRole('link');
    const targets = jumps.map((link) => document.getElementById(link.getAttribute('href')!.slice(1)));
    targets.forEach((target) => expect(target).not.toBeNull());
    expect(precedes(targets[0]!, targets[1]!)).toBe(true);
    expect(precedes(targets[1]!, targets[2]!)).toBe(true);
  });

  it('hides the QR code below md and keeps the View Profile button for everyone', () => {
    renderLinks();
    const qr = screen.getByAltText('AWS Builder Profile QR Code').closest('figure');
    expect(qr).toHaveClass('hidden', 'md:block');
    const profile = screen.getByRole('link', { name: /view profile/i });
    expect(profile).toHaveAttribute('href', SOCIAL_LINKS.awsBuilder);
    expect(profile.closest('figure')).toBeNull();
  });
});
