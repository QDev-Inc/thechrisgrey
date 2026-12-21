import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import Claude from '../../pages/Claude';
import { IMAGERY } from '../../data/imagery';

// Mock responsive image imports (`?responsive` Vite plugin runs at build/dev,
// not under Vitest). Each mock returns the ResponsiveImageSource shape.
vi.mock('../../assets/claude-bedrock-cert.png?responsive', () => ({
  default: {
    fallback: { src: '/mock-claude-bedrock-cert.png', width: 1000, height: 750 },
    avif: [{ src: '/mock-claude-bedrock-cert.avif', width: 1000 }],
    webp: [{ src: '/mock-claude-bedrock-cert.webp', width: 1000 }],
    width: 1000,
    height: 750,
  },
}));

// Mock GSAP (ArchitectureXRay timeline animations, scroll-linked motion)
vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

// Mock useMediaQuery to return desktop layout for ArchitectureXRay
vi.mock('../../hooks/useMediaQuery', () => ({
  useMediaQuery: () => true,
}));

// Mock session-token issuance (used by ArchitectureXRay for live trace)
vi.mock('../../utils/sessionToken', () => ({
  getSessionToken: vi.fn().mockResolvedValue(''),
}));

// Mock TraceInput and TraceResponseBubble (not needed for page-level structural tests)
vi.mock('../../components/claude/TraceInput', () => ({
  TraceInput: () => <div data-testid="trace-input" />,
}));

vi.mock('../../components/claude/TraceResponseBubble', () => ({
  TraceResponseBubble: () => null,
}));

// Mock prefetchRoute (consumed by ViewTransitionLink in the cross-link band).
vi.mock('../../utils/routeManifest', () => ({
  prefetchRoute: vi.fn(),
}));

const renderClaude = () => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/claude']}>
        <Claude />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

describe('Claude Page Integration', () => {
  describe('Hero section', () => {
    it('sets the page title as real text, not a wordmark image', () => {
      renderClaude();
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toHaveTextContent('Claude');
      expect(heading.querySelector('img')).toBeNull();
      expect(screen.queryByAltText('Applied — Claude by Anthropic')).not.toBeInTheDocument();
    });

    it('puts the direct-answer summary ahead of the first h2', () => {
      const { container } = renderClaude();
      const summary = container.querySelector('[data-aio-summary]');
      const firstH2 = container.querySelector('h2');
      expect(summary).not.toBeNull();
      expect(firstH2).not.toBeNull();
      expect(summary!.compareDocumentPosition(firstH2!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows the stock slot photograph, or no picture while the slot is empty', () => {
      const { container } = renderClaude();
      const heroImages = container.querySelector('[data-hero-intro]')!.querySelectorAll('img');
      if (IMAGERY.claude) {
        expect(screen.getByAltText(IMAGERY.claude.alt)).toBeInTheDocument();
      } else {
        // Never a stand-in photograph that another page leads with.
        expect(heroImages).toHaveLength(0);
      }
    });

    it('links to the public Claude artifacts profile', () => {
      renderClaude();
      const link = screen.getByRole('link', { name: /see my public claude artifacts/i });
      expect(link).toHaveAttribute('href');
    });

    it('renders an h1 whose full text carries the role', () => {
      renderClaude();
      // The visible title is "Claude"; the role rides along for assistive tech
      // and crawlers, so the h1 text is unchanged from the previous design.
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading.textContent).toBe('Claude - Applied AI Engineer');
    });
  });

  describe('Introduction section', () => {
    it('renders the first intro paragraph about Claude as foundation', () => {
      renderClaude();
      expect(
        screen.getByText((_content, element) => {
          if (element?.tagName !== 'P') return false;
          const text = element.textContent || '';
          return (
            text.includes("Claude isn't just a tool I use") &&
            text.includes('AI systems I build') &&
            text.includes('Altivum Inc.')
          );
        }),
      ).toBeInTheDocument();
    });

    it('renders the paragraph about Claude Haiku 4.5 and RAG', () => {
      renderClaude();
      expect(
        screen.getByText((_content, element) => {
          if (element?.tagName !== 'P') return false;
          const text = element.textContent || '';
          return (
            text.includes('Claude Haiku 4.5') &&
            text.includes('retrieval-augmented generation') &&
            text.includes('production-grade AI applications')
          );
        }),
      ).toBeInTheDocument();
    });

    it('renders the paragraph about the applied side of AI engineering', () => {
      renderClaude();
      expect(
        screen.getByText((_content, element) => {
          if (element?.tagName !== 'P') return false;
          const text = element.textContent || '';
          return text.includes('applied side of AI engineering') && text.includes('building real systems');
        }),
      ).toBeInTheDocument();
    });
  });

  describe('Architecture X-Ray section', () => {
    it('renders the "What is the architecture behind Alti?" section heading', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /architecture behind alti/i })).toBeInTheDocument();
    });

    it('renders the pipeline diagram as a labelled group, so its stage buttons stay exposed', () => {
      renderClaude();
      expect(
        screen.getByRole('group', {
          name: /architecture pipeline diagram showing the alti chat data flow/i,
        }),
      ).toBeInTheDocument();
    });
  });

  describe('What I Build (Focus Areas) section', () => {
    it('renders the "What does Christian build with Claude?" heading', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /what does christian build with claude/i })).toBeInTheDocument();
    });

    it('renders all 3 focus area cards', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /conversational ai & rag/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /ai-augmented development/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /intelligent systems design/i })).toBeInTheDocument();
    });
  });

  describe('How I Work With Claude section', () => {
    it('renders the "How does Christian work with Claude?" heading', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /how does christian work with claude/i })).toBeInTheDocument();
    });

    it('renders all 3 subsections (Why production first, Why keep humans in the loop, What does full-stack AI mean)', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /why production first/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /why keep humans in the loop/i })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /what does full-stack ai mean/i })).toBeInTheDocument();
    });
  });

  describe('Anthropic Academy section', () => {
    it('renders the featured "Claude with Amazon Bedrock" certification', () => {
      renderClaude();
      expect(screen.getByRole('heading', { name: /claude with amazon bedrock/i })).toBeInTheDocument();
      expect(screen.getByAltText('Certificate of Completion — Claude with Amazon Bedrock')).toBeInTheDocument();
      expect(screen.getByText(/issued january 2026/i)).toBeInTheDocument();
    });

    it('renders the "Claude with the Anthropic API" cert with correct verify URL and issued date', () => {
      renderClaude();
      const certHeading = screen.getByRole('heading', {
        name: /claude with the anthropic api/i,
      });
      expect(certHeading).toBeInTheDocument();

      // Compact row layout: the title is the row's one link, inside the h4
      // and stretched over the row. Scope all assertions to the row container.
      const row = certHeading.closest('li');
      expect(within(certHeading).getByRole('link')).toHaveAccessibleName('Claude with the Anthropic API');
      expect(row!.querySelectorAll('a')).toHaveLength(1);
      expect(row!.querySelector('a h1, a h2, a h3, a h4, a h5, a h6')).toBeNull();
      expect(row).not.toBeNull();

      expect(row!.textContent).toContain('Issued April 2026');

      const verifyLink = row!.querySelector('a');
      expect(verifyLink).not.toBeNull();
      expect(verifyLink).toHaveAttribute('href', 'https://verify.skilljar.com/c/op29b22ona53');
      expect(verifyLink).toHaveAttribute('target', '_blank');
      expect(verifyLink).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('renders the featured cert verify link with correct URL', () => {
      renderClaude();
      const links = screen.getAllByRole('link', { name: /verify/i });
      const featuredLink = links.find(
        (link) => link.getAttribute('href') === 'https://verify.skilljar.com/c/chryt9ap866c',
      );
      expect(featuredLink).toBeDefined();
      expect(featuredLink).toHaveAttribute('target', '_blank');
      expect(featuredLink).toHaveAttribute('rel', 'noopener noreferrer');
    });
  });

  describe('SEO metadata', () => {
    it('sets the page title correctly', async () => {
      renderClaude();

      await vi.waitFor(() => {
        expect(document.title).toBe('Claude | Christian Perez');
      });
    });

    it('includes breadcrumb structured data', async () => {
      renderClaude();

      await vi.waitFor(() => {
        const scripts = document.querySelectorAll('script[type="application/ld+json"]');
        const combined = Array.from(scripts)
          .map((s) => s.textContent || '')
          .join('\n');
        expect(combined).toContain('BreadcrumbList');
      });
    });
  });

  describe('Ending: newsletter and next chapter', () => {
    it('keeps the newsletter signup', () => {
      renderClaude();
      expect(screen.getByPlaceholderText('Enter your email address')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /subscribe/i })).toBeInTheDocument();
    });

    it('leads on to the next chapter and keeps the related pages reachable', () => {
      renderClaude();
      const nav = screen.getByRole('navigation', { name: /keep reading/i });
      expect(within(nav).getByRole('link', { name: /^next chapter/i })).toHaveAttribute('href', '/podcast');
      const hrefs = within(nav)
        .getAllByRole('link')
        .map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(expect.arrayContaining(['/aws', '/altivum', '/about']));
      expect(hrefs).not.toContain('/claude');
    });
  });
});
