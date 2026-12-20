import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Altivum from '../../pages/Altivum';
import { IMAGERY, SUPPORTING_IMAGERY } from '../../data/imagery';

// Mock responsive image imports (`?responsive` Vite plugin runs at build/dev,
// not under Vitest). Each mock returns the ResponsiveImageSource shape.
vi.mock('../../assets/altivum.jpg?responsive', () => ({
  default: {
    fallback: { src: '/mock-altivum.jpg', width: 1600, height: 900 },
    avif: [{ src: '/mock-altivum.avif', width: 1600 }],
    webp: [{ src: '/mock-altivum.webp', width: 1600 }],
    width: 1600,
    height: 900,
  },
}));
vi.mock('../../assets/aws-partner-dark.png?responsive', () => ({
  default: {
    fallback: { src: '/mock-aws-partner-dark.png', width: 200, height: 200 },
    avif: [{ src: '/mock-aws-partner-dark.avif', width: 200 }],
    webp: [{ src: '/mock-aws-partner-dark.webp', width: 200 }],
    width: 200,
    height: 200,
  },
}));

// GSAP drives the page's entrance and scroll motion; jsdom has no layout or
// scroll, so it is stubbed with the shared no-op GSAP (src/test/gsapMock.ts).
// The page renders its final state without it.
vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

// Mock prefetchRoute (consumed by ViewTransitionLink) so the test does not
// touch the real route manifest.
vi.mock('../../utils/routeManifest', () => ({
  prefetchRoute: vi.fn(),
}));

const renderAltivum = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/altivum']}>
        <Altivum />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('Altivum Page Integration', () => {
  it('labels the chamber-recognition external link with destination and new-tab context', () => {
    renderAltivum();
    const chamberLink = screen.getByRole('link', {
      name: /veteran business of the month.*opens in new tab/i,
    });
    expect(chamberLink).toHaveAttribute('target', '_blank');
    expect(chamberLink).toHaveAttribute('rel', expect.stringContaining('noopener'));
  });

  it('names the company in a real text h1, with the direct-answer summary ahead of the first h2', () => {
    const { container } = renderAltivum();
    expect(
      screen.getByRole('heading', { level: 1, name: /^Altivum Inc\.\s*- Veteran-Founded AI Technology Company$/ }),
    ).toBeInTheDocument();
    const summary = container.querySelector('[data-aio-summary]');
    const firstH2 = container.querySelector('h2');
    expect(summary).not.toBeNull();
    expect(summary!.compareDocumentPosition(firstH2!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('keeps the section fragment ids stable', () => {
    const { container } = renderAltivum();
    for (const id of [
      'what-is-the-altivum-ecosystem',
      'altivum-hq',
      'what-is-christian-perezs-founder-journey',
      'why-does-altivum-exist',
      'what-is-altivums-mission',
      'what-are-altivums-imperatives',
      'want-to-learn-more-about-altivum',
    ]) {
      expect(container.querySelector(`#${id}`), id).not.toBeNull();
    }
  });

  it('renders the three imperatives in both the timeline and mission sections', () => {
    renderAltivum();
    // Each imperative title appears once in the founder-journey list and once in
    // the imperatives list — proving the hoisted IMPERATIVES const drives both.
    expect(screen.getAllByText(/Advance AI through real-world application/)).toHaveLength(2);
    expect(screen.getAllByText(/Strengthen human-machine integration/)).toHaveLength(2);
    expect(screen.getAllByText(/Position veterans as strategic leaders/)).toHaveLength(2);
  });

  it('applies the standard button recipe to the learn-more CTAs', () => {
    renderAltivum();
    const visitCta = screen.getByRole('link', { name: 'Visit Altivum.ai' });
    // 48px tap target: the shared button recipe spells it `min-h-12`.
    expect(visitCta.className).toContain('min-h-12');
    expect(visitCta.className).toContain('touch-manipulation');
    expect(visitCta.className).toContain('active:scale-[0.98]');

    const contactCta = screen.getByRole('link', { name: 'Get in Touch' });
    expect(contactCta).toHaveAttribute('href', '/contact?intent=consulting');
    expect(contactCta.className).toContain('min-h-12');
  });

  describe('Newsletter CTA + cross-link band', () => {
    it('mounts the NewsletterCTA with an email input and subscribe control', () => {
      renderAltivum();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /subscribe/i })).toBeInTheDocument();
    });

    it('renders a cross-link band with at least two internal links to related pages', () => {
      renderAltivum();
      const nav = screen.getByRole('navigation', { name: /explore more/i });
      const anchors = nav.querySelectorAll('a[href]');
      expect(anchors.length).toBeGreaterThanOrEqual(2);
      const hrefs = Array.from(anchors).map((a) => a.getAttribute('href'));
      // Every link should be an internal SPA path (no protocol / mailto / tel).
      hrefs.forEach((href) => {
        expect(href).toMatch(/^\//);
      });
      // Cross-links point at related pages, not back to the current page.
      expect(hrefs).not.toContain('/altivum');
    });
  });

  it('opens with the workspace photograph in the hero and a different one beside the founder journey', () => {
    const { container } = renderAltivum();
    const hero = container.querySelector('[data-hero-intro]')!;
    const heroPhoto = within(hero as HTMLElement).getByAltText(IMAGERY.altivum.alt);
    expect(heroPhoto).toHaveAttribute('fetchpriority', 'high');
    const founderPhoto = screen.getByAltText(SUPPORTING_IMAGERY.altivumFounder.alt);
    expect(hero.contains(founderPhoto)).toBe(false);
    expect(founderPhoto.getAttribute('src')).not.toBe(heroPhoto.getAttribute('src'));
  });
});
