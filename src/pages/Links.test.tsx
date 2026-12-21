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

  it('makes QDEV INC the first outbound link on the page, in Start here and at the head of the lists', () => {
    const { container } = renderLinks();
    const firstOutbound = container.querySelector('a[target="_blank"]');
    expect(firstOutbound).toHaveAttribute('href', SOCIAL_LINKS.qdev);
    const websites = document.getElementById('websites-projects')!.closest('section')!;
    const firstListed = websites.querySelector('a[target="_blank"]');
    expect(firstListed).toHaveAttribute('href', SOCIAL_LINKS.qdev);
    expect(firstListed).toHaveAccessibleName('QDEV INC');
    expect(firstListed!.closest('h3')).toHaveTextContent('QDEV INC');
  });

  it('makes each row’s name its link, inside its heading, never a heading inside a link', () => {
    const { container } = renderLinks();

    container.querySelectorAll('a').forEach((anchor) => {
      expect(anchor.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
    });
    // Every listed row: the h3 holds one link, named by the h3's own text.
    const rows = [...container.querySelectorAll('h3')].filter((heading) => heading.querySelector('a'));
    expect(rows.length).toBeGreaterThanOrEqual(15);
    rows.forEach((heading) => {
      const link = within(heading as HTMLElement).getByRole('link');
      expect(link).toHaveAccessibleName(heading.textContent!);
      expect(link).toHaveClass('stretched-link');
    });
  });

  it('puts the priority destinations under the summary, ahead of the jump links and the first H2', () => {
    const { container } = renderLinks();
    const startHere = screen.getByRole('list', { name: 'Start here' });
    // Each row's label and note are separate words in its text, not "LinkedInChristian Perez".
    expect(within(startHere).getAllByRole('listitem')[1].textContent).toMatch(/^LinkedIn Christian Perez/);
    const rows = within(startHere).getAllByRole('link');
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      SOCIAL_LINKS.qdev,
      SOCIAL_LINKS.linkedin,
      '/podcast',
      '/beyond-the-assessment',
    ]);
    expect(rows[0]).toHaveAccessibleName(/^QDEV INC.*\(opens in a new tab\)$/);
    expect(rows[2]).not.toHaveAttribute('target');
    // No headings in the rows: the summary stays ahead of the first H2, and the
    // lists below keep the only h3 for each destination.
    expect(within(startHere).queryAllByRole('heading')).toHaveLength(0);
    expect(precedes(container.querySelector('[data-aio-summary]')!, startHere)).toBe(true);
    expect(precedes(startHere, screen.getByRole('navigation', { name: 'Sections on this page' }))).toBe(true);
    // The chat launcher steps aside rather than covering the rows on a phone.
    expect(startHere).toHaveAttribute('data-launcher-clearance');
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
