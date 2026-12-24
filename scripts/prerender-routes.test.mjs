import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import {
  HOME_SCRIPTS_META,
  withHomeScripts,
  APP_ROUTES_META,
  NOT_FOUND_SENTINEL,
  NOT_FOUND_SNAPSHOT_ATTRIBUTE,
  notFoundSnapshotProblem,
} from './prerender.js';

const HERE = dirname(fileURLToPath(import.meta.url));

// Text-level checks on scripts/prerender.js, whose route list is a local constant.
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

describe('prerendered 404 page', () => {
  const META = `<meta name="${APP_ROUTES_META}" content="^(?:/|/admin/?)$">`;
  const INIT = '<script src="/theme-init.js"></script>';
  const snapshot = ({
    robots = 'noindex, nofollow',
    h1 = true,
    root = '<div id="root">',
    head = `${META}${INIT}`,
    marked = true,
  } = {}) =>
    `<html><head>${head}<title>Page Not Found | Christian Perez</title>` +
    (robots ? `<meta name="robots" content="${robots}">` : '') +
    `</head><body>${root}<div${marked ? ` ${NOT_FOUND_SNAPSHOT_ATTRIBUTE}=""` : ''}>` +
    `${h1 ? '<h1 class="type-display">Page Not Found</h1>' : ''}</div></div></body></html>`;

  it('renders at a path no route claims', () => {
    expect(routesSrc).not.toContain(`path: '${NOT_FOUND_SENTINEL}'`);
  });

  it('ships a snapshot with its heading and noindex meta, booted with createRoot', () => {
    expect(notFoundSnapshotProblem(snapshot())).toBeNull();
  });

  it('refuses a snapshot without the noindex meta, which would let a dead link be indexed', () => {
    expect(notFoundSnapshotProblem(snapshot({ robots: null }))).toMatch(/noindex/);
    expect(notFoundSnapshotProblem(snapshot({ robots: 'index, follow' }))).toMatch(/noindex/);
  });

  it('refuses a snapshot without the page heading', () => {
    expect(notFoundSnapshotProblem(snapshot({ h1: false }))).toMatch(/<h1>/);
  });

  it("refuses markup marked for hydration: it was rendered at another path than the visitor's", () => {
    expect(
      notFoundSnapshotProblem(snapshot({ root: '<div id="root" data-ssr="hydrate" data-ssr-path="/404">' })),
    ).toMatch(/hydration/);
  });

  it('refuses a snapshot theme-init.js could not hide on a path the app routes', () => {
    expect(notFoundSnapshotProblem(snapshot({ head: INIT }))).toMatch(APP_ROUTES_META);
    expect(notFoundSnapshotProblem(snapshot({ head: `${INIT}${META}` }))).toMatch(/before theme-init/);
    expect(notFoundSnapshotProblem(snapshot({ marked: false }))).toMatch(NOT_FOUND_SNAPSHOT_ATTRIBUTE);
  });
});

describe('withHomeScripts', () => {
  const home =
    '<head><link rel="modulepreload" crossorigin="" href="/assets/router-a.js"><link rel="modulepreload" as="script" href="/assets/Home-b.js"></head>';

  it("lists the homepage's scripts that the page does not already load", () => {
    const page = '<head><link rel="modulepreload" href="/assets/router-a.js"></head><body></body>';
    expect(withHomeScripts(page, home)).toBe(
      `<head><link rel="modulepreload" href="/assets/router-a.js"><meta name="${HOME_SCRIPTS_META}" content="/assets/Home-b.js"></head><body></body>`,
    );
  });

  it('leaves the page alone when the homepage was not prerendered', () => {
    expect(withHomeScripts('<head></head>', '<head></head>')).toBe('<head></head>');
  });
});
