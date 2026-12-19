import { useEffect, type RefObject } from 'react';

/**
 * Regions the floating chat launcher must never cover.
 *
 * The launcher is fixed to the bottom-right corner of every page. Where a page
 * puts its own primary actions in that corner (the home hero's CTAs, on phones
 * and on desktop alike), the launcher sat on top of them. A page registers
 * those elements here with `useLauncherClearance`; ChatWidgetButton steps
 * aside while its box overlaps any of them and comes back once they have
 * scrolled away.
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

export function launcherClearanceRegions(): Element[] {
  return [...regions];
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
