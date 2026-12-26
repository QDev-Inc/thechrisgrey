import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

// Mock Sanity client at the module boundary
const { mockFetch, mockGetBlogListingCache, mockSetBlogListingCache, mockGetPostCache, mockSetPostCache } = vi.hoisted(
  () => ({
    mockFetch: vi.fn(),
    mockGetBlogListingCache: vi.fn().mockReturnValue(null),
    mockSetBlogListingCache: vi.fn(),
    mockGetPostCache: vi.fn().mockReturnValue(null),
    mockSetPostCache: vi.fn(),
  }),
);

vi.mock('../../sanity', async () => {
  // Keep the real pure helpers (shape guards + error classification) so the
  // page's validation logic is exercised for real; stub only client + caches.
  const actual = await vi.importActual<typeof import('../../sanity')>('../../sanity');
  return {
    client: { fetch: mockFetch },
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    urlFor: (_source: unknown) => ({
      width: () => ({ height: () => ({ auto: () => ({ quality: () => ({ url: () => 'https://mock-image.jpg' }) }) }) }),
    }),
    BLOG_LISTING_QUERY: 'mock-blog-query',
    POST_BY_SLUG_QUERY: 'mock-post-query',
    getBlogListingCache: mockGetBlogListingCache,
    setBlogListingCache: mockSetBlogListingCache,
    getPostCache: mockGetPostCache,
    setPostCache: mockSetPostCache,
    classifySanityError: actual.classifySanityError,
    isBlogListingResult: actual.isBlogListingResult,
    isRenderableImageSource: actual.isRenderableImageSource,
    isSanityPost: actual.isSanityPost,
    isSanityPostPreview: actual.isSanityPostPreview,
  };
});

// Mock SanityResponsiveImage to avoid @sanity/image-url parsing real asset refs
vi.mock('../../components/SanityResponsiveImage', () => ({
  default: ({ alt, className }: { alt: string; className?: string }) => (
    <img src="https://mock-image.jpg" alt={alt} className={className} />
  ),
}));

// Mock the routeManifest used by Blog page
vi.mock('../../utils/routeManifest', () => ({
  prefetchBlogPostChunk: vi.fn(),
  prefetchRoute: vi.fn(),
}));

// The build-time listing the page renders first. Empty by default, so the
// suites below exercise the fetch-driven states exactly as a fresh checkout
// without generated data would; the "Build-time listing" suite seeds it.
const { seed, mockIsPrerender } = vi.hoisted(() => ({
  seed: { posts: [] as unknown[] },
  mockIsPrerender: vi.fn(() => false),
}));
vi.mock('../../data/blogListing', () => ({
  get BLOG_LISTING_SEED() {
    return seed.posts;
  },
}));
vi.mock('../../utils/prerender', () => ({ isPrerender: mockIsPrerender }));
vi.mock('gsap/ScrollTrigger', async () => (await import('../../test/gsapMock')).createScrollTriggerMock());

import Blog from '../../pages/Blog';
import { launcherClearanceRegions } from '../../components/chat/launcherClearance';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const mockPosts = [
  {
    _id: 'post-1',
    title: 'Building AI Systems on AWS',
    slug: { current: 'building-ai-systems' },
    excerpt: 'A deep dive into building production AI systems on AWS.',
    category: 'Technology',
    publishedAt: '2026-01-15',
    readingTime: 8,
    isFeatured: true,
    image: { asset: { _id: 'img-1', url: 'https://example.com/img1.jpg' }, alt: 'AI Systems' },
    tags: [
      { _id: 'tag-1', title: 'AI', slug: { current: 'ai' } },
      { _id: 'tag-2', title: 'AWS', slug: { current: 'aws' } },
    ],
    series: null,
    seriesOrder: null,
  },
  {
    _id: 'post-2',
    title: 'Leadership Lessons from Special Operations',
    slug: { current: 'leadership-lessons' },
    excerpt: 'What I learned about leadership during my time in the military.',
    category: 'Leadership',
    publishedAt: '2026-01-10',
    readingTime: 6,
    isFeatured: false,
    image: null,
    tags: [{ _id: 'tag-3', title: 'Leadership', slug: { current: 'leadership' } }],
    series: null,
    seriesOrder: null,
  },
  {
    _id: 'post-3',
    title: 'Cloud Architecture Part 1',
    slug: { current: 'cloud-arch-part-1' },
    excerpt: 'Introduction to modern cloud architecture patterns.',
    category: 'Technology',
    publishedAt: '2026-01-05',
    readingTime: 10,
    isFeatured: false,
    image: null,
    tags: [],
    series: {
      _id: 'series-1',
      title: 'Cloud Architecture Series',
      slug: { current: 'cloud-architecture' },
      description: 'A multi-part series on cloud architecture.',
    },
    seriesOrder: 1,
  },
];

const renderBlog = (route = '/blog') => {
  return render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[route]}>
        <Blog />
      </MemoryRouter>
    </HelmetProvider>,
  );
};

/** The router's current search string, and a Back button, beside the page. */
const RouterProbe = () => {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="router-search">{location.search}</output>
      <button type="button" onClick={() => navigate(-1)}>
        Router back
      </button>
    </>
  );
};

const renderBlogWithProbe = (entries: string[]) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
        <Blog />
        <RouterProbe />
      </MemoryRouter>
    </HelmetProvider>,
  );

/**
 * Types into a field one key at a time with nothing flushed between keys, as
 * an agent driving the page (or a fast typist) does: each key sees the field's
 * value as the previous key left it.
 */
const typeWithoutPause = (field: HTMLInputElement, text: string) => {
  act(() => {
    for (const char of text) fireEvent.change(field, { target: { value: field.value + char } });
  });
};

/** The article element wrapping a card, addressed by its visible title. */
const cardFor = (title: string): HTMLElement => {
  const card = screen.getByText(title).closest('article');
  if (!card) throw new Error(`No card found for "${title}"`);
  return card;
};

/** Wait past the hover-intent delay without asserting anything in the meantime. */
const waitPastHoverIntent = () => new Promise((resolve) => setTimeout(resolve, 250));

/** A full post that satisfies isSanityPost, as the hover prefetch expects. */
const validFullPost = {
  _id: 'post-1',
  title: 'Building AI Systems on AWS',
  slug: { current: 'building-ai-systems' },
  excerpt: 'A deep dive into building production AI systems on AWS.',
  category: 'Technology',
  publishedAt: '2026-01-15',
  body: [],
};

/** Route the listing query and the hover-prefetch query to separate payloads. */
const mockFetchRoutes = (postPayload: unknown, posts: unknown[] = mockPosts) => {
  mockFetch.mockImplementation(async (query: string) =>
    query === 'mock-post-query' ? postPayload : { posts, tags: [], series: [] },
  );
};

/** A category filter: a link in the Categories nav, distinct from the category labels on the cards. */
const categoryLink = (name: string) =>
  within(screen.getByRole('navigation', { name: 'Categories' })).getByRole('link', { name });

describe('Blog Page Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed.posts = [];
    mockIsPrerender.mockReturnValue(false);
    mockGetBlogListingCache.mockReturnValue(null);
    mockGetPostCache.mockReturnValue(null);
    mockFetch.mockResolvedValue({ posts: mockPosts, tags: [], series: [] });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Hero', () => {
    it('plays the CSS hero entrance: the h1, then the summary, then the edge label, in the first render', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      const { container } = renderBlog();
      const intro = container.querySelector('[data-hero-intro]')!;
      expect(intro).not.toBeNull();
      expect(intro).toContainElement(screen.getByRole('heading', { level: 1 }));
      expect(intro.querySelector('[data-aio-summary]')).not.toBeNull();
      const staged = [...intro.querySelectorAll<HTMLElement>('[data-intro]')];
      expect(staged.map((el) => el.style.getPropertyValue('--i'))).toEqual(['1']);
      // Nothing is hidden by the markup itself: the start state lives only in the CSS keyframes.
      expect(intro.querySelector('[style*="opacity"]')).toBeNull();
      // The listing stays outside the entrance.
      expect(intro).not.toContainElement(screen.getByRole('status'));
    });
  });

  describe('Initial rendering with Sanity data', () => {
    it('shows loading skeletons while fetching', () => {
      // Keep the fetch pending
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlog();

      expect(screen.getByRole('status')).toHaveTextContent('Loading articles');
    });

    it('renders all blog posts after data loads', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      expect(screen.getByText('Leadership Lessons from Special Operations')).toBeInTheDocument();
      expect(screen.getByText('Cloud Architecture Part 1')).toBeInTheDocument();
    });

    it('renders post excerpts', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('A deep dive into building production AI systems on AWS.')).toBeInTheDocument();
      });
    });

    it('renders category labels for each post', async () => {
      renderBlog();

      await waitFor(() => {
        // "Technology" appears in the filter button AND in the post cards (2 posts),
        // plus possibly in "Read Article" links. Count should be >= 3
        const techLabels = screen.getAllByText('Technology');
        expect(techLabels.length).toBeGreaterThanOrEqual(3);
      });

      // "Leadership" appears as both a filter button and a post category label
      const leadershipLabels = screen.getAllByText('Leadership');
      expect(leadershipLabels.length).toBeGreaterThanOrEqual(2);
    });

    it('renders post tags as links', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('AI')).toBeInTheDocument();
      });

      const aiTag = screen.getByRole('link', { name: 'AI' });
      expect(aiTag).toHaveAttribute('href', '/blog?tag=ai');
    });

    it('renders "Read Article" links for each post', async () => {
      renderBlog();

      await waitFor(() => {
        const readLinks = screen.getAllByText('Read Article');
        expect(readLinks).toHaveLength(3);
      });
    });

    it('caches the blog listing data after fetching', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      expect(mockSetBlogListingCache).toHaveBeenCalledWith({
        posts: mockPosts,
        tags: [],
        series: [],
      });
    });

    it('uses cached data when available instead of fetching', async () => {
      mockGetBlogListingCache.mockReturnValue({ posts: mockPosts, tags: [], series: [] });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      expect(mockFetch).not.toHaveBeenCalled();
    });
  });

  describe('Category filtering', () => {
    it('renders dynamically derived category filter links', async () => {
      renderBlog();

      // The category buttons are derived from the fetched posts and mount a tick
      // after the always-present "All" button, so assert all three inside the same
      // waitFor — a synchronous check on "Technology"/"Leadership" races the async
      // derivation and flakes on slower CI runners.
      await waitFor(() => {
        expect(categoryLink('All')).toBeInTheDocument();
        expect(categoryLink('Technology')).toBeInTheDocument();
        expect(categoryLink('Leadership')).toBeInTheDocument();
      });
    });

    it('filters posts when a category link is clicked', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      await user.click(categoryLink('Leadership'));

      await waitFor(() => {
        expect(screen.getByText('Leadership Lessons from Special Operations')).toBeInTheDocument();
      });

      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
    });

    it('shows active filter chip when a category is selected', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      await user.click(categoryLink('Technology'));

      await waitFor(() => {
        expect(screen.getByText('Active filters:')).toBeInTheDocument();
      });
    });

    it('removes category filter when the filter chip is clicked', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      await user.click(categoryLink('Leadership'));

      await waitFor(() => {
        expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
      });

      // Click "All" to clear the filter
      await user.click(categoryLink('All'));

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
    });
  });

  describe('Heading outline', () => {
    /** Levels of the headings inside <main>'s listing, in document order. */
    const levels = (container: HTMLElement) =>
      [...container.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => Number(h.tagName[1]));

    it('steps from the page h1 to a hidden h2 before the h3 post titles', async () => {
      const { container } = renderBlog();
      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const index = screen.getByRole('heading', { level: 2, name: 'Essay index' });
      expect(index).toHaveClass('sr-only');
      expect(index).toHaveAttribute('id', 'essay-index');
      // No level is skipped on the way down to the cards.
      const outline = levels(container);
      expect(outline.slice(0, 3)).toEqual([1, 2, 3]);
      outline.forEach((level, i) => {
        if (i > 0) expect(level - outline[i - 1]).toBeLessThanOrEqual(1);
      });
    });

    it('gives that place to the series title under a series filter', async () => {
      renderBlog('/blog?series=cloud-architecture');
      await waitFor(() => {
        expect(screen.getByRole('heading', { level: 2, name: 'Cloud Architecture Series' })).toBeInTheDocument();
      });
      expect(screen.queryByRole('heading', { name: 'Essay index' })).not.toBeInTheDocument();
    });
  });

  describe('Series filtering via URL', () => {
    it('filters posts by series when ?series= param is present', async () => {
      renderBlog('/blog?series=cloud-architecture');

      await waitFor(() => {
        expect(screen.getByText('Cloud Architecture Part 1')).toBeInTheDocument();
      });

      // Non-series posts should not be visible
      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
      expect(screen.queryByText('Leadership Lessons from Special Operations')).not.toBeInTheDocument();
    });

    it('shows series context banner when filtering by series', async () => {
      renderBlog('/blog?series=cloud-architecture');

      await waitFor(() => {
        expect(screen.getByText('Cloud Architecture Series')).toBeInTheDocument();
      });

      expect(screen.getByText('A multi-part series on cloud architecture.')).toBeInTheDocument();

      expect(screen.getByText('1 post in this series')).toBeInTheDocument();
    });
  });

  describe('Search filtering', () => {
    it('filters posts by search query', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText('Search articles...');
      await user.type(searchInput, 'leadership');

      await waitFor(() => {
        expect(screen.getByText('Leadership Lessons from Special Operations')).toBeInTheDocument();
      });

      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
    });
  });

  describe('Search box typing', () => {
    it('keeps every key typed without a pause, and writes the whole word to ?q=', async () => {
      renderBlogWithProbe(['/blog']);
      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
      const field = screen.getByRole('searchbox', { name: 'Search blog articles' }) as HTMLInputElement;

      typeWithoutPause(field, 'leadership');

      expect(field).toHaveValue('leadership');
      await waitFor(() => {
        expect(screen.getByTestId('router-search')).toHaveTextContent('?q=leadership');
      });
      expect(field).toHaveValue('leadership');
      expect(screen.getByText('Leadership Lessons from Special Operations')).toBeInTheDocument();
      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();
    });

    it('keeps the typed search when a category is chosen right after typing', async () => {
      renderBlogWithProbe(['/blog']);
      await waitFor(() => {
        expect(categoryLink('Leadership')).toBeInTheDocument();
      });
      const field = screen.getByRole('searchbox', { name: 'Search blog articles' }) as HTMLInputElement;

      act(() => {
        for (const char of 'special') fireEvent.change(field, { target: { value: field.value + char } });
        fireEvent.click(categoryLink('Leadership'));
      });

      await waitFor(() => {
        expect(screen.getByTestId('router-search')).toHaveTextContent('?q=special&category=Leadership');
      });
      expect(field).toHaveValue('special');
    });

    it('shows the search of the entry Back returns to', async () => {
      const user = userEvent.setup();
      renderBlogWithProbe(['/blog?q=cloud', '/blog?q=leadership']);
      const field = await screen.findByRole('searchbox', { name: 'Search blog articles' });
      expect(field).toHaveValue('leadership');

      await user.click(screen.getByRole('button', { name: 'Router back' }));

      await waitFor(() => {
        expect(screen.getByTestId('router-search')).toHaveTextContent('?q=cloud');
      });
      expect(field).toHaveValue('cloud');
      expect(screen.getByText('Cloud Architecture Part 1')).toBeInTheDocument();
    });

    it('empties the box from the search chip and from Clear filters', async () => {
      const user = userEvent.setup();
      renderBlogWithProbe(['/blog?q=zzz']);
      const field = await screen.findByRole('searchbox', { name: 'Search blog articles' });
      expect(field).toHaveValue('zzz');

      await user.click(screen.getByRole('button', { name: 'Clear search: zzz' }));
      expect(field).toHaveValue('');
      await waitFor(() => {
        expect(screen.getByTestId('router-search')).toBeEmptyDOMElement();
      });

      await user.type(field, 'nomatch');
      await user.click(await screen.findByText('Clear filters'));
      expect(field).toHaveValue('');
      await waitFor(() => {
        expect(screen.getByTestId('router-search')).toBeEmptyDOMElement();
      });
    });
  });

  describe('Empty and error states', () => {
    it('shows empty state message when no posts match filters', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const searchInput = screen.getByPlaceholderText('Search articles...');
      await user.type(searchInput, 'xyznonexistent');

      await waitFor(() => {
        expect(screen.getByText('No posts match your filters.')).toBeInTheDocument();
      });

      // Clear filters button should be visible
      expect(screen.getByText('Clear filters')).toBeInTheDocument();
    });

    it('shows error state when fetch fails', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Unable to load posts')).toBeInTheDocument();
      });

      expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
    });

    it('retries fetching when Try Again is clicked after error', async () => {
      const user = userEvent.setup();
      mockFetch.mockRejectedValueOnce(new Error('Network error'));
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Unable to load posts')).toBeInTheDocument();
      });

      // Now resolve successfully on retry
      mockFetch.mockResolvedValueOnce({ posts: mockPosts, tags: [], series: [] });
      await user.click(screen.getByRole('button', { name: /try again/i }));

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
    });

    it('shows "no posts yet" when the Sanity response returns empty posts', async () => {
      mockFetch.mockResolvedValue({ posts: [], tags: [], series: [] });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('No posts yet. Check back soon!')).toBeInTheDocument();
      });
    });
  });

  describe('SEO metadata', () => {
    it('sets the page title to Blog', async () => {
      renderBlog();

      await vi.waitFor(() => {
        expect(document.title).toBe('Blog | Christian Perez');
      });
    });
  });

  describe('Status live region', () => {
    // One region has to survive every branch. When the loading grid carried the
    // page's only role="status" it unmounted the moment results arrived, so a
    // screen reader heard nothing about the result count, a live filter change,
    // an empty result or a failed load.
    it('reports the result count once the listing loads', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('3 articles');
      });
    });

    it('reports the new count as the visitor types in the search box', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('3 articles');
      });

      await user.type(screen.getByPlaceholderText('Search articles...'), 'leadership');

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('1 article');
      });
    });

    it('reports when no post matches the active filters', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('3 articles');
      });

      await user.type(screen.getByPlaceholderText('Search articles...'), 'xyznonexistent');

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('No articles match the current filters.');
      });
    });

    it('reports a failed load, which the error block alone never announced', async () => {
      mockFetch.mockRejectedValue(new Error('Network error'));
      renderBlog();

      await waitFor(() => {
        expect(screen.getByRole('status')).toHaveTextContent('Unable to load posts.');
      });
    });
  });

  describe('Filter accessibility', () => {
    it('marks the active category with aria-current', async () => {
      const user = userEvent.setup();
      renderBlog();

      await waitFor(() => {
        expect(categoryLink('Technology')).toBeInTheDocument();
      });

      expect(categoryLink('All')).toHaveAttribute('aria-current', 'page');
      expect(categoryLink('Technology')).not.toHaveAttribute('aria-current');

      await user.click(categoryLink('Technology'));

      await waitFor(() => {
        expect(categoryLink('Technology')).toHaveAttribute('aria-current', 'page');
      });
      expect(categoryLink('All')).not.toHaveAttribute('aria-current');
    });

    it('names each active-filter chip with the removal it performs', async () => {
      renderBlog('/blog?category=Technology&tag=ai&q=deep');

      await waitFor(() => {
        expect(screen.getByText('Active filters:')).toBeInTheDocument();
      });

      // Without the labels the close icon is aria-hidden, so each chip announces
      // as its bare value - identical to the button that APPLIES that filter.
      expect(screen.getByRole('button', { name: 'Remove category filter: Technology' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove tag filter: ai' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Clear search: deep' })).toBeInTheDocument();
    });

    it('names the series chip with the series title rather than the URL slug', async () => {
      renderBlog('/blog?series=cloud-architecture');

      await waitFor(() => {
        expect(screen.getByText('Cloud Architecture Part 1')).toBeInTheDocument();
      });

      expect(
        screen.getByRole('button', { name: 'Remove series filter: Cloud Architecture Series' }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/Series: cloud-architecture/)).not.toBeInTheDocument();
    });

    it('removes the category filter from the chip itself', async () => {
      const user = userEvent.setup();
      renderBlog('/blog?category=Leadership');

      await waitFor(() => {
        expect(screen.getByText('Leadership Lessons from Special Operations')).toBeInTheDocument();
      });
      expect(screen.queryByText('Building AI Systems on AWS')).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Remove category filter: Leadership' }));

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
    });

    it('links each category to the URL its click produces, keeping the search and dropping the tag', async () => {
      renderBlog('/blog?category=Technology&tag=ai&q=deep');

      await waitFor(() => {
        expect(categoryLink('Leadership')).toBeInTheDocument();
      });

      expect(categoryLink('Leadership')).toHaveAttribute('href', '/blog?category=Leadership&q=deep');
      expect(categoryLink('All')).toHaveAttribute('href', '/blog?q=deep');
      expect(categoryLink('Technology')).toHaveAttribute('href', '/blog?category=Technology&q=deep');
    });

    it('leaves tracking parameters out of the category links, as the prerendered markup has them', async () => {
      renderBlog('/blog?utm_source=newsletter&q=deep');

      await waitFor(() => {
        expect(categoryLink('Leadership')).toBeInTheDocument();
      });

      expect(categoryLink('Leadership')).toHaveAttribute('href', '/blog?q=deep&category=Leadership');
      expect(categoryLink('All')).toHaveAttribute('href', '/blog?q=deep');
    });

    it('makes the search a GET form to /blog?q= that carries the chosen filters', async () => {
      renderBlog('/blog?category=Technology&series=cloud-architecture');

      const form = await screen.findByRole('search');
      expect(form).toHaveAttribute('action', '/blog');
      expect(form).toHaveAttribute('method', 'get');
      expect(within(form).getByRole('searchbox', { name: 'Search blog articles' })).toHaveAttribute('name', 'q');
      const hidden = Object.fromEntries(
        Array.from(form.querySelectorAll<HTMLInputElement>('input[type="hidden"]')).map((i) => [i.name, i.value]),
      );
      expect(hidden).toEqual({ category: 'Technology', series: 'cloud-architecture' });
    });

    // On a phone the field spans the screen and passes under the launcher's corner.
    it('keeps the chat launcher off the search field', async () => {
      const { unmount } = renderBlog('/blog');

      const form = await screen.findByRole('search');
      expect(launcherClearanceRegions()).toContain(form);
      // In the markup too, for the launcher's first measurement on a hydrating load.
      expect(form).toHaveAttribute('data-launcher-clearance');

      unmount();
      expect(launcherClearanceRegions()).not.toContain(form);
    });

    it('gives every filter control at least a 44px tap target', async () => {
      renderBlog('/blog?category=Technology');

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const controls = [
        categoryLink('All'),
        screen.getByRole('button', { name: 'Remove category filter: Technology' }),
        screen.getByRole('button', { name: 'Clear all' }),
        screen.getByRole('link', { name: 'AI' }),
      ];

      for (const control of controls) {
        expect(control.className).toContain('min-h-[44px]');
        expect(control.className).toContain('touch-manipulation');
      }
    });
  });

  describe('Post card links', () => {
    it('names the card link with the post title alone', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      expect(screen.getByRole('link', { name: 'Building AI Systems on AWS' })).toHaveAttribute(
        'href',
        '/blog/building-ai-systems',
      );
      // The excerpt sits inside that link; without the aria-label it joins the
      // accessible name and the link announces as the whole card.
      expect(screen.queryByRole('link', { name: /A deep dive into building production/ })).not.toBeInTheDocument();
    });

    it('keeps the duplicate Read Article link out of the tree and the tab order', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getAllByText('Read Article')).toHaveLength(3);
      });

      // Same href as the card link, so exposing it doubles every card's stops.
      expect(screen.queryAllByRole('link', { name: /read article/i })).toHaveLength(0);
      for (const link of screen.getAllByText('Read Article')) {
        expect(link).toHaveAttribute('tabindex', '-1');
      }
    });
  });

  describe('Cover image guard', () => {
    it('renders the cover when the asset is renderable', async () => {
      renderBlog();

      await waitFor(() => {
        expect(screen.getByAltText('AI Systems')).toBeInTheDocument();
      });
    });

    it('falls back to the placeholder when the asset cannot be parsed', async () => {
      // `{ asset: {} }` is truthy but unparseable: @sanity/image-url throws on it,
      // and a throw during render blanks all of /blog through the ErrorBoundary.
      mockFetch.mockResolvedValue({
        posts: [{ ...mockPosts[0], image: { asset: {} } }],
        tags: [],
        series: [],
      });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      expect(screen.queryByAltText('AI Systems')).not.toBeInTheDocument();
      expect(cardFor('Building AI Systems on AWS').querySelector('[data-material-icon="article"]')).not.toBeNull();
    });
  });

  describe('Hover prefetch', () => {
    it('waits for hover intent before pulling the full article', async () => {
      const user = userEvent.setup();
      mockFetchRoutes(validFullPost);
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
      expect(mockFetch).toHaveBeenCalledTimes(1);

      await user.hover(cardFor('Building AI Systems on AWS'));
      // A pointer merely crossing a card must not cost a whole document.
      expect(mockFetch).toHaveBeenCalledTimes(1);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(2);
      });
      expect(mockFetch).toHaveBeenLastCalledWith('mock-post-query', { slug: 'building-ai-systems' });
    });

    it('cancels the prefetch when the pointer leaves before the delay elapses', async () => {
      const user = userEvent.setup();
      mockFetchRoutes(validFullPost);
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const card = cardFor('Building AI Systems on AWS');
      await user.hover(card);
      await user.unhover(card);
      await waitPastHoverIntent();

      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    it('caches a prefetched article that passes the shape guard', async () => {
      const user = userEvent.setup();
      mockFetchRoutes(validFullPost);
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      await user.hover(cardFor('Building AI Systems on AWS'));

      await waitFor(() => {
        expect(mockSetPostCache).toHaveBeenCalledWith('building-ai-systems', validFullPost);
      });
    });

    it('refuses to cache a prefetched article whose shape drifted', async () => {
      // BlogPost renders a cache hit without revalidating, so an unguarded write
      // here is how a drifted payload reaches render on the hover-then-click path.
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const user = userEvent.setup();
      mockFetchRoutes({ _id: 'post-1', title: 'Building AI Systems on AWS' });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      await user.hover(cardFor('Building AI Systems on AWS'));

      await waitFor(() => {
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining('prefetch_shape_invalid'),
          expect.objectContaining({ slug: 'building-ai-systems' }),
        );
      });
      expect(mockSetPostCache).not.toHaveBeenCalled();
    });

    it('logs a failed prefetch and lets the card try again', async () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const user = userEvent.setup();
      mockFetch.mockImplementation(async (query: string) => {
        if (query === 'mock-post-query') throw new Error('Failed to fetch');
        return { posts: mockPosts, tags: [], series: [] };
      });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });

      const card = cardFor('Building AI Systems on AWS');
      await user.hover(card);

      await waitFor(() => {
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining('prefetch_failed'),
          expect.objectContaining({ slug: 'building-ai-systems', kind: 'network' }),
        );
      });

      // The slug is unmarked on failure, so a transient error does not kill this
      // card's prefetch for the rest of the visit.
      await user.unhover(card);
      await user.hover(card);

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalledTimes(3);
      });
    });

    it('stops prefetching once the per-visit ceiling is reached', async () => {
      const user = userEvent.setup();
      const manyPosts = Array.from({ length: 8 }, (_, i) => ({
        _id: `bulk-${i}`,
        title: `Bulk Post ${i}`,
        slug: { current: `bulk-post-${i}` },
        excerpt: `Excerpt ${i}`,
        category: 'Technology',
        publishedAt: '2026-01-01',
        image: null,
        tags: [],
        series: null,
        seriesOrder: null,
      }));
      mockFetchRoutes(validFullPost, manyPosts);
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Bulk Post 0')).toBeInTheDocument();
      });

      for (let i = 0; i < 6; i += 1) {
        await user.hover(cardFor(`Bulk Post ${i}`));
        await waitFor(() => {
          expect(mockFetch).toHaveBeenCalledTimes(i + 2);
        });
      }

      // The seventh card is refused: one sweep must not pull the whole corpus of
      // article bodies into a cache that has no size cap.
      await user.hover(cardFor('Bulk Post 6'));
      await waitPastHoverIntent();

      expect(mockFetch).toHaveBeenCalledTimes(7);
    });
  });

  describe('Single batched listing fetch', () => {
    // The GROQ-shape tests in src/sanity/queries.noNPlusOne.test.ts prove the
    // listing query dereferences tags and series in-query. Only a render proves
    // the page ISSUES that query once instead of once per card, and only a
    // growing corpus makes the difference visible: an N+1 regression looks like
    // a rounding error at three posts and like an outage at a hundred.
    const bulkPosts = (count: number) =>
      Array.from({ length: count }, (_, i) => ({
        ...mockPosts[1],
        _id: `bulk-${i}`,
        title: `Bulk Post ${i}`,
        slug: { current: `bulk-post-${i}` },
        excerpt: `Excerpt ${i}`,
        tags: [],
      }));

    it.each([1, 10, 100])('fetches once for a listing of %i posts', async (count) => {
      mockFetch.mockResolvedValue({ posts: bulkPosts(count), tags: [], series: [] });
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText(`Bulk Post ${count - 1}`)).toBeInTheDocument();
      });

      // No hover is fired, so the prefetch path cannot account for a second call:
      // anything above one is the listing fetching per post.
      expect(mockFetch.mock.calls).toHaveLength(1);
    });
  });

  describe('Listing fetch lifecycle and reporting', () => {
    it('passes an abort signal so navigating away cancels the request', async () => {
      renderBlog();

      await waitFor(() => {
        expect(mockFetch).toHaveBeenCalled();
      });

      expect(mockFetch).toHaveBeenCalledWith(
        'mock-blog-query',
        {},
        expect.objectContaining({ signal: expect.any(AbortSignal) }),
      );
    });

    it('drops only the drifted post, still renders the rest, and names what it dropped', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockResolvedValue({
        posts: [mockPosts[0], { _id: 'broken', title: 'Missing every other required field' }],
        tags: [],
        series: [],
      });
      renderBlog();

      // One bad document must cost one card, not the whole index.
      await waitFor(() => {
        expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
      });
      expect(screen.queryByText('Unable to load posts')).not.toBeInTheDocument();

      // The HTTP call succeeded, so this report is the only signal an operator
      // gets. It has to name the document, or triage means diffing the dataset.
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('shape_validation_failed'),
        expect.objectContaining({ droppedIds: ['broken'] }),
      );
    });

    it('falls back to the error state only when no post survives validation', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockResolvedValue({
        posts: [{ _id: 'broken-1' }, { _id: 'broken-2' }],
        tags: [],
        series: [],
      });
      renderBlog();

      // Nothing to partially render, and the failure is deterministic, so this
      // is the one drift case that is still a page-level error.
      await waitFor(() => {
        expect(screen.getByText('Unable to load posts')).toBeInTheDocument();
      });
    });

    it('records an error capture when the listing fetch fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockRejectedValue(new Error('Network error'));
      renderBlog();

      await waitFor(() => {
        expect(screen.getByText('Unable to load posts')).toBeInTheDocument();
      });

      // log.error alone never leaves the browser (its Sentry gate tests the
      // redacted clone with instanceof Error). captureError is the path that
      // reaches RUM; with no app monitor configured it falls back to this
      // scoped line, so asserting it proves the capture path ran.
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('[RUM] uncaught_error'),
        expect.objectContaining({ scope: 'Blog', kind: 'network' }),
      );
    });
  });
  describe('Build-time listing', () => {
    beforeEach(() => {
      seed.posts = mockPosts;
    });

    it('renders every card and its link in the first render, before Sanity answers', () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      const { container } = renderBlog();

      // Synchronously: no skeleton, no loading announcement.
      expect(screen.getByRole('status')).toHaveTextContent('3 articles');
      expect(container.querySelector('[aria-hidden="true"].animate-pulse')).toBeNull();
      for (const post of mockPosts) {
        expect(screen.getByRole('link', { name: post.title })).toHaveAttribute('href', `/blog/${post.slug.current}`);
      }
    });

    it('lists every build-time post in the CollectionPage JSON-LD', async () => {
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlog();

      await waitFor(() => {
        const ld = [...document.querySelectorAll('script[type="application/ld+json"]')]
          .map((script) => script.textContent)
          .join('\n');
        expect(ld).toContain('https://thechrisgrey.com/blog/leadership-lessons');
      });
    });

    it('keeps the cards when the background revalidation returns the same listing', async () => {
      renderBlog();
      const card = screen.getByText('Leadership Lessons from Special Operations');

      await waitFor(() => expect(mockSetBlogListingCache).toHaveBeenCalled());
      // Same node: nothing re-rendered, nothing moved.
      expect(screen.getByText('Leadership Lessons from Special Operations')).toBe(card);
      expect(ScrollTrigger.refresh).not.toHaveBeenCalled();
    });

    it('shows a newer post from Sanity and re-measures the scroll triggers', async () => {
      // The listing brings no GSAP of its own; the visitor came from a page that did.
      await import('../../utils/gsap');
      const newer = {
        ...mockPosts[1],
        _id: 'post-new',
        title: 'A Post Published After the Build',
        slug: { current: 'after-the-build' },
        publishedAt: '2026-02-01',
      };
      mockFetch.mockResolvedValue({ posts: [newer, ...mockPosts] });
      renderBlog();

      expect(await screen.findByText('A Post Published After the Build')).toBeInTheDocument();
      expect(ScrollTrigger.refresh).toHaveBeenCalledTimes(1);
    });

    it('keeps the build-time cards, with no error page, when the revalidation fails', async () => {
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      mockFetch.mockRejectedValue(new Error('Network error'));
      renderBlog();

      // The failure is still reported...
      await waitFor(() =>
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('[RUM] uncaught_error'),
          expect.objectContaining({ scope: 'Blog', kind: 'network', revalidating: true }),
        ),
      );
      // ...but the reader keeps the index.
      expect(screen.queryByText('Unable to load posts')).not.toBeInTheDocument();
      expect(screen.getByText('Building AI Systems on AWS')).toBeInTheDocument();
    });

    it('does not fetch during the prerender crawl, which must match the server render', () => {
      mockIsPrerender.mockReturnValue(true);
      renderBlog();
      expect(mockFetch).not.toHaveBeenCalled();
    });
  });
});
