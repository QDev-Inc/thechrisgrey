import { describe, it, expect, vi, beforeEach } from 'vitest';
import { HOME_CONTEXT, ROUTES_BY_PATH } from '../routes';

const { preloadPage } = vi.hoisted(() => ({ preloadPage: vi.fn() }));
vi.mock('./lazyPage', () => ({ preloadPage }));

import { prefetchRoute, prefetchBlogPostChunk } from './routeManifest';

const importerOf = (path: string) => ROUTES_BY_PATH.get(path)!.importer;

describe('routeManifest', () => {
  beforeEach(() => {
    preloadPage.mockReset();
    preloadPage.mockResolvedValue(undefined);
  });

  describe('prefetchRoute', () => {
    it('ignores unknown routes', () => {
      expect(() => prefetchRoute('/nonexistent')).not.toThrow();
      expect(preloadPage).not.toHaveBeenCalled();
    });

    it("preloads the route's page through lazyPage, so the page renders without suspending", () => {
      prefetchRoute('/about');
      expect(preloadPage).toHaveBeenCalledWith(importerOf('/about'));
    });

    it('preloads Home, which the wordmark and the Home entry point at', () => {
      prefetchRoute('/');
      expect(preloadPage).toHaveBeenCalledWith(HOME_CONTEXT.importer);
    });

    it('preloads each route once', () => {
      prefetchRoute('/contact');
      prefetchRoute('/contact');
      expect(preloadPage).toHaveBeenCalledTimes(1);
    });

    it('prefetches the page of a link that carries a query or fragment', () => {
      prefetchRoute('/podcast?intent=podcast');
      prefetchRoute('/podcast#latest');
      prefetchRoute('/podcast');
      expect(preloadPage).toHaveBeenCalledTimes(1);
      expect(preloadPage).toHaveBeenCalledWith(importerOf('/podcast'));
    });

    it('skips routes marked noPrefetch', () => {
      prefetchRoute('/admin');
      prefetchRoute('/blog/:slug');
      expect(preloadPage).not.toHaveBeenCalled();
    });

    it('tries again after a failed prefetch', async () => {
      preloadPage.mockRejectedValueOnce(new Error('chunk failed'));
      prefetchRoute('/links');
      await vi.waitFor(() => expect(preloadPage).toHaveBeenCalledTimes(1));
      await Promise.resolve();
      prefetchRoute('/links');
      expect(preloadPage).toHaveBeenCalledTimes(2);
    });
  });

  describe('prefetchBlogPostChunk', () => {
    it('preloads the BlogPost page with the importer App.tsx renders it from', async () => {
      await prefetchBlogPostChunk();
      expect(preloadPage).toHaveBeenCalledWith(importerOf('/blog/:slug'));
    });

    it('never rejects', async () => {
      preloadPage.mockRejectedValueOnce(new Error('chunk failed'));
      await expect(prefetchBlogPostChunk()).resolves.toBeUndefined();
    });
  });
});
