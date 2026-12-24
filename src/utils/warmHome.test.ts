import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import crawlSource from '../../scripts/prerender.js?raw';
import { HOME_SCRIPTS_META, warmHome } from './warmHome';

const preloads = () =>
  [...document.head.querySelectorAll<HTMLLinkElement>('link[rel="modulepreload"]')].map((l) => l.getAttribute('href'));

function stubConnection(connection?: object) {
  Object.defineProperty(navigator, 'connection', { value: connection, configurable: true });
}

describe('warmHome', () => {
  beforeEach(() => {
    document.head.innerHTML = `<link rel="modulepreload" href="/assets/router-a.js"><meta name="${HOME_SCRIPTS_META}" content="/assets/router-a.js /assets/Home-b.js">`;
    vi.stubGlobal('requestIdleCallback', (run: () => void) => run());
  });
  afterEach(() => {
    document.head.innerHTML = '';
    stubConnection();
    vi.unstubAllGlobals();
  });

  it('reads the tag the crawl writes', () => {
    expect(crawlSource).toContain(`HOME_SCRIPTS_META = '${HOME_SCRIPTS_META}'`);
  });

  it('preloads each file once, at low priority', () => {
    warmHome();
    expect(preloads()).toEqual(['/assets/router-a.js', '/assets/Home-b.js']);
    expect(document.head.querySelector('link[href="/assets/Home-b.js"]')).toHaveAttribute('fetchpriority', 'low');
  });

  it('does nothing on a page without the tag', () => {
    document.head.innerHTML = '';
    warmHome();
    expect(preloads()).toEqual([]);
  });

  it.each([{ saveData: true }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }])(
    'leaves a constrained connection alone: %o',
    (connection) => {
      stubConnection(connection);
      warmHome();
      expect(preloads()).toEqual(['/assets/router-a.js']);
    },
  );
});
