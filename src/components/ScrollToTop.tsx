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
 * Sets the scroll position for each location: back and forward restore the
 * position the visitor left that entry at; otherwise a URL with a fragment
 * lands its target on the page's anchor line (`scroll-padding-top` in
 * src/index.css, which `scrollIntoView` and Lenis's `scrollTo(element)` both
 * honour), the same place an in-page link lands it; anything else starts at
 * the top. That covers a shared or reloaded `/about#boston` (the first load is
 * a POP with no remembered position) and a link to another page's fragment.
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
    if (navigationType === 'PUSH') {
      // Keyboard users continue from the new page, or from the fragment's
      // target, as a native fragment navigation would leave them.
      const focusTarget = landed ?? document.querySelector('main');
      if (focusTarget && !focusTarget.matches(FOCUSABLE)) {
        focusTarget.setAttribute('tabindex', '-1');
      }
      focusTarget?.focus({ preventScroll: true });
    }
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', remember);
    };
  }, [pathname, hash, key, navigationType]);

  return null;
};

export default ScrollToTop;
