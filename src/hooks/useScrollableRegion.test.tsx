import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { useScrollableRegion } from './useScrollableRegion';

/** Lays out every element in the test as `scrollWidth` wide inside a `clientWidth` box. */
function stubWidths(scrollWidth: number, clientWidth: number) {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() => scrollWidth);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => clientWidth);
}

function Scroller({ content }: { content: string }) {
  const { ref, regionProps } = useScrollableRegion<HTMLDivElement>('Code: ts', content);
  return (
    <div ref={ref} {...regionProps} data-testid="scroller">
      <pre>{content}</pre>
    </div>
  );
}

describe('useScrollableRegion', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('adds no tab stop or landmark to a box whose content fits', () => {
    stubWidths(300, 300);
    render(<Scroller content="short" />);

    const scroller = screen.getByTestId('scroller');
    expect(scroller).not.toHaveAttribute('tabindex');
    expect(scroller).not.toHaveAttribute('role');
    expect(scroller).not.toHaveAttribute('aria-label');
  });

  it('ignores a sub-pixel difference', () => {
    stubWidths(301, 300);
    render(<Scroller content="short" />);
    expect(screen.getByTestId('scroller')).not.toHaveAttribute('tabindex');
  });

  it('makes an overflowing box a named, focusable region', () => {
    stubWidths(900, 300);
    render(<Scroller content="a very long line" />);

    const region = screen.getByRole('region', { name: 'Code: ts' });
    expect(region).toBe(screen.getByTestId('scroller'));
    expect(region).toHaveAttribute('tabindex', '0');
  });

  it('re-measures when the box or its content resizes', () => {
    const observers: Array<{ callback: () => void; targets: Element[] }> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        targets: Element[] = [];
        constructor(callback: () => void) {
          observers.push({ callback, targets: this.targets });
        }
        observe(target: Element) {
          this.targets.push(target);
        }
        disconnect() {}
        unobserve() {}
      },
    );
    stubWidths(300, 300);
    render(<Scroller content="short" />);
    expect(screen.getByTestId('scroller')).not.toHaveAttribute('tabindex');

    // The box and the content's own box are both watched.
    const scroller = screen.getByTestId('scroller');
    expect(observers.at(-1)!.targets).toEqual([scroller, scroller.firstElementChild]);

    stubWidths(900, 300);
    act(() => observers.at(-1)!.callback());
    expect(screen.getByRole('region', { name: 'Code: ts' })).toHaveAttribute('tabindex', '0');

    stubWidths(300, 300);
    act(() => observers.at(-1)!.callback());
    expect(screen.getByTestId('scroller')).not.toHaveAttribute('tabindex');
  });

  it('re-measures when the content is replaced', () => {
    stubWidths(300, 300);
    const { rerender } = render(<Scroller content="short" />);
    expect(screen.getByTestId('scroller')).not.toHaveAttribute('tabindex');

    stubWidths(900, 300);
    rerender(<Scroller content="a much longer line that now overflows" />);
    expect(screen.getByRole('region', { name: 'Code: ts' })).toBeInTheDocument();
  });
});
