import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const { mockFetch, mockGetPostCache, mockSetPostCache, mockIsPrerender, mockCaptureError } = vi.hoisted(() => ({
  mockFetch: vi.fn(),
  mockGetPostCache: vi.fn(),
  mockSetPostCache: vi.fn(),
  mockIsPrerender: vi.fn(() => false),
  mockCaptureError: vi.fn(),
}));

vi.mock('../sanity', async () => {
  // The real shape guard and error classifier, so each branch is reached the
  // way production reaches it.
  const actual = await vi.importActual<typeof import('../sanity')>('../sanity');
  return {
    client: { fetch: mockFetch },
    POST_BY_SLUG_QUERY: 'post-query',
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

import { initialPost, useBlogPost } from './useBlogPost';

const POST = {
  _id: 'post-1',
  title: 'From Keating to Coding',
  slug: { current: 'a-post' },
  excerpt: 'How a medic learned to ship software.',
  category: 'Veterans',
  publishedAt: '2026-01-15T12:00:00Z',
  body: [{ _type: 'block', _key: 'k1', children: [{ _type: 'span', text: 'Body' }] }],
};

/** The data block a prerendered post page carries after #root (src/sanity/embeddedPost.ts). */
function embed(post: object, slug = 'a-post') {
  const block = document.createElement('script');
  block.type = 'application/json';
  block.id = '__post-data';
  block.dataset.slug = slug;
  block.textContent = JSON.stringify(post);
  document.body.appendChild(block);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe('useBlogPost', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPostCache.mockReturnValue(null);
    mockIsPrerender.mockReturnValue(false);
  });

  afterEach(() => {
    document.getElementById('__post-data')?.remove();
    delete window.__PRERENDER_POST_DATA__;
  });

  describe('initialPost', () => {
    it('prefers the post cache, then the embedded copy, and has nothing during the crawl', () => {
      embed(POST);
      expect(initialPost('a-post')).toEqual({ post: POST, fromBuild: true });

      mockGetPostCache.mockReturnValue(POST);
      expect(initialPost('a-post')).toEqual({ post: POST, fromBuild: false });

      mockIsPrerender.mockReturnValue(true);
      expect(initialPost('a-post')).toEqual({ post: null, fromBuild: false });
      expect(initialPost(undefined)).toEqual({ post: null, fromBuild: false });
    });

    it('ignores a copy embedded for another slug', () => {
      embed(POST, 'another-post');
      expect(initialPost('a-post')).toEqual({ post: null, fromBuild: false });
    });
  });

  it('loads from Sanity with the skeleton up, then caches the post', async () => {
    mockFetch.mockResolvedValue(POST);
    const { result } = renderHook(() => useBlogPost('a-post'));

    expect(result.current.isLoading).toBe(true);
    expect(result.current.post).toBeNull();
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    expect(mockFetch).toHaveBeenCalledWith('post-query', { slug: 'a-post' }, { signal: expect.any(AbortSignal) });
    expect(result.current.post).toEqual(POST);
    expect(mockSetPostCache).toHaveBeenCalledWith('a-post', POST);
  });

  it('shows a cached post at once without fetching', () => {
    mockGetPostCache.mockReturnValue(POST);
    const { result } = renderHook(() => useBlogPost('a-post'));

    expect(result.current).toMatchObject({ post: POST, isLoading: false, notFound: false, fetchError: null });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('reports a missing post', async () => {
    mockFetch.mockResolvedValue(null);
    const { result } = renderHook(() => useBlogPost('gone'));

    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.post).toBeNull();
  });

  it('treats a missing slug as not found without fetching', async () => {
    const { result } = renderHook(() => useBlogPost(undefined));

    await waitFor(() => expect(result.current.notFound).toBe(true));
    expect(result.current.isLoading).toBe(false);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('refuses a malformed post and reports it', async () => {
    mockFetch.mockResolvedValue({ _id: 'post-1' });
    const { result } = renderHook(() => useBlogPost('a-post'));

    await waitFor(() => expect(result.current.fetchError?.kind).toBe('malformed'));
    expect(result.current.post).toBeNull();
    expect(mockSetPostCache).not.toHaveBeenCalled();
    expect(mockCaptureError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ scope: 'BlogPost', event: 'shape_validation_failed', slug: 'a-post' }),
    );
  });

  it('surfaces a fetch failure, and retry loads the post', async () => {
    mockFetch.mockRejectedValueOnce(new Error('Sanity 503')).mockResolvedValueOnce(POST);
    const { result } = renderHook(() => useBlogPost('a-post'));

    await waitFor(() => expect(result.current.fetchError).not.toBeNull());
    expect(mockCaptureError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ event: 'fetch_failed', revalidating: false }),
    );

    await act(() => result.current.retry());
    expect(result.current.fetchError).toBeNull();
    expect(result.current.post).toEqual(POST);
  });

  describe('with a build-time copy embedded', () => {
    it('shows it on the first render and swaps in the live post without loading', async () => {
      embed(POST);
      const live = deferred<object>();
      mockFetch.mockReturnValue(live.promise);
      const { result } = renderHook(() => useBlogPost('a-post'));

      expect(result.current).toMatchObject({ post: POST, isLoading: false });

      const revised = { ...POST, title: 'Revised' };
      await act(async () => live.resolve(revised));
      expect(result.current.post).toEqual(revised);
      expect(result.current.isLoading).toBe(false);
      expect(document.getElementById('__post-data')).toBeNull();
    });

    it('keeps the same post object when the live post is unchanged', async () => {
      embed(POST);
      mockFetch.mockResolvedValue(structuredClone(POST));
      const { result } = renderHook(() => useBlogPost('a-post'));
      const shown = result.current.post;

      await waitFor(() => expect(mockSetPostCache).toHaveBeenCalled());
      expect(result.current.post).toBe(shown);
    });

    it('keeps the copy readable when the revalidation fails or returns a malformed post', async () => {
      embed(POST);
      mockFetch.mockRejectedValue(new Error('offline'));
      const failed = renderHook(() => useBlogPost('a-post'));
      await waitFor(() =>
        expect(mockCaptureError).toHaveBeenCalledWith(
          expect.any(Error),
          expect.objectContaining({ revalidating: true }),
        ),
      );
      expect(failed.result.current).toMatchObject({ post: POST, fetchError: null, notFound: false });
      failed.unmount();

      mockFetch.mockResolvedValue({ _id: 'broken' });
      const malformed = renderHook(() => useBlogPost('a-post'));
      await waitFor(() => expect(mockCaptureError).toHaveBeenCalledTimes(2));
      expect(malformed.result.current).toMatchObject({ post: POST, fetchError: null });
    });

    it('drops the copy when Sanity says the post no longer exists', async () => {
      embed(POST);
      mockFetch.mockResolvedValue(null);
      const { result } = renderHook(() => useBlogPost('a-post'));

      await waitFor(() => expect(result.current.notFound).toBe(true));
      expect(document.getElementById('__post-data')).toBeNull();
    });
  });

  it('offers the fetched post to the crawl only during prerender', async () => {
    mockIsPrerender.mockReturnValue(true);
    mockFetch.mockResolvedValue(POST);
    const { result } = renderHook(() => useBlogPost('a-post'));

    await waitFor(() => expect(result.current.post).toEqual(POST));
    expect(window.__PRERENDER_POST_DATA__).toMatchObject({ id: '__post-data', slug: 'a-post' });
  });

  it('aborts the fetch in flight on unmount', () => {
    mockFetch.mockReturnValue(new Promise(() => {}));
    const { unmount } = renderHook(() => useBlogPost('a-post'));
    const signal = mockFetch.mock.calls[0][2].signal as AbortSignal;

    expect(signal.aborted).toBe(false);
    unmount();
    expect(signal.aborted).toBe(true);
  });
});
