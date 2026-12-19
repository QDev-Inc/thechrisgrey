import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isPrerender } from './prerender';

/**
 * public/theme-init.js is a classic script that runs before first paint, so it
 * is not importable; it is read as text and run against jsdom's document.
 */
const SCRIPT = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../public/theme-init.js'), 'utf8');
const runThemeInit = () => new Function(SCRIPT)();

describe('public/theme-init.js', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.classList.remove('motion-ok');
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
});
