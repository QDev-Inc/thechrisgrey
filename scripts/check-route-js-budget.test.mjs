import { describe, expect, it } from 'vitest';
import { bootScripts, evaluateRoutes, routeForFile } from './check-route-js-budget.mjs';

describe('routeForFile', () => {
  it.each([
    ['index.html', '/'],
    ['404.html', '404'],
    ['about.html', '/about'],
    ['newsletter/confirm.html', '/newsletter/confirm'],
    ['blog/some-post.html', '/blog/:slug'],
  ])('names %s as %s', (file, route) => {
    expect(routeForFile(file)).toBe(route);
  });

  it('skips the directory form of a route and anything that is not HTML', () => {
    expect(routeForFile('about/index.html')).toBeNull();
    expect(routeForFile('blog/some-post/index.html')).toBeNull();
    expect(routeForFile('sitemap.xml')).toBeNull();
  });
});

describe('bootScripts', () => {
  it('lists the module entry and every modulepreload once, in document order', () => {
    const html = `<head>
      <script type="module" crossorigin src="/assets/index-a.js"></script>
      <link rel="modulepreload" crossorigin href="/assets/vendor-b.js">
      <link rel="modulepreload" href="/assets/vendor-b.js">
      <link rel="stylesheet" href="/assets/index-c.css">
      <link rel="preload" as="font" href="/assets/archivo.woff2">
      <script src="/theme-init.js"></script>
      <link rel="modulepreload" href="/assets/About-d.js">
    </head>`;
    expect(bootScripts(html)).toEqual(['/assets/index-a.js', '/assets/vendor-b.js', '/assets/About-d.js']);
  });

  it('ignores scripts from other origins', () => {
    const html = `<script type="module" src="https://cdn.example.com/x.js"></script>
      <link rel="modulepreload" href="//cdn.example.com/y.js">`;
    expect(bootScripts(html)).toEqual([]);
  });
});

describe('evaluateRoutes', () => {
  const sizes = { '/a.js': 60 * 1024, '/b.js': 40 * 1024, '/c.js': 30 * 1024 };
  const gzipSizeOf = (url) => sizes[url] ?? null;

  it('adds up each page and compares it with its own budget, else the default', () => {
    const results = evaluateRoutes(
      [
        { route: '/about', file: 'about.html', scripts: ['/a.js', '/b.js'] },
        { route: '/', file: 'index.html', scripts: ['/a.js'] },
      ],
      gzipSizeOf,
      { default: 90, routes: { '/': 50 } },
    );
    expect(results).toEqual([
      expect.objectContaining({ route: '/', gzipBytes: 60 * 1024, budgetKB: 50, overBudget: true }),
      expect.objectContaining({ route: '/about', gzipBytes: 100 * 1024, budgetKB: 90, overBudget: true }),
    ]);
  });

  it('keeps the heaviest post for /blog/:slug', () => {
    const [post] = evaluateRoutes(
      [
        { route: '/blog/:slug', file: 'blog/light.html', scripts: ['/a.js'] },
        { route: '/blog/:slug', file: 'blog/heavy.html', scripts: ['/a.js', '/c.js'] },
        { route: '/blog/:slug', file: 'blog/lighter.html', scripts: ['/b.js'] },
      ],
      gzipSizeOf,
      { default: 100 },
    );
    expect(post).toMatchObject({ file: 'blog/heavy.html', gzipBytes: 90 * 1024, overBudget: false });
  });

  it('reports a script the page names that the build did not emit', () => {
    const [page] = evaluateRoutes([{ route: '/x', file: 'x.html', scripts: ['/a.js', '/gone.js'] }], gzipSizeOf, {
      default: 100,
    });
    expect(page.missing).toEqual(['/gone.js']);
  });
});
