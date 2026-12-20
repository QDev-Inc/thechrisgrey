import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Foundation from '../../pages/Foundation';
import { IMAGERY } from '../../data/imagery';

// Mock responsive image import (`?responsive` Vite plugin runs at build/dev,
// not under Vitest). Returns the ResponsiveImageSource shape.
vi.mock('../../assets/foundation-hero-4x3.webp?responsive', () => ({
  default: {
    fallback: { src: '/mock-foundation.webp', width: 1440, height: 1080 },
    avif: [{ src: '/mock-foundation.avif', width: 1440 }],
    webp: [{ src: '/mock-foundation.webp', width: 1440 }],
    width: 1440,
    height: 1080,
  },
}));

// GSAP drives the page's entrance and scroll motion; jsdom has no layout or
// scroll, so it is stubbed (the same stub HomeHero.test.tsx uses). The page
// renders its final state without it.
vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    context: () => ({ revert: vi.fn() }),
    timeline: () => ({ fromTo: vi.fn(), kill: vi.fn(), scrollTrigger: { kill: vi.fn() } }),
    utils: { toArray: () => [] },
  },
}));
vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: {} }));

// Mock prefetchRoute (consumed by ViewTransitionLink in the cross-link band).
vi.mock('../../utils/routeManifest', () => ({
  prefetchRoute: vi.fn(),
}));

const renderFoundation = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/foundation']}>
        <Foundation />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('Foundation Page Integration', () => {
  describe('Hero section', () => {
    it('renders the hero image with alt text that describes what it shows', () => {
      renderFoundation();
      expect(screen.getByAltText(IMAGERY.foundation.alt)).toBeInTheDocument();
      // A generic office photograph: its alt must not claim the people are veterans.
      expect(IMAGERY.foundation.alt).not.toMatch(/veteran/i);
    });

    it('renders the hero h1 with the scholarship focus', () => {
      renderFoundation();
      expect(
        screen.getByRole('heading', {
          level: 1,
          name: /veteran scholarships in ai, cloud, robotics & cybersecurity\./i,
        }),
      ).toBeInTheDocument();
    });
  });

  describe('SEO metadata', () => {
    it('sets the page title correctly', async () => {
      renderFoundation();
      await vi.waitFor(() => {
        expect(document.title).toBe('The Altivum Foundation | Christian Perez');
      });
    });

    it('includes breadcrumb structured data', async () => {
      renderFoundation();
      await vi.waitFor(() => {
        const script = document.querySelector('script[type="application/ld+json"]');
        expect(script?.textContent || '').toContain('BreadcrumbList');
      });
    });
  });

  describe('Ending: newsletter and next chapter', () => {
    it('keeps the newsletter signup', () => {
      renderFoundation();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /subscribe/i })).toBeInTheDocument();
    });

    it('leads on to the next chapter and keeps the related pages reachable', () => {
      renderFoundation();
      const nav = screen.getByRole('navigation', { name: /keep reading/i });
      expect(within(nav).getByRole('link', { name: /^next chapter/i })).toHaveAttribute(
        'href',
        '/beyond-the-assessment',
      );
      const hrefs = within(nav)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(expect.arrayContaining(['/altivum', '/about']));
      expect(hrefs).not.toContain('/foundation');
    });
  });
});
