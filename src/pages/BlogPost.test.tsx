import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter, Route, Routes, StaticRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';

const { mockFetch, mockGetPostCache, mockSetPostCache, mockIsPrerender, mockCaptureError } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockGetPostCache: vi.fn().mockReturnValue(null),
  mockSetPostCache: vi.fn(),
  mockIsPrerender: vi.fn(() => false),
  mockCaptureError: vi.fn(),
}));

vi.mock('../sanity', async () => {
  // Keep the real shape guard and error classifier so the failure branches are
  // reached the way production reaches them.
  const actual = await vi.importActual<typeof import('../sanity')>('../sanity');
  return {
    client: { fetch: mockFetch },
    urlFor: () => ({ width: () => ({ height: () => ({ auto: () => ({ quality: () => ({ url: () => '' }) }) }) }) }),
    portableTextComponents: {},
    POST_BY_SLUG_QUERY: 'mock-post-query',
    getPostCache: mockGetPostCache,
    setPostCache: mockSetPostCache,
    classifySanityError: actual.classifySanityError,
    isSanityPost: actual.isSanityPost,
  };
});

vi.mock('../utils/prerender', () => ({ isPrerender: mockIsPrerender }));

vi.mock('../utils/rum', async () => {
  const actual = await vi.importActual<typeof import('../utils/rum')>('../utils/rum');
  return { ...actual, isRumInitialized: true, captureError: mockCaptureError };
});

// Stand-in for the real <SEO>, whose effect is what sets
// window.__PRERENDER_READY__ — rendering it at all is the behaviour under test.
vi.mock('../components/SEO', () => ({
  SEO: ({ noindex }: { noindex?: boolean }) => <div data-testid="seo" data-noindex={noindex ? 'true' : 'false'} />,
}));

import BlogPost from './BlogPost';

const renderBlogPost = (slug = 'a-real-post') =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/blog/${slug}`]}>
        <Routes>
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('BlogPost failure branches', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPostCache.mockReturnValue(null);
    mockIsPrerender.mockReturnValue(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('prerender safety', () => {
    it('still emits noindex metadata for a visitor who lands on a missing post', async () => {
      mockFetch.mockResolvedValue(null);
      renderBlogPost('missing-post');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /article not found/i })).toBeInTheDocument();
      });
      expect(screen.getByTestId('seo')).toHaveAttribute('data-noindex', 'true');
    });

    it('withholds the prerender ready signal when a real post 404s during the crawl', async () => {
      // <SEO> sets window.__PRERENDER_READY__, the crawl's only readiness gate.
      // Rendering it here would snapshot a noindex "Article Not Found" page into
      // dist/blog/<slug>.html for a post the sitemap still advertises.
      mockIsPrerender.mockReturnValue(true);
      mockFetch.mockResolvedValue(null);
      renderBlogPost('a-real-post');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /article not found/i })).toBeInTheDocument();
      });
      expect(screen.queryByTestId('seo')).not.toBeInTheDocument();
    });

    it('withholds the prerender ready signal when the build-time fetch fails', async () => {
      mockIsPrerender.mockReturnValue(true);
      mockFetch.mockRejectedValue(new Error('Sanity 503'));
      renderBlogPost('a-real-post');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /unable to load article/i })).toBeInTheDocument();
      });
      expect(screen.queryByTestId('seo')).not.toBeInTheDocument();
    });
  });

  describe('first paint of a prerendered post', () => {
    // The prerendered page carries the post as a JSON data block after #root
    // (scripts/prerender.js). The route boots with createRoot, so its first
    // commit replaces the snapshot: that commit must already be the article.
    const buildCopy = {
      _id: 'post-1',
      title: 'From Keating to Coding',
      slug: { current: 'a-real-post' },
      excerpt: 'How a medic learned to ship software.',
      category: 'Veterans',
      publishedAt: '2026-01-15T12:00:00Z',
      body: [{ _type: 'block', _key: 'k1', children: [{ _type: 'span', text: 'Build-time body' }] }],
    };

    const embedPost = (post: object, slug = 'a-real-post') => {
      const block = document.createElement('script');
      block.type = 'application/json';
      block.id = '__post-data';
      block.dataset.slug = slug;
      block.textContent = JSON.stringify(post).replace(/</g, '\\u003c');
      document.body.appendChild(block);
    };

    const deferred = <T,>() => {
      let resolve!: (value: T) => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
      });
      return { promise, resolve, reject };
    };

    afterEach(() => {
      document.getElementById('__post-data')?.remove();
      delete window.__PRERENDER_POST_DATA__;
    });

    it('renders the article on the first commit, with no loading skeleton', () => {
      embedPost(buildCopy);
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlogPost();

      expect(screen.getByRole('heading', { level: 1, name: 'From Keating to Coding' })).toBeInTheDocument();
      expect(screen.queryByRole('status', { name: /loading article/i })).not.toBeInTheDocument();
    });

    it("names the essay's Markdown copy in the head", async () => {
      embedPost(buildCopy);
      mockFetch.mockReturnValue(new Promise(() => {}));
      const { unmount } = renderBlogPost();

      const alternate = () => document.head.querySelector('link[rel="alternate"][type="text/markdown"]');
      await waitFor(() => {
        expect(alternate()).toHaveAttribute('href', 'https://thechrisgrey.com/blog/a-real-post.md');
      });
      expect(document.head.querySelectorAll('link[rel="alternate"][type="text/markdown"]')).toHaveLength(1);
      unmount();
      await waitFor(() => expect(alternate()).toBeNull());
    });

    it('revalidates in the background and swaps in the live post without a loading state', async () => {
      embedPost(buildCopy);
      const live = deferred<object>();
      mockFetch.mockReturnValue(live.promise);
      renderBlogPost();

      expect(mockFetch).toHaveBeenCalledWith('mock-post-query', { slug: 'a-real-post' }, expect.anything());
      expect(screen.queryByRole('status', { name: /loading article/i })).not.toBeInTheDocument();

      const updated = { ...buildCopy, title: 'From Keating to Coding (revised)' };
      live.resolve(updated);
      expect(await screen.findByRole('heading', { level: 1, name: updated.title })).toBeInTheDocument();
      expect(mockSetPostCache).toHaveBeenCalledWith('a-real-post', updated);
      // The build-time copy is spent: a later visit in this tab uses the cache or the network.
      expect(document.getElementById('__post-data')).toBeNull();
    });

    it('keeps the build-time article on screen when the revalidation fails', async () => {
      embedPost(buildCopy);
      mockFetch.mockRejectedValue(new Error('Sanity 503'));
      renderBlogPost();

      await waitFor(() => {
        expect(mockCaptureError).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({ event: 'fetch_failed', revalidating: true }),
        );
      });
      expect(screen.getByRole('heading', { level: 1, name: 'From Keating to Coding' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: /unable to load article/i })).not.toBeInTheDocument();
    });

    it('shows Article Not Found when Sanity says the post is gone', async () => {
      embedPost(buildCopy);
      mockFetch.mockResolvedValue(null);
      renderBlogPost();

      expect(await screen.findByRole('heading', { name: /article not found/i })).toBeInTheDocument();
    });

    it('reads its meta row with a space between each item, and the date as a <time>', () => {
      embedPost({
        ...buildCopy,
        category: 'Artificial Intelligence',
        publishedAt: '2026-03-27T15:00:00Z',
        readingTime: 10,
      });
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlogPost();

      // Text and Markdown extraction read the row's text: never "202610 min read".
      const date = screen.getByText('March 27, 2026');
      expect(date.tagName).toBe('TIME');
      expect(date).toHaveAttribute('datetime', '2026-03-27T15:00:00Z');
      expect(date.parentElement?.textContent).toMatch(/Intelligence March 27, 2026 10 min read/);
    });

    it('ignores a block written for another post', () => {
      embedPost({ ...buildCopy, slug: { current: 'another-post' } }, 'another-post');
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlogPost();

      expect(screen.getByRole('status', { name: /loading article/i })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    });

    it('ignores a block that fails the shape guard', () => {
      embedPost({ _id: 'post-1', title: 'Missing required fields' });
      mockFetch.mockReturnValue(new Promise(() => {}));
      renderBlogPost();

      expect(screen.getByRole('status', { name: /loading article/i })).toBeInTheDocument();
    });

    it('renders a cached post (a hover prefetch, a back navigation) in its first render, not after an effect', () => {
      mockGetPostCache.mockReturnValue(buildCopy);
      // renderToString runs the first render only: no effects.
      const markup = renderToString(
        <HelmetProvider>
          <StaticRouter location="/blog/a-real-post">
            <Routes>
              <Route path="/blog/:slug" element={<BlogPost />} />
            </Routes>
          </StaticRouter>
        </HelmetProvider>,
      );

      expect(markup).toContain('From Keating to Coding');
      expect(markup).not.toContain('aria-label="Loading article"');
    });

    it("keeps the crawl's server render the skeleton, so the post keeps its client snapshot and never hydrates", () => {
      // The crawl renders the route again with react-dom/server after the client
      // render has filled the post cache. Rendering the article there would let
      // the crawl save it as hydratable markup whose dates depend on the time zone.
      mockIsPrerender.mockReturnValue(true);
      mockGetPostCache.mockReturnValue(buildCopy);
      embedPost(buildCopy);
      const markup = renderToString(
        <HelmetProvider>
          <StaticRouter location="/blog/a-real-post">
            <Routes>
              <Route path="/blog/:slug" element={<BlogPost />} />
            </Routes>
          </StaticRouter>
        </HelmetProvider>,
      );

      expect(markup).toContain('aria-label="Loading article"');
      expect(markup).not.toContain('From Keating to Coding');
    });

    it('during the crawl, starts from the skeleton and leaves the fetched post for the crawl to embed', async () => {
      mockIsPrerender.mockReturnValue(true);
      embedPost(buildCopy);
      mockFetch.mockResolvedValue(buildCopy);
      renderBlogPost();

      expect(screen.getByRole('status', { name: /loading article/i })).toBeInTheDocument();
      expect(await screen.findByRole('heading', { level: 1, name: 'From Keating to Coding' })).toBeInTheDocument();
      expect(window.__PRERENDER_POST_DATA__).toMatchObject({ id: '__post-data', slug: 'a-real-post' });
      expect(JSON.parse(window.__PRERENDER_POST_DATA__!.json)).toEqual(buildCopy);
    });
  });

  describe('failure reporting', () => {
    it('reports a fetch failure with the real Error, not a flattened string', async () => {
      const failure = new Error('Sanity 503');
      mockFetch.mockRejectedValue(failure);
      renderBlogPost('a-real-post');

      await waitFor(() => {
        expect(mockCaptureError).toHaveBeenCalledWith(
          failure,
          expect.objectContaining({ event: 'fetch_failed', slug: 'a-real-post' }),
        );
      });
    });

    it('reports shape drift, which no other telemetry can see', async () => {
      // The HTTP request succeeded, so RUM's http telemetry stays silent; this
      // report is the only signal that a CMS change broke the post.
      mockFetch.mockResolvedValue({ _id: 'post-1', title: 'Missing required fields' });
      renderBlogPost('malformed-post');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: /unable to load article/i })).toBeInTheDocument();
      });
      expect(mockCaptureError).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({ event: 'shape_validation_failed', slug: 'malformed-post' }),
      );
      expect(mockSetPostCache).not.toHaveBeenCalled();
    });
  });
});
