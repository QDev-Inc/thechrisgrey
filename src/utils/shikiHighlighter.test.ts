import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { ThemeRegistration } from 'shiki/core';

// Stub the Shiki modules the singleton dynamic-imports so jsdom never pulls the
// real core, regex engine or grammars. Only the two grammars exercised below
// are stubbed — the other thirteen loaders are never invoked, which is the
// point of the lazy map.
const { mockCreateHighlighterCore, mockLoadLanguage } = vi.hoisted(() => ({
  mockCreateHighlighterCore: vi.fn(),
  mockLoadLanguage: vi.fn(),
}));

vi.mock('shiki/core', () => ({ createHighlighterCore: mockCreateHighlighterCore }));
vi.mock('shiki/engine/javascript', () => ({ createJavaScriptRegexEngine: () => ({ name: 'javascript' }) }));
vi.mock('@shikijs/themes/github-dark', () => ({ default: { name: 'github-dark' } }));
vi.mock('@shikijs/langs/bash', () => ({ default: [{ name: 'bash' }] }));
vi.mock('@shikijs/langs/python', () => ({ default: [{ name: 'python' }] }));

const highlighter = { loadLanguage: mockLoadLanguage, codeToHtml: vi.fn() };

const loadModule = () => import('./shikiHighlighter');

describe('shikiHighlighter', () => {
  beforeEach(() => {
    // The singleton keeps module-level state; reset it between cases.
    vi.resetModules();
    vi.clearAllMocks();
    mockCreateHighlighterCore.mockResolvedValue(highlighter);
    mockLoadLanguage.mockResolvedValue(undefined);
  });

  it('should create the highlighter with no grammars loaded up front', async () => {
    const { getHighlighter } = await loadModule();

    await getHighlighter();

    // Passing the fifteen grammar imports here made one bash snippet download
    // 166 KB gzipped of grammars it never used.
    expect(mockCreateHighlighterCore).toHaveBeenCalledWith(expect.objectContaining({ langs: [] }));
  });

  it('should reuse a single highlighter instance', async () => {
    const { getHighlighter } = await loadModule();

    const [first, second] = await Promise.all([getHighlighter(), getHighlighter()]);

    expect(first).toBe(second);
    expect(mockCreateHighlighterCore).toHaveBeenCalledTimes(1);
  });

  it('should load each grammar once, on demand', async () => {
    const { ensureLanguage } = await loadModule();

    await ensureLanguage('bash');
    await ensureLanguage('bash');
    expect(mockLoadLanguage).toHaveBeenCalledTimes(1);

    await ensureLanguage('python');
    expect(mockLoadLanguage).toHaveBeenCalledTimes(2);
  });

  it('should not memoize a failed highlighter load', async () => {
    mockCreateHighlighterCore.mockRejectedValueOnce(new Error('chunk load failed'));
    const { getHighlighter } = await loadModule();

    await expect(getHighlighter()).rejects.toThrow('chunk load failed');

    // A cached rejection would disable highlighting for the life of the tab.
    await expect(getHighlighter()).resolves.toBe(highlighter);
    expect(mockCreateHighlighterCore).toHaveBeenCalledTimes(2);
  });

  it('should not memoize a failed grammar load', async () => {
    mockLoadLanguage.mockRejectedValueOnce(new Error('grammar chunk 404'));
    const { ensureLanguage } = await loadModule();

    await expect(ensureLanguage('bash')).rejects.toThrow('grammar chunk 404');

    await expect(ensureLanguage('bash')).resolves.toBe(highlighter);
    expect(mockLoadLanguage).toHaveBeenCalledTimes(2);
  });

  it('should recognise exactly the languages it can load', async () => {
    const { isSupportedLanguage } = await loadModule();

    expect(isSupportedLanguage('typescript')).toBe(true);
    expect(isSupportedLanguage('bash')).toBe(true);
    expect(isSupportedLanguage('text')).toBe(false);
    expect(isSupportedLanguage('cobol')).toBe(false);
  });
});

describe('code block colours', () => {
  // The frame is `band-ink` (HighlightedCodeBlock), so its ground is that
  // band's canvas. Every rule that sets it is read, so a light-theme override
  // of the band would be checked too.
  const CSS = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../index.css'), 'utf8');
  const grounds = [...CSS.matchAll(/([^{}]*)\{([^{}]*)\}/g)]
    .filter(([, selector]) => /\.band-ink\b/.test(selector))
    .map(([, , body]) => body.match(/--color-canvas:\s*(#[0-9a-f]{6})\b/i)?.[1])
    .filter((ground): ground is string => Boolean(ground));

  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5]
      .map((start) => parseInt(hex.slice(start, start + 2), 16) / 255)
      .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (lighter + 0.05) / (darker + 0.05);
  };

  const actualTheme = async () =>
    (await vi.importActual<{ default: ThemeRegistration }>('@shikijs/themes/github-dark')).default;
  /** Every colour the theme can give a token: its text colour and each rule's foreground. */
  const emittedColors = (theme: ThemeRegistration) => {
    const colors = new Set<string>([theme.colors?.['editor.foreground'] ?? '']);
    for (const rule of theme.tokenColors ?? []) if (rule.settings.foreground) colors.add(rule.settings.foreground);
    return [...colors];
  };

  it('finds the ground of the code block frame in the stylesheet', () => {
    expect(grounds).toEqual(['#0a0a0a']);
  });

  it('gives every token colour at least 4.5:1 on that ground', async () => {
    const { withReadableTokenColors } = await loadModule();
    const colors = emittedColors(withReadableTokenColors(await actualTheme()));

    expect(colors.length).toBeGreaterThan(10);
    for (const color of colors) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i);
      for (const ground of grounds) {
        expect(contrast(color, ground), `${color} on ${ground}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('replaces only colours the theme has and that fail, with ones that pass', async () => {
    const { READABLE_TOKEN_COLORS } = await loadModule();
    const original = emittedColors(await actualTheme()).map((color) => color.toLowerCase());

    for (const [from, to] of Object.entries(READABLE_TOKEN_COLORS)) {
      // A theme update that drops or recolours one leaves a dead entry here.
      expect(original).toContain(from);
      expect(contrast(from, grounds[0])).toBeLessThan(4.5);
      expect(contrast(to, grounds[0])).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('leaves the theme’s own background and text colour as they are', async () => {
    const { withReadableTokenColors } = await loadModule();
    const theme = await actualTheme();

    expect(withReadableTokenColors(theme).colors).toEqual(theme.colors);
  });

  it('hands the highlighter the readable theme', async () => {
    const { getHighlighter } = await loadModule();
    await getHighlighter();

    const [{ themes }] = mockCreateHighlighterCore.mock.calls[0] as [{ themes: Promise<ThemeRegistration>[] }];
    // The stubbed theme has no token rules; the real one is covered above and below.
    expect(await themes[0]).toEqual({ name: 'github-dark', tokenColors: undefined });
  });

  it('draws a comment in the readable grey when Shiki itself highlights', async () => {
    // The real highlighter, not the stubs: the fix has to hold in what Shiki emits.
    const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, python, { withReadableTokenColors }] =
      await Promise.all([
        vi.importActual<typeof import('shiki/core')>('shiki/core'),
        vi.importActual<typeof import('shiki/engine/javascript')>('shiki/engine/javascript'),
        vi.importActual<typeof import('@shikijs/langs/python')>('@shikijs/langs/python'),
        loadModule(),
      ]);
    const real = await createHighlighterCore({
      themes: [withReadableTokenColors(await actualTheme())],
      langs: [python.default],
      engine: createJavaScriptRegexEngine(),
    });

    const html = real.codeToHtml('# set up the device\nx = 1', { lang: 'python', theme: 'github-dark' });

    expect(html).toMatch(/<span style="color:#8B949E">\s*# set up the device<\/span>/i);
    expect(html).not.toMatch(/#6A737D/i);
    // Text colours only: the <pre>'s own background is the theme's, which the
    // frame overrides with its ground.
    const used = [...html.matchAll(/(?<!background-)color:(#[0-9a-f]{6})/gi)].map(([, color]) => color);
    expect(used.length).toBeGreaterThan(2);
    for (const color of used) expect(contrast(color, grounds[0]), color).toBeGreaterThanOrEqual(4.5);
  });
});
