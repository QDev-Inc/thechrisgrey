import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

// Mock Sanity client
const { mockFetch, mockGetPostCache, mockSetPostCache } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockGetPostCache: vi.fn().mockReturnValue(null),
  mockSetPostCache: vi.fn(),
}));

vi.mock('../../sanity', async () => {
  // Keep the real pure helpers (shape guards + error classification) so the
  // page's validation logic is exercised for real; stub only client + caches.
  const actual = await vi.importActual<typeof import('../../sanity')>('../../sanity');
  return {
    client: { fetch: mockFetch },
    urlFor: () => ({
      width: () => ({
        height: () => ({
          auto: () => ({ quality: () => ({ url: () => 'https://mock-image.jpg' }) }),
        }),
        auto: () => ({ quality: () => ({ url: () => 'https://mock-image.jpg' }) }),
      }),
    }),
    portableTextComponents: {},
    POST_BY_SLUG_QUERY: 'mock-post-query',
    getPostCache: mockGetPostCache,
    setPostCache: mockSetPostCache,
    classifySanityError: actual.classifySanityError,
    isSanityPost: actual.isSanityPost,
  };
});

// Mock SanityResponsiveImage to avoid @sanity/image-url parsing real asset refs
vi.mock('../../components/SanityResponsiveImage', () => ({
  default: ({ alt, className }: { alt: string; className?: string }) => (
    <img src="https://mock-image.jpg" alt={alt} className={className} />
  ),
}));

// Mock the routeManifest
vi.mock('../../utils/routeManifest', () => ({
  prefetchBlogPostChunk: vi.fn(),
  prefetchRoute: vi.fn(),
}));

// Mock @portabletext/react to avoid rendering complex rich text
vi.mock('@portabletext/react', () => ({
  PortableText: ({ value }: { value: unknown[] }) => (
    <div data-testid="portable-text">{Array.isArray(value) ? `${value.length} blocks` : 'no content'}</div>
  ),
}));

import BlogPost from '../../pages/BlogPost';
import { IMAGERY } from '../../data/imagery';

const mockPost = {
  _id: 'post-1',
  _updatedAt: '2026-01-16T00:00:00Z',
  title: 'Building AI Systems on AWS',
  slug: { current: 'building-ai-systems' },
  excerpt: 'A deep dive into building production AI systems on AWS.',
  category: 'Technology',
  publishedAt: '2026-01-15',
  readingTime: 8,
  isFeatured: true,
  seoTitle: null,
  seoDescription: null,
  pdfUrl: null,
  image: {
    asset: { _id: 'img-1', url: 'https://example.com/img1.jpg' },
    alt: 'AI Systems',
  },
  body: [{ _type: 'block', _key: 'key1', children: [{ _type: 'span', text: 'Hello world' }] }],
  tags: [
    { _id: 'tag-1', title: 'AI', slug: { current: 'ai' } },
    { _id: 'tag-2', title: 'AWS', slug: { current: 'aws' } },
  ],
  series: {
    _id: 'series-1',
    title: 'Cloud Architecture Series',
    slug: { current: 'cloud-architecture' },
    description: 'A multi-part series on cloud architecture.',
  },
  seriesOrder: 1,
  relatedPosts: [
    {
      _id: 'related-1',
      title: 'Serverless Patterns',
      slug: { current: 'serverless-patterns' },
      excerpt: 'Common serverless patterns.',
      category: 'Technology',
      publishedAt: '2026-01-10',
      image: null,
    },
  ],
  seriesPosts: [
    { _id: 'post-1', title: 'Building AI Systems on AWS', slug: { current: 'building-ai-systems' }, seriesOrder: 1 },
    { _id: 'post-2', title: 'Advanced Patterns', slug: { current: 'advanced-patterns' }, seriesOrder: 2 },
  ],
};

const renderBlogPost = (slug = 'building-ai-systems') => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/blog/${slug}`]}>
        <Routes>
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );
};

describe('BlogPost Page Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPostCache.mockReturnValue(null);
    mockFetch.mockResolvedValue(mockPost);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Loading state', () => {
    it('shows loading skeleton while fetching the post', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlogPost();

      // BlogPostArticleSkeleton renders aria-hidden elements
      // We just check that the main content is not yet visible
      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
    });
  });

  describe('Post rendering', () => {
    it('renders the post title', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Building AI Systems on AWS' })).toBeInTheDocument();
      });
    });

    it('renders the post category', async () => {
      renderBlogPost();

      await waitFor(() => {
        // "Technology" may appear in multiple places (e.g., category label and related post card)
        const categoryElements = screen.getAllByText('Technology');
        expect(categoryElements.length).toBeGreaterThanOrEqual(1);
      });
    });

    it('renders the reading time', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('8 min read')).toBeInTheDocument();
      });
    });

    it('renders the post excerpt', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('A deep dive into building production AI systems on AWS.')).toBeInTheDocument();
      });
    });

    it('renders the post body via PortableText', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByTestId('portable-text')).toBeInTheDocument();
      });
    });

    it('renders tag links', async () => {
      renderBlogPost();

      await waitFor(() => {
        const aiTag = screen.getByRole('link', { name: 'AI' });
        expect(aiTag).toHaveAttribute('href', '/blog?tag=ai');

        const awsTag = screen.getByRole('link', { name: 'AWS' });
        expect(awsTag).toHaveAttribute('href', '/blog?tag=aws');
      });
    });

    it('renders the "Back to Blog" link', async () => {
      renderBlogPost();

      await waitFor(() => {
        const backLink = screen.getByRole('link', { name: /back to blog/i });
        expect(backLink).toHaveAttribute('href', '/blog');
      });
    });

    it('renders share buttons', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('Share:')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: /copy link/i })).toBeInTheDocument();
      });
    });
  });

  describe('Author bio section', () => {
    it('renders the author bio', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('Who is the Author?')).toBeInTheDocument();
        expect(screen.getByText(/Christian Perez - Founder & CEO, QDEV INC and Altivum Inc./i)).toBeInTheDocument();
      });
      // The author portrait is its own photograph, not the /about one.
      expect(screen.getByAltText(IMAGERY.blogAuthor.alt)).toBeInTheDocument();
      expect(screen.queryByAltText(IMAGERY.about.alt)).not.toBeInTheDocument();
    });

    it('renders a link to the about page', async () => {
      renderBlogPost();

      await waitFor(() => {
        const learnMoreLink = screen.getByRole('link', {
          name: /learn more about christian/i,
        });
        expect(learnMoreLink).toHaveAttribute('href', '/about');
      });
    });
  });

  describe('Series navigation', () => {
    it('renders the series section when the post belongs to a series', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('Cloud Architecture Series')).toBeInTheDocument();
        expect(screen.getByText('A multi-part series on cloud architecture.')).toBeInTheDocument();
      });
    });

    it('renders "View all posts in this series" link', async () => {
      renderBlogPost();

      await waitFor(() => {
        const seriesLink = screen.getByRole('link', {
          name: /view all posts in this series/i,
        });
        expect(seriesLink).toHaveAttribute('href', '/blog?series=cloud-architecture');
      });
    });

    it('renders next post navigation in the series', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByText('Advanced Patterns')).toBeInTheDocument();
      });
    });
  });

  describe('Related posts', () => {
    it('renders related articles section', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /what should you read next\?/i })).toBeInTheDocument();
        expect(screen.getByText('Serverless Patterns')).toBeInTheDocument();
      });
    });

    it('related posts link to their blog post page', async () => {
      renderBlogPost();

      await waitFor(() => {
        const relatedLink = screen.getByRole('link', { name: /serverless patterns/i });
        expect(relatedLink).toHaveAttribute('href', '/blog/serverless-patterns');
      });
    });
  });

  describe('Read next fallback', () => {
    const autoPick = {
      _id: 'auto-1',
      title: 'The Paradox of Good Days',
      slug: { current: 'paradox-of-good-days' },
      excerpt: 'Same category, picked automatically.',
      category: 'Technology',
      publishedAt: '2026-01-05',
      image: null,
    };

    it('uses the automatic picks when the post has no curated related posts', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, relatedPosts: null, autoRelated: [autoPick] });
      renderBlogPost();

      const link = await screen.findByRole('link', { name: /the paradox of good days/i });
      expect(link).toHaveAttribute('href', '/blog/paradox-of-good-days');
      expect(screen.getByRole('heading', { name: /what should you read next\?/i })).toBeInTheDocument();
    });

    it('falls back when every curated reference is broken (unpublished or deleted)', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, relatedPosts: [null], autoRelated: [autoPick] });
      renderBlogPost();

      expect(await screen.findByText('The Paradox of Good Days')).toBeInTheDocument();
    });

    it('prefers the curated posts when there are any', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, autoRelated: [autoPick] });
      renderBlogPost();

      expect(await screen.findByText('Serverless Patterns')).toBeInTheDocument();
      expect(screen.queryByText('The Paradox of Good Days')).not.toBeInTheDocument();
    });

    it('drops the read-next section when neither list has a usable post', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, relatedPosts: [], autoRelated: [{ _id: 'broken' }] });
      renderBlogPost();

      await screen.findByRole('heading', { level: 1, name: 'Building AI Systems on AWS' });
      expect(screen.queryByRole('heading', { name: /what should you read next\?/i })).not.toBeInTheDocument();
    });
  });

  describe('Older and newer essays', () => {
    const standalone = {
      ...mockPost,
      series: null,
      seriesOrder: null,
      seriesPosts: null,
      olderPost: { _id: 'older', title: 'An Older Essay', slug: { current: 'an-older-essay' } },
      newerPost: { _id: 'newer', title: 'A Newer Essay', slug: { current: 'a-newer-essay' } },
    };

    it('links the previous and next essay by date when the post is not in a series', async () => {
      mockFetch.mockResolvedValue(standalone);
      renderBlogPost();

      const nav = await screen.findByRole('navigation', { name: 'Older and newer essays' });
      expect(nav).toContainElement(screen.getByRole('link', { name: /an older essay/i }));
      expect(screen.getByRole('link', { name: /an older essay/i })).toHaveAttribute('href', '/blog/an-older-essay');
      expect(screen.getByRole('link', { name: /a newer essay/i })).toHaveAttribute('href', '/blog/a-newer-essay');
    });

    it('shows one side alone at either end of the archive', async () => {
      mockFetch.mockResolvedValue({ ...standalone, newerPost: null });
      renderBlogPost();

      await screen.findByRole('navigation', { name: 'Older and newer essays' });
      expect(screen.getByRole('link', { name: /an older essay/i })).toBeInTheDocument();
      expect(screen.queryByText('Newer essay')).not.toBeInTheDocument();
    });

    it('ignores a malformed neighbour instead of linking nowhere', async () => {
      mockFetch.mockResolvedValue({ ...standalone, newerPost: { _id: 'x', title: 'No slug' }, olderPost: null });
      renderBlogPost();

      await screen.findByRole('heading', { level: 1, name: 'Building AI Systems on AWS' });
      expect(screen.queryByRole('navigation', { name: 'Older and newer essays' })).not.toBeInTheDocument();
    });

    it('leaves a series post to the series navigation', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, olderPost: standalone.olderPost });
      renderBlogPost();

      await screen.findByText('Advanced Patterns');
      expect(screen.queryByRole('navigation', { name: 'Older and newer essays' })).not.toBeInTheDocument();
    });
  });

  describe('Not found state', () => {
    it('shows article not found when post does not exist', async () => {
      mockFetch.mockResolvedValue(null);
      renderBlogPost('nonexistent-slug');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /article not found/i })).toBeInTheDocument();
      });

      expect(screen.getByText(/doesn't exist or has been moved/i)).toBeInTheDocument();

      const backLink = screen.getByRole('link', { name: /back to blog/i });
      expect(backLink).toHaveAttribute('href', '/blog');
    });
  });

  describe('Error state', () => {
    it('shows error state when fetch fails', async () => {
      mockFetch.mockRejectedValue(new Error('API error'));
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /unable to load article/i })).toBeInTheDocument();
      });

      expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();

      const backLink = screen.getByRole('link', { name: /back to blog/i });
      expect(backLink).toHaveAttribute('href', '/blog');
    });

    it('retries fetching when Try Again is clicked', async () => {
      const user = userEvent.setup();
      mockFetch.mockRejectedValueOnce(new Error('API error'));
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /unable to load article/i })).toBeInTheDocument();
      });

      // Retry with success
      mockFetch.mockResolvedValueOnce(mockPost);
      await user.click(screen.getByRole('button', { name: /try again/i }));

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Building AI Systems on AWS' })).toBeInTheDocument();
      });
    });
  });

  describe('Shape drift', () => {
    it('refuses to render or cache a post whose shape drifted', async () => {
      // The HTTP call succeeded, so nothing in the network telemetry fires: this
      // branch is the only signal that a CMS change broke every reader of the
      // post. A drifted document must never reach render, and must never reach
      // the cache either - BlogPost serves a cache hit without revalidating.
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockResolvedValue({ ...mockPost, category: undefined });
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /unable to load article/i })).toBeInTheDocument();
      });

      expect(screen.queryByRole('heading', { level: 1, name: 'Building AI Systems on AWS' })).not.toBeInTheDocument();
      expect(mockSetPostCache).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('shape_validation_failed'),
        expect.objectContaining({ slug: 'building-ai-systems', kind: 'malformed' }),
      );
    });
  });

  describe('Fetch lifecycle', () => {
    it('passes the slug and an abort signal to the batched post query', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalled();
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'mock-post-query',
        { slug: 'building-ai-systems' },
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    it('swallows the abort when the reader navigates away mid-flight', async () => {
      // Unmount fires the controller; the resulting rejection must be recognised
      // as an abort and dropped. Reported instead, it would bury the real Sanity
      // outages under one alert per impatient reader, and a late setPostCache
      // would seed the cache from a request nobody is waiting on.
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockImplementation(
        (_query: string, _params: unknown, options?: { signal?: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            // Reject with the signal's own reason, which is what fetch does. A
            // hand-built `new DOMException(...)` would be wrong here: jsdom's
            // DOMException global is not an Error subclass (browsers' is), so
            // the page's `error instanceof Error` abort guard would miss it and
            // the test would fail against behaviour that is fine in production.
            const signal = options?.signal;
            signal?.addEventListener('abort', () => reject(signal.reason));
          }),
      );

      const { unmount } = renderBlogPost();
      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalled();
      });

      unmount();
      // Let the aborted request's rejection settle before asserting on fallout.
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(errorSpy).not.toHaveBeenCalled();
      expect(mockSetPostCache).not.toHaveBeenCalled();
    });
  });

  describe('Caching', () => {
    it('uses cached post data when available', async () => {
      mockGetPostCache.mockReturnValue(mockPost);
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Building AI Systems on AWS' })).toBeInTheDocument();
      });

      // Should not have called fetch since we had cache
      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('caches the post after fetching', async () => {
      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 1, name: 'Building AI Systems on AWS' })).toBeInTheDocument();
      });

      expect(mockSetPostCache).toHaveBeenCalledWith('building-ai-systems', mockPost);
    });
  });

  describe('SEO metadata', () => {
    it('sets the page title to the post title', async () => {
      renderBlogPost();

      await vi.waitFor(() => {
        expect(document.title).toBe('Building AI Systems on AWS | Christian Perez');
      });
    });

    it('uses seoTitle when provided', async () => {
      mockFetch.mockResolvedValue({ ...mockPost, seoTitle: 'Custom SEO Title' });
      renderBlogPost();

      await vi.waitFor(() => {
        expect(document.title).toBe('Custom SEO Title | Christian Perez');
      });
    });

    it('sets noindex when post is not found', async () => {
      mockFetch.mockResolvedValue(null);
      renderBlogPost('nonexistent');

      await vi.waitFor(() => {
        const meta = document.querySelector('meta[name="robots"]');
        expect(meta).toHaveAttribute('content', 'noindex, nofollow');
      });
    });
  });

  describe('Share functionality', () => {
    it('copies the URL to clipboard when Copy link is clicked', async () => {
      const user = userEvent.setup();
      const mockWriteText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: mockWriteText },
        writable: true,
        configurable: true,
      });

      renderBlogPost();

      await waitFor(() => {
        expect(screen.getByRole('button', { name: /copy link/i })).toBeInTheDocument();
      });

      await user.click(screen.getByRole('button', { name: /copy link/i }));

      await waitFor(() => {
        expect(mockWriteText).toHaveBeenCalledWith('https://thechrisgrey.com/blog/building-ai-systems');
      });

      await waitFor(() => {
        expect(screen.getByText('Copied!')).toBeInTheDocument();
      });
    });

    it('shares to X and LinkedIn through real links that open in a new tab', async () => {
      renderBlogPost();

      const x = await screen.findByRole('link', { name: 'Share on X (Twitter)' });
      const url = encodeURIComponent('https://thechrisgrey.com/blog/building-ai-systems');
      expect(x.getAttribute('href')).toMatch(new RegExp(`^https://twitter\\.com/intent/tweet\\?url=${url}&text=`));
      expect(x).toHaveAttribute('target', '_blank');
      expect(x).toHaveAttribute('rel', 'noopener noreferrer');

      const linkedIn = screen.getByRole('link', { name: 'Share on LinkedIn' });
      expect(linkedIn).toHaveAttribute('href', `https://www.linkedin.com/sharing/share-offsite/?url=${url}`);
      expect(linkedIn).toHaveAttribute('target', '_blank');
      expect(linkedIn).toHaveAttribute('rel', 'noopener noreferrer');
    });

    it('shows the essay address as text beside Copy link', async () => {
      renderBlogPost();

      const address = await screen.findByText('https://thechrisgrey.com/blog/building-ai-systems');
      // It wraps between segments and slug words in the narrow rail, never mid-word.
      expect(address.innerHTML).toBe('https://thechrisgrey.com/<wbr>blog/<wbr>building-<wbr>ai-<wbr>systems');
      expect(address.className).not.toContain('break-all');
    });
  });
});
