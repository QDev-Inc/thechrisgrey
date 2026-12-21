import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Footer from './Footer';
import { NAVIGATION_CONFIG, isExternalNavigationItem } from '../routes';
import { FOOTER_SOCIALS, SOCIAL_LINKS } from '../constants/links';
import { axeViolations } from '../test/axe';

vi.mock('../utils/routeManifest', () => ({ prefetchRoute: vi.fn() }));
vi.mock('../hooks/useViewTransitionNavigate', () => ({ useViewTransitionNavigate: () => vi.fn() }));

const renderFooter = () =>
  render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );

/** The list under a column heading. */
const column = (heading: string) => within(screen.getByRole('heading', { name: heading }).parentElement!);

/** An outbound link's accessible name: its label, then the sr-only new-tab notice. */
const outbound = (label: string) =>
  new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} ?\\(opens in a new tab\\)$`);

describe('Footer', () => {
  it('lists every top-level page but Home under Site, from NAVIGATION_CONFIG, plus the RSS feed', () => {
    renderFooter();
    const site = column('Site');
    for (const item of NAVIGATION_CONFIG.mainNav) {
      if (isExternalNavigationItem(item)) {
        expect(site.getByRole('link', { name: outbound(item.label) })).toHaveAttribute('href', item.href);
      } else if (item.path === '/') {
        expect(site.queryByRole('link', { name: item.label })).toBeNull();
      } else {
        expect(site.getByRole('link', { name: item.label })).toHaveAttribute('href', item.path);
      }
    }
    expect(site.getByRole('link', { name: outbound('RSS Feed') })).toHaveAttribute('href', '/rss.xml');
  });

  it('opens QDEV INC in a new tab', () => {
    renderFooter();
    const qdev = column('Site').getByRole('link', { name: outbound('QDEV INC') });
    expect(qdev).toHaveAttribute('href', SOCIAL_LINKS.qdev);
    expect(qdev).toHaveAttribute('target', '_blank');
    expect(qdev).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('lists every About entry, in order, with its badge', () => {
    renderFooter();
    const links = column('About').getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(
      NAVIGATION_CONFIG.aboutDropdown.map((item) => item.path),
    );
    expect(column('About').getByRole('link', { name: 'thechrisgrey Blueprint (coming soon)' })).toBeInTheDocument();
  });

  it('lists the Connect profiles from SOCIAL_LINKS, Instagram and YouTube included', () => {
    renderFooter();
    const connect = column('Connect');
    expect(connect.getAllByRole('link')).toHaveLength(FOOTER_SOCIALS.length);
    for (const { label, key } of FOOTER_SOCIALS) {
      const link = connect.getByRole('link', { name: outbound(label) });
      expect(link).toHaveAttribute('href', SOCIAL_LINKS[key]);
      expect(link).toHaveAttribute('target', '_blank');
    }
    expect(connect.getByRole('link', { name: outbound('Instagram') })).toHaveAttribute('href', SOCIAL_LINKS.instagram);
    expect(connect.getByRole('link', { name: outbound('YouTube') })).toHaveAttribute(
      'href',
      SOCIAL_LINKS.altivumYouTube,
    );
  });

  it('names QDEV INC before Altivum in reading order', () => {
    renderFooter();
    const text = document.querySelector('footer')!.textContent!;
    expect(text.indexOf('QDEV INC')).toBeLessThan(text.indexOf('Altivum'));
    const links = screen.getAllByRole('link').map((link) => link.textContent);
    expect(links.indexOf('QDEV INC')).toBeLessThan(links.indexOf('Altivum Inc'));
  });

  it('opens with a visually hidden h2, so its headings nest on a page that has only an h1', async () => {
    // The 404 page and the newsletter confirmation have an h1 and nothing else.
    const { container } = render(
      <MemoryRouter>
        <main>
          <h1>Page not found</h1>
        </main>
        <Footer />
      </MemoryRouter>,
    );
    const label = screen.getByRole('heading', { level: 2, name: 'Site footer' });
    expect(label).toHaveClass('sr-only');
    expect(document.querySelector('footer')!.firstElementChild).toBe(label);
    const headingOrder = { rules: { 'heading-order': { enabled: true } } };
    expect(await axeViolations(container, headingOrder)).toEqual([]);

    // The check bites: without the h2, the footer's h3 skips a level.
    label.remove();
    expect((await axeViolations(container, headingOrder)).map((violation) => violation.id)).toContain('heading-order');
  });
});
