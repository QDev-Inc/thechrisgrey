import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('gsap', async () => (await import('../test/gsapMock')).createGsapMock());
vi.mock('gsap/ScrollTrigger', async () => (await import('../test/gsapMock')).createScrollTriggerMock());

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Specifiers a module imports statically at runtime: `import type` is erased, `import()` is a request of its own. */
function staticImports(file: string): string[] {
  const source = readFileSync(file, 'utf-8');
  const statement = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\bfrom\s*)?['"]([^'"]+)['"]/gm;
  return [...source.matchAll(statement)].map((match) => match[1]);
}

function resolveModule(from: string, specifier: string): string | null {
  const base = resolve(dirname(from), specifier.split('?')[0]);
  const candidates = [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')];
  const file = candidates.find((path) => existsSync(path) && statSync(path).isFile());
  return file && /\.tsx?$/.test(file) ? file : null;
}

/** The chain of static imports from `entry` to gsap, or null when there is none. */
function pathToGsap(entry: string): string[] | null {
  const from = new Map<string, string | null>([[resolve(SRC, entry), null]]);
  for (const file of from.keys()) {
    for (const specifier of staticImports(file)) {
      if (/^gsap(\/|$)/.test(specifier)) {
        const chain = [specifier];
        for (let at: string | null = file; at; at = from.get(at) ?? null) chain.unshift(relative(SRC, at));
        return chain;
      }
      const next = specifier.startsWith('.') ? resolveModule(file, specifier) : null;
      if (next && !from.has(next)) from.set(next, file);
    }
  }
  return null;
}

describe('utils/gsap', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
  });

  it('registers ScrollTrigger and hands both over to the scroll kit as it loads', async () => {
    const { peekScrollKit, onScrollKit } = await import('./scrollKit');
    const early = vi.fn();
    const left = vi.fn();
    onScrollKit(early);
    onScrollKit(left)();
    expect(peekScrollKit()).toBeNull();

    const { gsap, ScrollTrigger } = await import('./gsap');

    expect(gsap.registerPlugin).toHaveBeenCalledWith(ScrollTrigger);
    expect(peekScrollKit()).toEqual({ gsap, ScrollTrigger });
    expect(early).toHaveBeenCalledExactlyOnceWith({ gsap, ScrollTrigger });
    expect(left).not.toHaveBeenCalled();
    const late = vi.fn();
    onScrollKit(late);
    expect(late).toHaveBeenCalledExactlyOnceWith({ gsap, ScrollTrigger });
  });
});

describe('GSAP on the boot path', () => {
  it('is imported by utils/gsap.ts alone', () => {
    const importers = readdirSync(SRC, { recursive: true })
      .map(String)
      .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
      .filter((file) => staticImports(join(SRC, file)).some((specifier) => /^gsap(\/|$)/.test(specifier)));
    expect(importers).toEqual([join('utils', 'gsap.ts')]);
  });

  it.each([
    'main.tsx',
    'pages/About.tsx',
    'pages/Blog.tsx',
    'pages/BlogPost.tsx',
    'pages/Chat.tsx',
    'pages/Contact.tsx',
    'pages/Links.tsx',
    'pages/NewsletterConfirm.tsx',
    'pages/Podcast.tsx',
    'pages/Privacy.tsx',
  ])('is not reached statically from %s', (entry) => {
    expect(pathToGsap(entry)).toBeNull();
  });

  it.each(['pages/Home.tsx', 'pages/Altivum.tsx', 'pages/Foundation.tsx', 'pages/NotFound.tsx'])(
    'ships with %s, whose motion starts with the page',
    (entry) => {
      expect(pathToGsap(entry)?.slice(-2)).toEqual([join('utils', 'gsap.ts'), 'gsap']);
    },
  );
});
