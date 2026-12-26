import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import About from '../../pages/About';
import { IMAGERY, SUPPORTING_IMAGERY } from '../../data/imagery';

// Pictures come from src/data/imagery.ts; under Vitest each ?responsive import
// is a stub whose src names its file (vitest.config.ts).
const renderAbout = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/about']}>
        <About />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('About Page Integration', () => {
  describe('Hero', () => {
    it('opens with the name as the h1, the summary, and a portrait', () => {
      const { container } = renderAbout();
      const h1 = screen.getByRole('heading', { level: 1 });
      // "About" is screen-reader-only; the visible title is the name.
      expect(h1).toHaveTextContent('About Christian Perez');
      expect(container.querySelector('[data-aio-summary]')?.textContent).toMatch(
        /Founder & CEO of QDEV INC and Altivum Inc\./,
      );
      expect(screen.getByAltText(IMAGERY.about.alt)).toBeInTheDocument();
    });

    it('places the summary before the first h2 (VAL-AEO-002)', () => {
      const { container } = renderAbout();
      const summary = container.querySelector('[data-aio-summary]')!;
      const firstH2 = container.querySelector('h2')!;
      expect(summary.compareDocumentPosition(firstH2) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('states both founder roles in the fact row', () => {
      renderAbout();
      expect(screen.getByText('QDEV INC and Altivum Inc.')).toBeInTheDocument();
    });
  });

  describe('Story sections', () => {
    it('uses short section headings', () => {
      renderAbout();
      for (const name of ['Boston', 'Service', 'Why tech']) {
        expect(screen.getByRole('heading', { level: 2, name })).toBeInTheDocument();
      }
      expect(screen.getByRole('heading', { level: 2, name: /at my core, i'm a builder/i })).toBeInTheDocument();
    });

    it('gives every chapter its own photograph, none of them the hero portrait', () => {
      const { container } = renderAbout();
      const chapters = Array.from(container.querySelectorAll('[data-chapter]'));
      expect(chapters).toHaveLength(3);
      const photos = chapters.map((chapter) => chapter.querySelector('[data-chapter-photo] img'));
      expect(photos.map((img) => img?.getAttribute('alt') ?? null)).toEqual([
        null,
        SUPPORTING_IMAGERY.aboutService.alt,
        SUPPORTING_IMAGERY.aboutWhyTech.alt,
      ]);
      const sources = photos.slice(1).map((img) => img!.getAttribute('src'));
      expect(new Set(sources).size).toBe(2);
      expect(sources).not.toContain(IMAGERY.about.src.fallback.src);
    });

    it('shows no photograph of Christian as his early life: Boston has its place in type until its photograph arrives', () => {
      const { container } = renderAbout();
      const boston = container.querySelector('[data-chapter]')!;
      expect(boston.querySelector('img')).toBeNull();
      const placeholder = boston.querySelector('[data-chapter-placeholder]')!;
      expect(placeholder).toHaveAttribute('aria-hidden', 'true');
      expect(placeholder).toHaveTextContent('Boston');
    });

    it('opens the story at #boston from the hero', () => {
      renderAbout();
      expect(screen.getByRole('link', { name: /read the story/i })).toHaveAttribute('href', '#boston');
      expect(screen.getByRole('heading', { level: 2, name: 'Boston' })).toHaveAttribute('id', 'boston');
    });

    it('links QDEV INC to quantumdev.io', () => {
      renderAbout();
      expect(screen.getByRole('link', { name: 'QDEV INC' })).toHaveAttribute('href', 'https://quantumdev.io');
    });

    it('has one gold call to action, linking to contact', () => {
      const { container } = renderAbout();
      expect(container.querySelectorAll('a.bg-accent')).toHaveLength(1);
      // The card promises a conversation, so it lands on the form, not the page's hero.
      expect(screen.getByRole('link', { name: /start a conversation/i })).toHaveAttribute(
        'href',
        '/contact#send-a-message',
      );
    });
  });

  describe('FAQ', () => {
    it('shows every answer under its question, with nothing to open', () => {
      const { container } = renderAbout();
      const items = container.querySelectorAll('[data-aio-faq] li');
      expect(items.length).toBeGreaterThan(0);
      expect(container.querySelector('[data-aio-faq] details')).toBeNull();
      items.forEach((item) => {
        expect(item.querySelector('h3')?.id).toMatch(/^faq-/);
        const answer = item.querySelector('[data-aio-answer]');
        expect(answer?.textContent?.length).toBeGreaterThan(20);
        expect(answer).toBeVisible();
      });
    });
  });

  describe('Credentials & Recognition section', () => {
    it('renders a visible Recognition heading under the Credentials & Recognition label', () => {
      const { container } = renderAbout();
      expect(screen.getByRole('heading', { level: 2, name: 'Recognition' })).toBeInTheDocument();
      const section = container.querySelector('section[aria-labelledby="credentials-heading"]');
      expect(section?.textContent).toMatch(/credentials & recognition/i);
    });

    it('lists Bronze Star, Green Beret, 18D, AWS Community Builder, Anthropic Academy, and Veteran Business of the Month', () => {
      const { container } = renderAbout();
      // Scope to the Credentials & Recognition section so biography mentions of
      // "Green Beret" / "Special Forces Medic (18D)" do not collide.
      const section = container.querySelector('section[aria-labelledby="credentials-heading"]');
      expect(section).not.toBeNull();
      const within = section as HTMLElement;
      expect(within.textContent).toContain('Bronze Star Medal');
      expect(within.textContent).toContain('Green Beret');
      expect(within.textContent).toContain('Special Forces Medic (18D)');
      expect(within.textContent).toContain('AWS Community Builder');
      expect(within.textContent).toContain('Anthropic Academy Certifications');
      expect(within.textContent).toContain('Veteran Business of the Month');
    });

    it('links the Veteran Business of the Month reference to the Clarksville article', () => {
      renderAbout();
      const link = screen.getByRole('link', { name: 'Veteran Business of the Month' });
      expect(link.getAttribute('href')).toMatch(/clarksvilleonline\.com/);
    });
  });

  describe('SEO metadata', () => {
    it('emits Person JSON-LD with the mirrored credentials', async () => {
      renderAbout();
      await vi.waitFor(() => {
        const script = document.querySelector('script[type="application/ld+json"]');
        expect(script).toBeTruthy();
        const content = script?.textContent ?? '';
        expect(content).toContain('Bronze Star Medal');
        expect(content).toContain('Special Forces Medic (18D)');
        expect(content).toContain('Anthropic Academy Certifications');
      });
    });
  });
});
