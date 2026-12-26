import { useEffect, type RefObject } from 'react';

/**
 * Regions the floating chat launcher must never cover.
 *
 * The launcher is fixed to the bottom-right corner of every page. Where a page
 * puts its own primary actions in that corner (the home hero's CTAs, on phones
 * and on desktop alike), the launcher sat on top of them, and on a phone every
 * full-width form passes through that corner as it scrolls (the newsletter
 * row, the /contact form, Ask The Vector). A page registers those elements
 * here with `useLauncherClearance`; ChatWidgetButton steps aside while its box
 * overlaps any of them and comes back once they have scrolled away. Register
 * the smallest element that holds the controls, never a whole section, so the
 * launcher is back for the copy around them.
 *
 * Module state, not React context: the launcher lives outside the route tree
 * (App.tsx), so a page cannot reach it through a provider without lifting the
 * widget, and the registry only ever holds a handful of elements.
 */
const regions = new Set<Element>();
const listeners = new Set<() => void>();

const notify = () => listeners.forEach((listener) => listener());

/** Registers an element the launcher must keep clear of. Returns the unregister function. */
export function addLauncherClearance(element: Element): () => void {
  regions.add(element);
  notify();
  return () => {
    if (regions.delete(element)) notify();
  };
}

/** Called whenever a region is added or removed. Returns the unsubscribe function. */
export function subscribeLauncherClearance(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Marks an element in the markup itself as a region to keep clear. The
 * registry fills only in effects, and the launcher sits outside the route's
 * Suspense boundary, so on a hydrating load it can mount and measure before
 * the page's effects run; the attribute is in the prerendered HTML, so the
 * first measurement already sees the region.
 */
export const LAUNCHER_CLEARANCE_ATTRIBUTE = 'data-launcher-clearance';

export function launcherClearanceRegions(): Element[] {
  const marked = typeof document === 'undefined' ? [] : document.querySelectorAll(`[${LAUNCHER_CLEARANCE_ATTRIBUTE}]`);
  return [...new Set([...regions, ...marked])];
}

type Box = Pick<DOMRectReadOnly, 'top' | 'right' | 'bottom' | 'left'>;

/**
 * Whether `box` overlaps any of `others`, counting a gap of `gap` pixels around
 * the box as overlap, so the launcher never sits flush against a button either.
 * Empty rects (a region that is display:none at this breakpoint) never count.
 */
export function overlapsAny(box: Box, others: readonly DOMRectReadOnly[], gap = 0): boolean {
  return others.some(
    (rect) =>
      rect.width > 0 &&
      rect.height > 0 &&
      rect.left < box.right + gap &&
      rect.right > box.left - gap &&
      rect.top < box.bottom + gap &&
      rect.bottom > box.top - gap,
  );
}

/** Keeps the chat launcher off `ref`'s element for as long as the calling component is mounted. */
export function useLauncherClearance(ref: RefObject<Element | null>): void {
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return addLauncherClearance(element);
  }, [ref]);
}
