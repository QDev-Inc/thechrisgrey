import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Guards for the design system's source-level rules (CLAUDE.md, Design
 * System): colour comes from the role tokens, corners are square, and display
 * sizes come from the `--text-display-*` scale. These catch drift that renders
 * fine in a test and only looks wrong on the page.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const CSS = readFileSync(resolve(HERE, 'index.css'), 'utf8');

/** Every file under a directory, recursively. */
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
  );

/** Every non-test module under src, with its source, keyed by its path under src. */
const MODULES = filesUnder(HERE)
  .filter((path) => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path))
  .map((path) => ({ file: relative(HERE, path).split('\\').join('/'), source: readFileSync(path, 'utf8') }));

/** The admin console is an internal tool outside the visitor-facing system. */
const isAdmin = (file: string) => file.startsWith('components/admin/') || file === 'pages/Admin.tsx';

/**
 * Modules allowed raw palette colours, with the reason. The test fails on an
 * entry that no longer needs it, so the list stays exactly the exceptions.
 */
const PALETTE_EXEMPT: Record<string, string> = {
  'components/blueprint/ServiceList.tsx':
    'Cost tiers are a traffic-light data encoding on the feature-flagged /blueprint result; recolour them when Blueprint is redesigned.',
};

/** A Tailwind default-palette colour class: `text-red-400`, `hover:bg-gray-900/30`, `border-emerald-400/30`. */
const PALETTE_CLASS =
  /(?<![\w-])(?:bg|text|border(?:-[trblxyse])?|from|via|to|ring|ring-offset|fill|stroke|outline|decoration|divide|shadow|placeholder|caret|accent)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:50|[1-9]00|950)\b/g;

/** The `@theme` block's custom properties: name -> value. */
const THEME = new Map(
  [...(CSS.match(/@theme\s*\{[\s\S]*?\n\}/)?.[0] ?? '').matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map(
    ([, name, value]) => [name, value.trim()],
  ),
);

/** A CSS value with its whitespace removed, as Tailwind's arbitrary-value syntax writes it. */
const compact = (value: string) => value.replace(/\s+/g, '');

const DISPLAY_SIZES = [...THEME].filter(([name]) => name.startsWith('text-display-'));

/**
 * Modules that still spell out a display size the scale already has, waiting
 * on the change that owns them. The test fails on an unlisted one and on a
 * listed one that no longer does, as PALETTE_EXEMPT does.
 */
const DISPLAY_SIZE_PENDING: Record<string, string> = {
  'pages/Blog.tsx': 'The listing hero and its empty and error states are being rebuilt; move them to the scale then.',
};

describe('design system', () => {
  it('reads the source tree and the @theme block', () => {
    expect(MODULES.length).toBeGreaterThan(100);
    expect(THEME.size).toBeGreaterThan(20);
  });

  it('uses colour roles, never raw palette colours, outside the admin console', () => {
    const offenders = MODULES.filter(({ file }) => !isAdmin(file) && !(file in PALETTE_EXEMPT)).flatMap(
      ({ file, source }) => [...source.matchAll(PALETTE_CLASS)].map(([match]) => `${file}: ${match}`),
    );
    expect(offenders, 'use canvas/surface/raised/edge/muted/ink/accent (or a band) instead').toEqual([]);
  });

  it('lists only palette exemptions that are still needed', () => {
    for (const file of Object.keys(PALETTE_EXEMPT)) {
      const module = MODULES.find((entry) => entry.file === file);
      expect(module, `${file} no longer exists`).toBeDefined();
      expect(
        [...(module?.source ?? '').matchAll(PALETTE_CLASS)].length,
        `${file} no longer needs its exemption`,
      ).toBeGreaterThan(0);
    }
  });

  it('keeps every theme radius at 0, so rounded-* utilities draw square corners', () => {
    const radii = [...THEME].filter(([name]) => name.startsWith('radius-'));
    expect(radii.map(([name]) => name)).toEqual(
      expect.arrayContaining(['radius-sm', 'radius-md', 'radius-lg', 'radius-xl', 'radius-2xl']),
    );
    for (const [name, value] of radii) expect(value, `--${name}`).toBe('0');
  });

  it('defines a display-size scale for type-display headings', () => {
    expect(DISPLAY_SIZES.map(([name]) => name)).toEqual([
      'text-display-2xl',
      'text-display-xl',
      'text-display-lg',
      'text-display-md',
      'text-display-sm',
      'text-display-xs',
      'text-display-2xs',
    ]);
    for (const [name, value] of DISPLAY_SIZES) expect(value, `--${name}`).toMatch(/^clamp\(/);
    // No line height: the heading keeps the one type-display or leading-* sets.
    expect([...THEME.keys()].filter((name) => /^text-display-.*--line-height$/.test(name))).toEqual([]);
  });

  it('uses the display-size token instead of repeating its clamp() as an arbitrary value', () => {
    const repeats = (source: string) =>
      DISPLAY_SIZES.filter(([, value]) => source.includes(`text-[${compact(value)}]`)).map(([name]) => name);
    const offenders = MODULES.filter(({ file }) => !(file in DISPLAY_SIZE_PENDING)).flatMap(({ file, source }) =>
      repeats(source).map((name) => `${file}: use ${name}`),
    );
    expect(offenders).toEqual([]);
    for (const file of Object.keys(DISPLAY_SIZE_PENDING)) {
      const module = MODULES.find((entry) => entry.file === file);
      expect(repeats(module?.source ?? ''), `${file} no longer needs its entry`).not.toEqual([]);
    }
  });
});
