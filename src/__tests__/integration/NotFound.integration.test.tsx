import { afterEach, describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import NotFound from '../../pages/NotFound';

// The poster's pointer parallax uses GSAP; jsdom never runs it.
vi.mock('gsap', () => ({
  default: { registerPlugin: vi.fn(), quickTo: () => vi.fn(), killTweensOf: vi.fn() },
}));
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

const page = (
  <HelmetProvider>
    <MemoryRouter initialEntries={['/does-not-exist']}>
      <NotFound />
    </MemoryRouter>
  </HelmetProvider>
);
const renderNotFound = () => render(page);

afterEach(() => {
  delete (window as { __PRERENDER__?: boolean }).__PRERENDER__;
});

describe('NotFound Page Integration', () => {
  it('renders the page heading and recovery copy', () => {
    renderNotFound();
    expect(screen.getByRole('heading', { level: 1, name: 'Page Not Found' })).toBeInTheDocument();
  });

  it('hides the decorative "404" glyph from the accessibility tree', () => {
    renderNotFound();
    const glyph = screen.getByText('404');
    expect(glyph).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows the path that was not found', () => {
    renderNotFound();
    expect(screen.getByText('/does-not-exist')).toBeInTheDocument();
  });

  // dist/404.html is this page prerendered at one path and served for every
  // dead link, so its markup must not name a path.
  it('leaves the path out of a server render', () => {
    const html = renderToString(page);
    expect(html).toContain('Page Not Found');
    expect(html).not.toContain('/does-not-exist');
  });

  it('leaves the path out of the prerender crawl', () => {
    (window as { __PRERENDER__?: boolean }).__PRERENDER__ = true;
    renderNotFound();
    expect(screen.getByRole('heading', { level: 1, name: 'Page Not Found' })).toBeInTheDocument();
    expect(screen.queryByText('/does-not-exist')).toBeNull();
  });

  it('exposes the primary recovery CTAs as routable links', () => {
    renderNotFound();
    expect(screen.getByRole('link', { name: 'Go Home' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Read the Blog' })).toHaveAttribute('href', '/blog');
    expect(screen.getByRole('link', { name: 'Get in Touch' })).toHaveAttribute('href', '/contact');
  });

  it('gives the primary CTA a comfortable tap-target height and press feedback', () => {
    renderNotFound();
    const goHome = screen.getByRole('link', { name: 'Go Home' });
    expect(goHome.className).toContain('min-h-[48px]');
    expect(goHome.className).toContain('touch-manipulation');
    expect(goHome.className).toContain('active:scale-[0.98]');
  });

  it('renders the secondary quick-links with comfortable tap targets', () => {
    renderNotFound();
    const quickLink = screen.getByRole('link', { name: 'Altivum Inc.' });
    expect(quickLink).toHaveAttribute('href', '/altivum');
    expect(quickLink.className).toContain('min-h-[44px]');
    expect(quickLink.className).toContain('touch-manipulation');
  });
});
