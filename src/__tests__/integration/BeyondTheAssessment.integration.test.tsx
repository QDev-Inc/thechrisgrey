import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import BeyondTheAssessment from '../../pages/BeyondTheAssessment';

// Mock responsive image imports (`?responsive` Vite plugin runs at build/dev,
// not under Vitest). Each mock returns the ResponsiveImageSource shape.
vi.mock('../../assets/reading.jpeg?responsive', () => ({
  default: {
    fallback: { src: '/mock-reading.jpeg', width: 1131, height: 1600 },
    avif: [{ src: '/mock-reading.avif', width: 1131 }],
    webp: [{ src: '/mock-reading.webp', width: 1131 }],
    width: 1131,
    height: 1600,
  },
}));

// Mock the analytics tracker so click events do not touch PostHog in jsdom.
vi.mock('../../utils/analytics', () => ({ trackEvent: vi.fn() }));

// GSAP drives the page's entrance and scroll motion; jsdom has no layout or
// scroll, so it is stubbed with the shared no-op GSAP (src/test/gsapMock.ts).
// The page renders its final state without it.
vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

// Mock prefetchRoute (consumed by ViewTransitionLink in the cross-link band).
vi.mock('../../utils/routeManifest', () => ({
  prefetchRoute: vi.fn(),
}));

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/beyond-the-assessment']}>
        <BeyondTheAssessment />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('Beyond the Assessment Page Integration', () => {
  it('names the book in a real text h1', () => {
    renderPage();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Beyond the Assessment\s*- A Book by Christian Perez$/ }),
    ).toBeInTheDocument();
  });

  describe('primary book CTA', () => {
    it('renders a primary "Get the book" CTA', () => {
      renderPage();
      const cta = screen.getByRole('link', { name: /get the book/i });
      expect(cta).toBeInTheDocument();
    });

    it('navigates to the Amazon purchase URL', () => {
      renderPage();
      const cta = screen.getByRole('link', { name: /get the book/i });
      expect(cta.getAttribute('href')).toBe('https://a.co/d/iC9TEDW');
      expect(cta).toHaveAttribute('target', '_blank');
      expect(cta).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('is styled as the primary (gold) call-to-action', () => {
      renderPage();
      const cta = screen.getByRole('link', { name: /get the book/i });
      expect(cta.className).toContain('bg-accent');
      expect(cta.className).toContain('text-canvas');
    });
  });

  describe('SEO metadata', () => {
    it('emits Book schema with the Amazon offer URL', async () => {
      renderPage();
      await vi.waitFor(() => {
        const script = document.querySelector('script[type="application/ld+json"]');
        expect(script).toBeTruthy();
        expect(script?.textContent ?? '').toContain('https://a.co/d/iC9TEDW');
      });
    });
  });

  describe('reader testimonials', () => {
    it('shows no reader-proof band and no placeholder copy while there are no real testimonials', () => {
      renderPage();
      expect(screen.queryByRole('heading', { name: /what readers are saying/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/replace before launch/i)).not.toBeInTheDocument();
    });
  });

  describe('Ending: newsletter and next chapter', () => {
    it('keeps the newsletter signup', () => {
      renderPage();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /subscribe/i })).toBeInTheDocument();
    });

    it('leads on to the next chapter and keeps the related pages reachable', () => {
      renderPage();
      const nav = screen.getByRole('navigation', { name: /keep reading/i });
      expect(within(nav).getByRole('link', { name: /^next chapter/i })).toHaveAttribute('href', '/aws');
      const hrefs = within(nav)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(expect.arrayContaining(['/about', '/foundation', '/podcast']));
      expect(hrefs).not.toContain('/beyond-the-assessment');
    });
  });
});
