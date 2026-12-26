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
/** The print stylesheet: a file of its own, linked media="print" (vite-plugins/print-stylesheet.ts). */
const PRINT = readFileSync(resolve(HERE, 'print.css'), 'utf8');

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

  it('draws outlined type in the band ink, never in its own transparent colour', () => {
    const outline = CSS.match(/@utility type-outline\s*\{([^}]*)\}/)?.[1] ?? '';
    expect(outline).toMatch(/color:\s*transparent;/);
    // currentColor would be the transparent fill: the word would be a blank gap.
    expect(outline).not.toMatch(/currentcolor/i);
    expect(outline).toMatch(/-webkit-text-stroke:\s*[\d.]+px var\(--outline-color, var\(--color-ink\)\);/);
    // No caller may bring currentColor back through the custom property.
    const callers = [...CSS.matchAll(/--outline-color:\s*([^;]+);/g)].map(([, value]) => value.trim());
    expect(callers.length).toBeGreaterThan(0);
    for (const value of callers) expect(value).not.toMatch(/currentcolor|transparent/i);
  });
});

describe('print', () => {
  it('is one block in a stylesheet of its own, and nowhere else', () => {
    // The whole file is the block: a rule outside it would apply on screen
    // too if the file were ever linked without its media.
    const rules = PRINT.replace(/\/\*[\s\S]*?\*\//g, '').trim();
    expect(rules.startsWith('@media print {\n')).toBe(true);
    expect(rules.endsWith('\n}')).toBe(true);
    expect(rules.slice(0, -2)).not.toMatch(/^\}$/m);
    expect([...rules.matchAll(/@media print\b/g)]).toHaveLength(1);
    // The site's stylesheet, which every visit waits on, carries none of it.
    expect(CSS).not.toMatch(/@media[^{]*\bprint\b/);
    // Tailwind's print: variant would be a second place to look.
    const variants = MODULES.filter(({ source }) => /(?<![\w-])print:[\w[-]/.test(source)).map(({ file }) => file);
    expect(variants).toEqual([]);
    // Plain CSS: the build copies the file without the Tailwind pipeline.
    expect(rules).not.toMatch(/@(import|apply|theme|utility|reference|layer)\b|theme\(/);
  });

  it('sets the paper roles for the page and inside every band and tone', () => {
    const rule = PRINT.match(/([^{}]*)\{\s*color-scheme: light;([^}]*)\}/);
    const selectors = (rule?.[1] ?? '')
      .split('*/')
      .pop()!
      .split(',')
      .map((selector) => selector.trim());
    // Every class that re-declares the roles on screen must do so on paper.
    const redeclaring = new Set(
      [...CSS.matchAll(/^([^{}@/]+)\{[^}]*--color-ink:/gm)].flatMap(([, list]) =>
        [...list.matchAll(/\.(band|tone)-[\w-]+/g)].map(([name]) => name),
      ),
    );
    expect([...redeclaring].sort()).toEqual([
      '.band-ink',
      '.band-inverse',
      '.band-paper',
      '.band-signal',
      '.tone-ink',
      '.tone-signal',
    ]);
    for (const name of redeclaring) expect(selectors, name).toContain(name);
    // Over the light theme's own .band-inverse rule, whichever theme is set.
    expect(selectors).toEqual(
      expect.arrayContaining([':root', ':root[data-theme]', ':root[data-theme] .band-inverse']),
    );
    const roles = Object.fromEntries(
      [...(rule?.[2] ?? '').matchAll(/--color-([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, value]) => [name, value]),
    );
    expect(Object.keys(roles).sort()).toEqual([
      'accent',
      'canvas',
      'edge',
      'ink',
      'muted',
      'on-accent',
      'raised',
      'surface',
    ]);
    expect(roles.canvas).toBe('#ffffff');
    expect(roles.ink).toBe('#0a0a0a');
  });

  it('leaves out what only works on a screen, and prints nothing mid-motion', () => {
    for (const hook of [
      "[data-print='hide']",
      "nav[data-vt-persist='navigation']",
      "footer[data-vt-persist='footer']",
      '[data-chat-landmark]',
      'form',
      'canvas',
    ]) {
      expect(PRINT, hook).toContain(`  ${hook},\n`);
    }
    // By name, so nothing a component sets beside it (a delay, a duration) can restart one.
    expect(PRINT).toMatch(/animation-name: none !important;\s*transition-property: none !important;/);
    expect(PRINT).toMatch(/\[data-enter\] \{\s*opacity: 1 !important;/);
    expect(PRINT).not.toMatch(/^\s*(animation|transition):/m);
    // Nothing printed stays pinned, whichever breakpoint pins it on screen.
    expect(PRINT).toMatch(/\[class~='sticky'\],\s*\[class\*=':sticky'\] \{\s*position: relative;\s*top: auto;/);
  });

  it('prints whole what a screen cuts short or keeps closed', () => {
    // One line with an ellipsis wraps, as text clamped to a number of lines does.
    expect(PRINT).toMatch(/\[class\*='line-clamp-'\] \{[^}]*-webkit-line-clamp: none;/);
    expect(PRINT).toMatch(
      /\[class~='truncate'\],\s*\[class\*=':truncate'\] \{[^}]*text-overflow: clip;\s*white-space: normal;/,
    );
    // MobileCollapse's box: a sheet narrower than md has no button to press.
    expect(PRINT).toMatch(/\[data-mobile-collapse\] \{\s*max-height: none;\s*overflow: visible;/);
    // A diagram's text version is a closed <details>. Its toggle is dropped
    // only where the browser can show its content: one that cannot would
    // otherwise print neither.
    const guarded = PRINT.match(/@supports selector\(::details-content\) \{\n([\s\S]*?)\n {2}\}\n/)?.[1] ?? '';
    expect(guarded).toMatch(/\[data-diagram-text\]::details-content \{[^}]*content-visibility: visible !important;/);
    expect(guarded).toMatch(/\[data-diagram-text\] > summary \{\s*display: none;/);
    expect(PRINT.replace(guarded, '')).not.toMatch(/summary[^{}]*\{\s*display: none/);
  });

  it('names only hooks that the components still render', () => {
    // Every data attribute the block selects on, so a renamed or removed hook
    // fails here instead of printing a nav, a form or a pinned stage again.
    const hooks = [...new Set([...PRINT.matchAll(/\[(data-[\w-]+)/g)].map(([, name]) => name))];
    expect(hooks.length).toBeGreaterThan(20);
    // As an attribute a component sets (`data-x`, `data-x=`, `'data-x':`, or
    // the constant an attribute name is held in), not a mention in a comment
    // or the start of a longer name.
    const code = MODULES.map(({ source }) => source.replace(/\/\*[\s\S]*?\*\/|(?<![:\w])\/\/.*$/gm, ''));
    for (const hook of hooks) {
      const rendered = new RegExp(`(?<![\\w-])${hook}(?![\\w-])\\s*(=|[\\s/>'"\`]|$)`, 'm');
      expect(
        code.some((source) => rendered.test(source)),
        hook,
      ).toBe(true);
    }
    // Every value of data-print the stylesheet acts on is one a component sets.
    const values = [...new Set([...PRINT.matchAll(/\[data-print='([\w-]+)'\]/g)].map(([, value]) => value))];
    expect(values.sort()).toEqual(['columns', 'hide', 'keep-next', 'plain', 'stack']);
    for (const value of values) {
      expect(
        code.some((source) => source.includes(`data-print="${value}"`) || source.includes(`'${value}'`)),
        value,
      ).toBe(true);
    }
  });

  it('is told what to leave out by the components, not by their structure', () => {
    // Each of these is on screen only: it carries data-print="hide" itself.
    for (const file of [
      'components/ConsentBanner.tsx',
      'components/ReadingProgressBar.tsx',
      'components/NewsletterForm.tsx',
      'components/page/NextChapter.tsx',
      'components/podcast/AskTheVector.tsx',
      'components/SpotifyFacade.tsx',
      'components/YouTubeFacade.tsx',
      'components/MobileCollapse.tsx',
      'components/home/CredentialMarquee.tsx',
      'pages/Contact.tsx',
    ]) {
      const source = MODULES.find((module) => module.file === file)?.source ?? '';
      expect(source, file).toContain('data-print="hide"');
    }
    // No selector reaches into a component by its labels or test ids, or by
    // the form it holds, to hide it. (The stylesheet itself drops what no
    // component has to mark: forms, canvases, iframes and tooltips, by tag or
    // role. Layout and page-break rules do name a utility where the utility
    // is the thing undone: sticky, min-h-screen.)
    expect(PRINT).not.toMatch(/aria-label|data-testid|:has\([^)]*form/);
  });
});
