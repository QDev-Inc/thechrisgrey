import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import HighlightedCodeBlock from './HighlightedCodeBlock';
import { codeRegionLabel } from '../utils/codeRegionLabel';
import { axeViolations } from '../test/axe';

// Mock the module the component actually imports. Mocking the bare `shiki`
// package (the previous approach) was inert: the component goes through
// ../utils/shikiHighlighter, which dynamic-imports 'shiki/core' — a different
// module id — so the real grammars were loaded in jsdom on every run and the
// failure branch was never exercised.
const { mockEnsureLanguage } = vi.hoisted(() => ({ mockEnsureLanguage: vi.fn() }));

vi.mock('../utils/shikiHighlighter', async () => {
  // Keep the real language table so the mock cannot drift from what the app
  // actually supports.
  const actual = await vi.importActual<typeof import('../utils/shikiHighlighter')>('../utils/shikiHighlighter');
  return { ...actual, ensureLanguage: mockEnsureLanguage };
});

const HIGHLIGHTED_HTML = '<pre class="shiki github-dark"><code><span>const x = 1;</span></code></pre>';

// Highlighting lands in an effect, so a case that only asserts on the first
// paint still has to await the swap — otherwise the state update escapes act().
const flushHighlight = (container: HTMLElement) =>
  waitFor(() => expect(container.querySelector('pre.shiki')).toBeInTheDocument());

describe('HighlightedCodeBlock', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockEnsureLanguage.mockResolvedValue({ codeToHtml: vi.fn(() => HIGHLIGHTED_HTML) });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should show plain text fallback initially', async () => {
    const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);
    expect(container.querySelector('pre.shiki')).not.toBeInTheDocument();
    expect(screen.getByText('const x = 1;')).toBeInTheDocument();

    await flushHighlight(container);
  });

  it('should render the highlighted HTML once shiki loads', async () => {
    const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);

    await waitFor(() => {
      expect(container.querySelector('pre.shiki')).toBeInTheDocument();
    });
    expect(mockEnsureLanguage).toHaveBeenCalledWith('javascript');
  });

  it('draws the highlighted code on the ink band, not on the theme’s own background', async () => {
    // shikiHighlighter.test.ts holds every token colour to 4.5:1 on band-ink's
    // canvas; that is the ground only while the frame is that band and the
    // <pre> Shiki paints is made transparent.
    const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);
    await flushHighlight(container);

    const frame = container.querySelector('[data-code-block]');
    expect(frame).toHaveClass('band-ink');
    expect(container.querySelector('pre.shiki')?.parentElement).toHaveClass('[&>pre]:bg-transparent!');
  });

  it('should load only the grammar the block needs', async () => {
    render(<HighlightedCodeBlock code="echo hi" language="bash" />);

    await waitFor(() => {
      expect(mockEnsureLanguage).toHaveBeenCalledTimes(1);
    });
    expect(mockEnsureLanguage).toHaveBeenCalledWith('bash');
  });

  it('should not load shiki at all for an unsupported language', async () => {
    const { container } = render(<HighlightedCodeBlock code="SELECT 1" language="cobol" />);

    // 'cobol' has no grammar, so the plain <pre> is already the final output —
    // downloading the highlighter to produce it is pure waste.
    await waitFor(() => {
      expect(screen.getByText('SELECT 1')).toBeInTheDocument();
    });
    expect(mockEnsureLanguage).not.toHaveBeenCalled();
    expect(container.querySelector('pre.shiki')).not.toBeInTheDocument();
  });

  it('should not load shiki when no language is given', async () => {
    render(<HighlightedCodeBlock code="plain text" />);

    await waitFor(() => {
      expect(screen.getByText('plain text')).toBeInTheDocument();
    });
    expect(mockEnsureLanguage).not.toHaveBeenCalled();
  });

  it('should display filename when provided', async () => {
    const { container } = render(<HighlightedCodeBlock code="x = 1" language="python" filename="app.py" />);
    expect(screen.getByText('app.py')).toBeInTheDocument();

    await flushHighlight(container);
  });

  it('should not display filename when not provided', async () => {
    const { container } = render(<HighlightedCodeBlock code="x = 1" language="python" />);
    // No filename div should exist
    expect(container.querySelector('.font-mono.text-xs')).not.toBeInTheDocument();

    await flushHighlight(container);
  });

  it('should display language label when provided', async () => {
    const { container } = render(<HighlightedCodeBlock code="code" language="typescript" />);
    expect(screen.getByText('typescript')).toBeInTheDocument();

    await flushHighlight(container);
  });

  it('should not display language label when not provided', () => {
    render(<HighlightedCodeBlock code="code" />);
    // No language element at the bottom
    expect(screen.queryByText('text')).not.toBeInTheDocument();
  });

  it('should keep plain text and report the failure when shiki cannot load', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockEnsureLanguage.mockRejectedValue(new Error('chunk load failed'));

    const { container } = render(<HighlightedCodeBlock code="fallback code" language="go" />);

    // The plain fallback is what the reader keeps seeing...
    await waitFor(() => {
      expect(screen.getByText('fallback code')).toBeInTheDocument();
    });
    expect(container.querySelector('pre.shiki')).not.toBeInTheDocument();

    // ...and the degradation is no longer silent.
    await waitFor(() => {
      expect(consoleError).toHaveBeenCalledWith(
        expect.stringContaining('[ERROR][HighlightedCodeBlock] highlight_failed'),
        expect.objectContaining({ language: 'go', errorMessage: 'chunk load failed' }),
      );
    });
  });

  describe('a block whose lines run past its edge', () => {
    beforeEach(() => {
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => 900);
      vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => 320);
    });

    it('is a named region the keyboard can focus and scroll, before and after highlighting', async () => {
      const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);

      // The plain fallback scrolls too, so it is reachable from the first paint.
      const plain = screen.getByRole('region', { name: 'Code: javascript, const x = 1;' });
      expect(plain).toHaveAttribute('tabindex', '0');
      expect(plain.firstElementChild?.tagName).toBe('PRE');

      await flushHighlight(container);
      const highlighted = screen.getByRole('region', { name: 'Code: javascript, const x = 1;' });
      expect(highlighted).toHaveAttribute('tabindex', '0');
      expect(highlighted).toContainElement(container.querySelector('pre.shiki') as HTMLElement);
      expect(await axeViolations(container)).toEqual([]);
    });

    it('asks Shiki for no tabindex of its own, so each block is a single tab stop', async () => {
      const codeToHtml = vi.fn(() => HIGHLIGHTED_HTML);
      mockEnsureLanguage.mockResolvedValue({ codeToHtml });
      const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);

      await flushHighlight(container);
      expect(codeToHtml).toHaveBeenCalledWith('const x = 1;', expect.objectContaining({ tabindex: false }));
    });

    it('is named by its filename when it has one', async () => {
      const { container } = render(<HighlightedCodeBlock code="x = 1" language="python" filename="app.py" />);
      expect(screen.getByRole('region', { name: 'Code: app.py, x = 1' })).toBeInTheDocument();

      await flushHighlight(container);
    });
  });

  describe('codeRegionLabel', () => {
    it('tells two blocks of one language apart by how each begins (axe landmark-unique)', () => {
      expect(codeRegionLabel('\n\n  npm   install  x\nnext', 'bash')).toBe('Code: bash, npm install x');
      expect(codeRegionLabel('npm run build', 'bash')).toBe('Code: bash, npm run build');
    });

    it('cuts a long first line', () => {
      expect(codeRegionLabel(`const value = ${'a'.repeat(80)}`, 'ts')).toBe(
        `Code: ts, const value = ${'a'.repeat(26)}…`,
      );
    });

    it('falls back to the bare name for blank code', () => {
      expect(codeRegionLabel('   \n', undefined, undefined)).toBe('Code: snippet');
    });
  });

  it('adds no tab stop to a block whose lines fit', async () => {
    const { container } = render(<HighlightedCodeBlock code="const x = 1;" language="javascript" />);
    await flushHighlight(container);

    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(container.querySelector('[tabindex]')).toBeNull();
  });

  it('should not attempt highlighting when code is empty', () => {
    render(<HighlightedCodeBlock code="" language="javascript" />);
    expect(mockEnsureLanguage).not.toHaveBeenCalled();
  });
});
