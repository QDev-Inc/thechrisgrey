import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isPrerender } from './prerender';
import { appRoutePatternSource } from '../routes';
import { PAGE_HEAD_ATTRIBUTE } from './pageHead';

/**
 * public/theme-init.js is a classic script that runs before first paint, so it
 * is not importable; it is read as text and run against jsdom's document.
 */
const SCRIPT = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../public/theme-init.js'), 'utf8');
const runThemeInit = () => new Function(SCRIPT)();

describe('public/theme-init.js', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('motion-ok', 'app-route');
    document.head.querySelector('meta[name="tcg-app-routes"]')?.remove();
    window.history.replaceState(null, '', '/');
  });

  it('allows the CSS hero entrances on a normal visit', () => {
    window.history.replaceState(null, '', '/altivum?utm_source=x');
    runThemeInit();
    expect(document.documentElement).toHaveClass('motion-ok');
  });

  it.each(['/?prerender=1', '/about?prerender', '/blog?series=a&prerender=1', '/?a=1&prerender&b=2'])(
    'leaves them off for the prerender crawl (%s), so the snapshot is the final composition',
    (url) => {
      window.history.replaceState(null, '', url);
      runThemeInit();
      expect(isPrerender()).toBe(true);
      expect(document.documentElement).not.toHaveClass('motion-ok');
    },
  );

  it('does not mistake a parameter that merely starts with "prerender"', () => {
    window.history.replaceState(null, '', '/?prerendered=1');
    runThemeInit();
    expect(isPrerender()).toBe(false);
    expect(document.documentElement).toHaveClass('motion-ok');
  });

  it('still applies the theme', () => {
    runThemeInit();
    expect(document.documentElement.getAttribute('data-theme')).toMatch(/^(light|dark)$/);
  });

  describe('on the prerendered 404 page (dist/404.html)', () => {
    const serve404At = (path: string, pattern = appRoutePatternSource()) => {
      const meta = document.createElement('meta');
      meta.name = 'tcg-app-routes';
      meta.content = pattern;
      document.head.appendChild(meta);
      window.history.replaceState(null, '', path);
      runThemeInit();
    };

    it.each(['/admin', '/blog/published-after-the-build', '/blog/a-post/', '/ADMIN', '/about'])(
      'hides the NotFound poster on %s, a path the app routes, so it never paints "Page Not Found"',
      (path) => {
        serve404At(path);
        expect(document.documentElement).toHaveClass('app-route');
      },
    );

    it.each(['/no-such-page', '/blog/a/b', '/admin/x', '/404'])('keeps the poster on a dead link (%s)', (path) => {
      serve404At(path);
      expect(document.documentElement).not.toHaveClass('app-route');
    });

    it('keeps the poster when the pattern is malformed', () => {
      serve404At('/admin', '(');
      expect(document.documentElement).not.toHaveClass('app-route');
    });

    it('does nothing on a page without the meta', () => {
      window.history.replaceState(null, '', '/admin');
      runThemeInit();
      expect(document.documentElement).not.toHaveClass('app-route');
    });

    describe("the poster's head tags", () => {
      // What the parser adds to <head> after theme-init.js: the 404's page
      // tags (marked by PageHead) and a tag of the shell's.
      const parseHead = () => {
        document.head.insertAdjacentHTML(
          'beforeend',
          `<title ${PAGE_HEAD_ATTRIBUTE}="">Page Not Found</title>` +
            `<meta name="robots" content="noindex, nofollow" ${PAGE_HEAD_ATTRIBUTE}="">` +
            '<meta name="twitter:site" content="@thechrisgrey">',
        );
        // MutationObserver callbacks run in a microtask.
        return Promise.resolve();
      };
      const robots = () => document.head.querySelector('meta[name="robots"]');

      afterEach(() => {
        document.head
          .querySelectorAll(`[${PAGE_HEAD_ATTRIBUTE}], meta[name="twitter:site"]`)
          .forEach((tag) => tag.remove());
      });

      it('are removed as they are parsed on a path the app routes, so the tab never reads "Page Not Found"', async () => {
        serve404At('/admin');
        await parseHead();
        expect(document.title).toBe('');
        expect(robots()).toBeNull();
        expect(document.head.querySelector('meta[name="twitter:site"]')).not.toBeNull();
      });

      it('stop being removed once <body> is open: the tags React adds later stay', async () => {
        serve404At('/admin');
        await parseHead();
        document.head.insertAdjacentHTML('beforeend', `<title ${PAGE_HEAD_ATTRIBUTE}="">Admin</title>`);
        await Promise.resolve();
        expect(document.title).toBe('Admin');
      });

      it('stay on a dead link, which is the 404 page', async () => {
        serve404At('/no-such-page');
        await parseHead();
        expect(document.title).toBe('Page Not Found');
        expect(robots()).not.toBeNull();
      });
    });

    it('hides only the snapshot, never what React renders in its place', () => {
      const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../index.css'), 'utf8');
      expect(css).toMatch(/html\.app-route \[data-not-found-snapshot\]\s*\{\s*display: none;/);
    });
  });
});
