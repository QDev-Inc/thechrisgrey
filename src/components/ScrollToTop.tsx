import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { FOCUSABLE, useLenisContext } from '../hooks/useLenis';

const positions = new Map<string, number>();

/** The element a URL fragment names on the current page, or null. */
function fragmentTarget(hash: string): HTMLElement | null {
  if (hash.length < 2) return null;
  try {
    return document.getElementById(decodeURIComponent(hash.slice(1)));
  } catch {
    return null;
  }
}

/**
 * Longest a navigation waits for its fragment's target to be rendered: a slow
 * connection's page chunk. After it the page stays where it is.
 */
const TARGET_WAIT_MS = 8000;

/** Input that means the visitor has taken over: landing a late target would pull the page from under them. */
const VISITOR_INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;

/**
 * Calls `onArrive` once the fragment's target is in the document, unless the
 * visitor scrolls, taps or types first, or the wait runs out. Returns its
 * cancel.
 */
function whenFragmentTargetArrives(hash: string, onArrive: () => void): () => void {
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    VISITOR_INPUT.forEach((type) => window.removeEventListener(type, stop));
  };
  const observer = new MutationObserver(() => {
    if (!fragmentTarget(hash)) return;
    stop();
    onArrive();
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['id'] });
  const timer = setTimeout(stop, TARGET_WAIT_MS);
  VISITOR_INPUT.forEach((type) => window.addEventListener(type, stop, { passive: true }));
  return stop;
}

/** Moves keyboard focus to `element` without scrolling, making it focusable if it is not. */
function focusWithoutScroll(element: Element | null) {
  if (!(element instanceof HTMLElement)) return;
  if (!element.matches(FOCUSABLE)) element.setAttribute('tabindex', '-1');
  element.focus({ preventScroll: true });
}

/**
 * Sets the scroll position for each location: back and forward restore the
 * position the visitor left that entry at; otherwise a URL with a fragment
 * lands its target on the page's anchor line (`scroll-padding-top` in
 * src/index.css, which `scrollIntoView` and Lenis's `scrollTo(element)` both
 * honour), the same place an in-page link lands it; anything else starts at
 * the top. That covers a shared or reloaded `/about#boston` (the first load is
 * a POP with no remembered position) and a link to another page's fragment.
 *
 * A link to another page can commit before that page is on screen: its chunk
 * is still loading (reduced motion and browsers without View Transitions
 * navigate at once; a transition waits only so long), so the location lands on
 * the loading fallback, where the fragment names nothing. The navigation
 * starts at the top and lands the target when the page renders it.
 *
 * The document's own first load without a fragment target is the exception: the
 * browser has already placed the page (the top on a new visit, the old position
 * on a reload or a Back into this document), and the visitor may have scrolled
 * the prerendered page before React attached. That position is kept and
 * remembered, never reset.
 */
const ScrollToTop = () => {
  const { pathname, hash, key } = useLocation();
  const navigationType = useNavigationType();
  const { lenis } = useLenisContext();
  // Lenis is loaded on demand (useLenisInstance), so the instance can arrive
  // seconds after the visitor's first navigation. It is read through a ref, not
  // listed as a dependency: its arrival is not a navigation, and re-running the
  // effect then would scroll a PUSH back to the top (no remembered position)
  // and pull focus back to <main> after the visitor had scrolled or tabbed on.
  const lenisRef = useRef(lenis);
  // The first location's key until the first navigation away from it, then null.
  const bootKeyRef = useRef<string | null>(key);
  useLayoutEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  useLayoutEffect(() => {
    if (key !== bootKeyRef.current) bootKeyRef.current = null;
    const isBoot = bootKeyRef.current !== null && navigationType === 'POP' && !positions.has(key);
    const keepPlace = isBoot && !fragmentTarget(hash);
    // Remembered now, not on the first scroll: a later Back to this entry (and
    // StrictMode's second run of this effect) must find a position.
    if (keepPlace) positions.set(key, window.scrollY);
    const remembered = navigationType === 'POP' ? positions.get(key) : undefined;
    const restore = () => {
      const lenis = lenisRef.current;
      // Lenis clamps every target to a scroll limit it refreshes on a 250ms
      // debounce, so after a client navigation it still holds the previous
      // page's height and would land a long page's target (or remembered
      // position) short. Measure the new page first.
      lenis?.resize();
      const target = remembered === undefined ? fragmentTarget(hash) : null;
      if (target) {
        if (lenis) lenis.scrollTo(target, { immediate: true });
        else target.scrollIntoView({ block: 'start', behavior: 'instant' });
        return target;
      }
      const top = remembered ?? 0;
      if (lenis) lenis.scrollTo(top, { immediate: true });
      else window.scrollTo({ top, left: 0, behavior: 'instant' });
      return null;
    };
    const landed = keepPlace ? null : restore();
    // Once more after layout settles (the page may still be committing).
    const frame = keepPlace ? null : requestAnimationFrame(restore);
    const remember = () => {
      positions.set(key, window.scrollY);
      if (positions.size > 100) positions.delete(positions.keys().next().value!);
    };
    window.addEventListener('scroll', remember, { passive: true });
    // Keyboard users continue from the new page, or from the fragment's
    // target, as a native fragment navigation would leave them.
    const focusStart = navigationType === 'PUSH' ? (landed ?? document.querySelector('main')) : null;
    focusWithoutScroll(focusStart);
    // The fragment's target is not on the page yet (see above): land it when
    // it is. Not on the document's first load, which keeps its place.
    const awaitsTarget = !keepPlace && remembered === undefined && hash.length > 1 && !landed;
    let lateFrame: number | null = null;
    const stopWaiting = awaitsTarget
      ? whenFragmentTargetArrives(hash, () => {
          const target = restore();
          lateFrame = requestAnimationFrame(restore);
          // Focus follows only if it is still where this navigation left it.
          const active = document.activeElement;
          if (navigationType === 'PUSH' && (active === focusStart || active === document.body || !active)) {
            focusWithoutScroll(target);
          }
        })
      : null;
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (lateFrame !== null) cancelAnimationFrame(lateFrame);
      stopWaiting?.();
      window.removeEventListener('scroll', remember);
    };
  }, [pathname, hash, key, navigationType]);

  return null;
};

export default ScrollToTop;
