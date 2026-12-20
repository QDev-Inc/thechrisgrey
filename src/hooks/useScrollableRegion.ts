import { useEffect, useRef, useState, type RefObject } from 'react';

interface ScrollableRegionProps {
  role?: 'region';
  'aria-label'?: string;
  tabIndex?: number;
}

/**
 * Makes a horizontally scrolling box (a code block, a config snippet) reachable
 * from the keyboard while, and only while, its content is wider than it is.
 *
 * A keyboard user can scroll only what can take focus, so a `<pre>` whose
 * lines run past its edge hid the rest of every long line from them (WCAG
 * 2.1.1, axe `scrollable-region-focusable`). While the box overflows, the
 * returned props make it a named, focusable region (`role="region"`,
 * `aria-label`, `tabIndex={0}`), which takes the site-wide focus-visible
 * outline; a box that fits adds no tab stop and no landmark.
 *
 * Attach `ref` to the scrolling element and give its content its own box
 * (`w-max min-w-full` on the `<pre>`) so the observer sees the content grow.
 * Pass `contentKey` when the content is replaced without a resize, such as
 * highlighted markup swapped in for plain text. The first render, on the
 * server and in hydration, always reports a box that fits; the measurement
 * runs in an effect.
 */
export function useScrollableRegion<T extends HTMLElement>(
  label: string,
  contentKey?: unknown,
): { ref: RefObject<T | null>; regionProps: ScrollableRegionProps } {
  const ref = useRef<T | null>(null);
  const [overflowing, setOverflowing] = useState(false);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    // A sub-pixel difference is rounding, not a scrollbar.
    const measure = () => setOverflowing(element.scrollWidth - element.clientWidth > 1);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const child of element.children) observer.observe(child);
    return () => observer.disconnect();
  }, [contentKey]);

  return {
    ref,
    regionProps: overflowing ? { role: 'region', 'aria-label': label, tabIndex: 0 } : {},
  };
}
