import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { act } from '@testing-library/react';
import { createRoot, hydrateRoot, type Root } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import { PageHead } from '../components/PageHead';
import {
  NOT_FOUND_SNAPSHOT_ATTRIBUTE,
  PAGE_HEAD_ATTRIBUTE,
  dropSavedPageHead,
  dropSupersededPageHead,
  holdsNotFoundSnapshot,
  markPageHead,
  pageHeadTags,
  supersedeSavedPageHead,
} from './pageHead';

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The shell's own tags (index.html): never marked, never removed. */
const SHELL = '<meta charset="UTF-8"><meta property="og:site_name" content="Christian Perez">';

/** The head tags the crawl saved for a page. */
const saved = (title: string, robots: string, canonical: string) =>
  `<title ${PAGE_HEAD_ATTRIBUTE}="">${title}</title>` +
  `<meta name="robots" content="${robots}" ${PAGE_HEAD_ATTRIBUTE}="">` +
  `<link rel="canonical" href="${canonical}" ${PAGE_HEAD_ATTRIBUTE}="">`;

const ABOUT = ['About', 'index, follow', 'https://thechrisgrey.com/about'] as const;
const NOT_FOUND = ['Page Not Found', 'noindex, nofollow', 'https://thechrisgrey.com/404'] as const;

function Page({ title, robots, canonical }: { title: string; robots: string; canonical: string }) {
  return (
    <HelmetProvider>
      <PageHead>
        <title>{title}</title>
        <meta name="robots" content={robots} />
        <link rel="canonical" href={canonical} />
        <script type="application/ld+json">{'{}'}</script>
      </PageHead>
      <main>{title}</main>
    </HelmetProvider>
  );
}
const page = ([title, robots, canonical]: readonly [string, string, string]) => (
  <Page title={title} robots={robots} canonical={canonical} />
);

const count = (selector: string) => document.head.querySelectorAll(selector).length;
const robots = () => [...document.head.querySelectorAll('meta[name="robots"]')].map((m) => m.getAttribute('content'));

let root: Root | undefined;
let container: HTMLElement;

function boot(headHtml: string) {
  document.head.innerHTML = SHELL + headHtml;
  container = document.createElement('div');
  document.body.appendChild(container);
  return container;
}

afterEach(() => {
  act(() => root?.unmount());
  root = undefined;
  container.remove();
  dropSupersededPageHead();
  document.head.innerHTML = '';
});

describe('markPageHead', () => {
  it('marks every tag React hoists into <head>, and nothing else', () => {
    boot('');
    root = createRoot(container);
    act(() => root!.render(page(ABOUT)));
    expect(pageHeadTags().map((tag) => tag.tagName)).toEqual(['TITLE', 'META', 'LINK']);
    // The JSON-LD script is rendered in place, not hoisted, and carries no mark.
    expect(document.querySelector('script[type="application/ld+json"]')?.hasAttribute(PAGE_HEAD_ATTRIBUTE)).toBe(false);
    expect(document.head.querySelector('meta[charset]')?.hasAttribute(PAGE_HEAD_ATTRIBUTE)).toBe(false);
  });

  it('keeps conditional children that render nothing', () => {
    expect(markPageHead([false, null, undefined])).toEqual([]);
  });
});

describe('the saved page head on a createRoot boot', () => {
  it('is replaced by the page own tags in the first commit: one of each, shell tags kept', () => {
    boot(saved(...ABOUT));
    supersedeSavedPageHead();
    // Until React commits, the saved tags are the document's.
    expect(document.title).toBe('About');
    root = createRoot(container);
    act(() => root!.render(page(ABOUT)));
    expect(count('title')).toBe(1);
    expect(robots()).toEqual(['index, follow']);
    expect(count('link[rel="canonical"]')).toBe(1);
    expect(document.title).toBe('About');
    expect(count('meta[charset]')).toBe(1);
    expect(count('meta[property="og:site_name"]')).toBe(1);
  });

  it('leaves two of each without the handover (what createRoot does on its own)', () => {
    boot(saved(...ABOUT));
    root = createRoot(container);
    act(() => root!.render(page(ABOUT)));
    expect(count('title')).toBe(2);
    expect(robots()).toHaveLength(2);
  });

  it('drops the 404 tags at once when 404.html is served for a page the app routes', () => {
    boot(saved(...NOT_FOUND));
    dropSavedPageHead();
    expect(pageHeadTags()).toEqual([]);
    expect(document.title).toBe('');
    expect(count('meta[charset]')).toBe(1);
    root = createRoot(container);
    act(() => root!.render(page(['Admin', 'noindex, nofollow', 'https://thechrisgrey.com/admin'])));
    expect(document.title).toBe('Admin');
    expect(count('title')).toBe(1);
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      'https://thechrisgrey.com/admin',
    );
  });

  it('keeps one of each after the page changes', () => {
    boot(saved(...ABOUT));
    supersedeSavedPageHead();
    root = createRoot(container);
    act(() => root!.render(page(ABOUT)));
    act(() => root!.render(page(NOT_FOUND)));
    expect(count('title')).toBe(1);
    expect(document.title).toBe('Page Not Found');
    expect(robots()).toEqual(['noindex, nofollow']);
    expect(count('link[rel="canonical"]')).toBe(1);
  });
});

describe('the saved page head on a hydrating boot', () => {
  it('is adopted, marks and all: the same nodes, one of each', () => {
    boot(saved(...ABOUT));
    container.innerHTML = '<script type="application/ld+json">{}</script><main>About</main>';
    const before = pageHeadTags();
    act(() => {
      root = hydrateRoot(container, page(ABOUT), {
        onRecoverableError: (error) => {
          throw error;
        },
      });
    });
    expect(pageHeadTags()).toEqual(before);
    expect(before.every((tag) => tag.isConnected)).toBe(true);
    expect(count('title')).toBe(1);
  });
});

describe('holdsNotFoundSnapshot', () => {
  it('reads the mark the crawl puts on the 404 page', () => {
    const rootNode = document.createElement('div');
    rootNode.innerHTML = '<div class="min-h-screen"></div>';
    expect(holdsNotFoundSnapshot(rootNode)).toBe(false);
    rootNode.firstElementChild!.setAttribute(NOT_FOUND_SNAPSHOT_ATTRIBUTE, '');
    expect(holdsNotFoundSnapshot(rootNode)).toBe(true);
    expect(holdsNotFoundSnapshot(document.createElement('div'))).toBe(false);
  });

  it('uses the attribute scripts/prerender.js writes', () => {
    const crawl = readFileSync(resolve(SRC, '../scripts/prerender.js'), 'utf8');
    expect(crawl).toContain(`NOT_FOUND_SNAPSHOT_ATTRIBUTE = '${NOT_FOUND_SNAPSHOT_ATTRIBUTE}'`);
  });
});

describe('PageHead', () => {
  it('is the only module that renders through Helmet, so no head tag goes unmarked', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? files(join(dir, entry.name)) : [join(dir, entry.name)],
      );
    const importers = files(SRC)
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.includes('__tests__'))
      .filter((file) =>
        /import\s*\{[^}]*\bHelmet\b[^}]*\}\s*from\s*'react-helmet-async'/.test(readFileSync(file, 'utf8')),
      )
      .map((file) => relative(SRC, file).split('\\').join('/'));
    expect(importers).toEqual(['components/PageHead.tsx']);
  });
});
