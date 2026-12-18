import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));

// Text-level checks on scripts/prerender.js: importing it would start a crawl.
const prerenderSrc = readFileSync(resolve(HERE, 'prerender.js'), 'utf8');
const routesSrc = readFileSync(resolve(HERE, '../src/routes.ts'), 'utf8');

function prerenderOnlyRoutes() {
  const match = prerenderSrc.match(/const PRERENDER_ONLY_ROUTES = \[([^\]]*)\]/);
  expect(match, 'PRERENDER_ONLY_ROUTES must be a literal array in scripts/prerender.js').not.toBeNull();
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

describe('prerender app-shell routes', () => {
  it('prerenders /blueprint so the linked waitlist page answers 200, not 404.html', () => {
    expect(prerenderOnlyRoutes()).toContain('/blueprint');
  });

  it('never prerenders /admin, whose shell must not be served as a static page', () => {
    expect(prerenderOnlyRoutes()).not.toContain('/admin');
  });

  it('only lists routes that exist in src/routes.ts or are reached outside the app nav', () => {
    for (const route of prerenderOnlyRoutes()) {
      if (route === '/newsletter/confirm') continue; // reached from the confirmation email
      expect(routesSrc, `${route} must be a route in src/routes.ts`).toContain(`path: '${route}'`);
    }
  });
});
