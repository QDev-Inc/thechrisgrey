import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

// Mock the responsive profile image import (the `?responsive` Vite plugin only
// runs during build/dev, not under Vitest).
vi.mock('../../assets/profile1.jpeg?responsive', () => ({
  default: {
    fallback: { src: '/mock-profile1.jpeg', width: 1200, height: 1500 },
    avif: [{ src: '/mock-profile1.avif', width: 1200 }],
    webp: [{ src: '/mock-profile1.webp', width: 1200 }],
    width: 1200,
    height: 1500,
  },
}));

// GSAP does not tick in jsdom, so a real `from()` tween would leave the hero
// in its hidden start state. The motion is covered in the browser checks.
vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

import Home from '../../pages/Home';

const renderHome = () => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/']}>
        <Home />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

describe('Home Page Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Hero section', () => {
    it('renders the hero without the retired video dependency', () => {
      const { container } = renderHome();
      expect(container.querySelector('section video')).toBeNull();
      expect(screen.getAllByText(/founder · green beret · builder/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('link', { name: /the story/i })).toHaveAttribute('href', '/about');
      expect(screen.getByRole('link', { name: /discuss a project/i })).toHaveAttribute(
        'href',
        '/contact?intent=project#send-a-message',
      );
    });

    it('puts QDEV INC ahead of every other company on the page', () => {
      renderHome();
      const headings = screen.getAllByRole('heading').map((h) => h.textContent?.replace(/\s+/g, ' ').trim());
      expect(headings.indexOf('QDEV INC')).toBeGreaterThan(-1);
      expect(headings.indexOf('QDEV INC')).toBeLessThan(headings.indexOf('Altivum Inc'));
      const qdevLinks = screen.getAllByRole('link').filter((l) => l.getAttribute('href') === 'https://quantumdev.io');
      expect(qdevLinks.length).toBeGreaterThanOrEqual(2);
    });

    it('renders an accessible h1 heading for screen readers', () => {
      renderHome();
      const heading = screen.getByRole('heading', {
        level: 1,
        name: /christian perez/i,
      });
      expect(heading).toBeInTheDocument();
    });
  });

  describe('Summary section with key points', () => {
    it('renders the key points with correct titles', () => {
      renderHome();
      // Work cards follow the section heading in the document outline.
      const headings = screen.getAllByRole('heading', { level: 3 });
      const titles = headings.map((h) => h.textContent?.replace(/\s+/g, ' ').trim());
      expect(titles).toContain('Personal Biography');
      expect(titles).toContain('Altivum Inc');
      expect(titles).toContain('The Vector Podcast');
      expect(titles).toContain('Beyond the Assessment');
      expect(titles).toContain('Amazon Web Services');
    });

    it('renders the key points with correct subtitles', () => {
      renderHome();
      expect(screen.getAllByText('Christian Perez').length).toBeGreaterThan(0);
      expect(screen.getByText('Founder & CEO')).toBeInTheDocument();
      expect(screen.getByText('Host')).toBeInTheDocument();
      expect(screen.getAllByText('Author').length).toBeGreaterThan(0);
      expect(screen.getByText('AWS Community Builder (AI Engineering)')).toBeInTheDocument();
    });

    it('renders key points as links to their respective pages', () => {
      renderHome();

      const links = screen.getAllByRole('link');
      const findLink = (href: string) => links.find((l) => l.getAttribute('href') === href);

      expect(findLink('/about')).toBeDefined();
      expect(findLink('/altivum')).toBeDefined();
      expect(findLink('/podcast')).toBeDefined();
      expect(findLink('/beyond-the-assessment')).toBeDefined();
      expect(findLink('/aws')).toBeDefined();
    });

    it('provides a responsive cutout portrait without downloading a second copy', () => {
      renderHome();
      const portraits = screen.getAllByAltText('Christian Perez');
      expect(portraits).toHaveLength(1);
      expect(portraits[0]).toHaveAttribute('src', expect.stringContaining('portrait-cutout-1200.webp'));
      expect(portraits[0].closest('picture')).not.toBeNull();
      expect(portraits[0]).toHaveAttribute('fetchpriority', 'high');
    });
  });

  describe('CTA section', () => {
    it('renders the "Let\'s Connect" heading', () => {
      renderHome();
      const heading = screen.getByRole('heading', { name: /let's connect/i });
      expect(heading).toBeInTheDocument();
    });

    it('renders a LinkedIn social link with correct href', () => {
      renderHome();
      const linkedinLinks = screen.getAllByRole('link', { name: /linkedin/i });
      const ctaLinkedIn = linkedinLinks.find(
        (link) => link.getAttribute('href') === 'https://www.linkedin.com/in/thechrisgrey/',
      );
      expect(ctaLinkedIn).toBeInTheDocument();
      expect(ctaLinkedIn).toHaveAttribute('target', '_blank');
      expect(ctaLinkedIn).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('renders an Instagram social link with correct href', () => {
      renderHome();
      const instagramLinks = screen.getAllByRole('link', { name: /instagram/i });
      const ctaInstagram = instagramLinks.find(
        (link) => link.getAttribute('href') === 'https://www.instagram.com/thechrisgrey/',
      );
      expect(ctaInstagram).toBeInTheDocument();
      expect(ctaInstagram).toHaveAttribute('target', '_blank');
    });

    it('renders a link to the Links page (demoted to "All links")', () => {
      renderHome();
      const allLinks = screen.getByRole('link', { name: /^all links$/i });
      expect(allLinks).toHaveAttribute('href', '/links');
    });

    it('leads the CTA with a newsletter capture (owned-audience conversion)', () => {
      renderHome();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
    });

    it('offers podcast and book CTAs that route to the right pages', () => {
      renderHome();
      expect(screen.getByRole('link', { name: /listen to the podcast/i })).toHaveAttribute('href', '/podcast');
      expect(screen.getByRole('link', { name: /get the book/i })).toHaveAttribute('href', '/beyond-the-assessment');
    });
  });

  describe('Latest band', () => {
    it('sits between the work index and the FAQ, with build-time links to the newest essay and episode', () => {
      const { container } = renderHome();
      const latest = screen.getByRole('region', { name: /new writing & episodes/i });
      const work = container.querySelector('#work')!;
      const faq = container.querySelector('[data-aio-faq]')!;

      expect(work.compareDocumentPosition(latest) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(latest.compareDocumentPosition(faq) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(latest.querySelector('a[href^="/blog/"]')).not.toBeNull();
      // The episode link lands on the episode's own row on /podcast.
      expect(latest.querySelector('a[href^="/podcast#episode-"]')).not.toBeNull();
    });
  });

  describe('Testimonials section', () => {
    it('shows no social-proof band and no placeholder copy while there are no real testimonials', () => {
      renderHome();
      // TESTIMONIALS is empty until real, permission-cleared quotes exist, so
      // the section must not render at all.
      expect(screen.queryByRole('heading', { name: /in their words/i })).not.toBeInTheDocument();
      expect(screen.queryByText(/placeholder/i)).not.toBeInTheDocument();
      expect(screen.queryByText(/replace before launch/i)).not.toBeInTheDocument();
    });
  });

  describe('SEO metadata', () => {
    it('sets the site title without repeating the name', async () => {
      renderHome();
      // react-helmet-async sets document.title asynchronously in jsdom
      await vi.waitFor(() => {
        expect(document.title).toBe('Christian Perez | thechrisgrey');
      });
    });

    it('includes JSON-LD structured data', async () => {
      renderHome();
      await vi.waitFor(() => {
        const script = document.querySelector('script[type="application/ld+json"]');
        expect(script).toBeTruthy();
        const content = script?.textContent || '';
        expect(content).toContain('@context');
        expect(content).toContain('schema.org');
      });
    });

    it('includes FAQ schema from homeFAQs', async () => {
      renderHome();
      await vi.waitFor(() => {
        const script = document.querySelector('script[type="application/ld+json"]');
        const content = script?.textContent || '';
        expect(content).toContain('FAQPage');
      });
    });
  });
});
