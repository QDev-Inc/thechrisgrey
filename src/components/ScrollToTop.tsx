import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';
import { FOCUSABLE, useLenisContext } from '../hooks/useLenis';

const positions = new Map<string, number>();

/** Remembers where the page is for the history entry `key`, for the last hundred entries. */
function rememberPosition(key: string) {
  positions.set(key, window.scrollY);
  if (positions.size > 100) positions.delete(positions.keys().next().value!);
}

/**
 * Gives a history entry the browser made a key of its own, before React Router
 * reads it.
 *
 * A fragment added to the open page by anything but a click this app handles
 * (typed into the address bar, set by a script, an agent's `goto`, a link to an
 * id the page does not have) is the browser's own navigation: a new entry with
 * no state, then `popstate`. React Router gives every entry without its state
 * the key "default", which is also the key of the document's first entry, so
 * the new entry read as a return to that one and took its remembered position:
 * the browser jumped to the target and this component scrolled straight back.
 * With a key of its own the entry starts with no remembered position and keeps
 * its own from then on, so Back and Forward between the two restore each.
 *
 * `idx: null` is what React Router assumes for an entry without state.
 */
function keyBrowserEntry() {
  if (window.history.state != null) return;
  window.history.replaceState({ idx: null, key: Math.random().toString(36).slice(2, 10) }, '');
}

/** The key React Router reads for the history entry the browser is on. */
const browserEntryKey = (): string => (window.history.state as { key?: string } | null)?.key || 'default';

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

/** Longest a landed target is watched for an entrance that moves it. */
const ENTRANCE_WAIT_MS = 1500;

/**
 * Keeps a landed target on the anchor line while it is still being revealed.
 *
 * A target that rises into place as it comes into view (an episode row on
 * /podcast, armed 1.5rem low while it is below the viewport) is measured before
 * it has risen, by the browser's own jump as by this component, and would come
 * to rest that far above the line, partly under the nav. While a CSS
 * transition runs on the target or an element around it, `land` is called every
 * frame, and once more when the last one ends, so the target holds the line
 * and the page moves instead. It stops when the visitor scrolls, taps or
 * types, when the page is found anywhere but where the last landing left it (a
 * dragged scrollbar, a script), or after ENTRANCE_WAIT_MS. Returns its cancel.
 */
function holdWhileRevealed(target: HTMLElement, land: () => void): () => void {
  if (typeof document.getAnimations !== 'function') return () => {};
  const inTransition = () =>
    document.getAnimations().some((animation) => {
      const moved = (animation.effect as KeyframeEffect | null)?.target;
      return 'transitionProperty' in animation && animation.playState === 'running' && !!moved?.contains(target);
    });
  let wasInTransition = false;
  let landedAt = window.scrollY;
  const follow = () => {
    if (Math.abs(window.scrollY - landedAt) > 2) return stop();
    const isInTransition = inTransition();
    if (isInTransition || wasInTransition) {
      land();
      landedAt = window.scrollY;
    }
    wasInTransition = isInTransition;
    frame = requestAnimationFrame(follow);
  };
  let frame = requestAnimationFrame(follow);
  const stop = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    VISITOR_INPUT.forEach((type) => window.removeEventListener(type, stop));
  };
  const timer = setTimeout(stop, ENTRANCE_WAIT_MS);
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
 * A fragment added to the page already open (see `keyBrowserEntry`) arrives as
 * a POP to an entry with no remembered position on the same path and query:
 * its target lands on the anchor line and takes focus, as the browser's own
 * jump leaves it; a fragment that names nothing moves nothing, and an empty one
 * goes to the top. Back and Forward between such entries are POPs to entries
 * with a remembered position, restored like any other.
 *
 * The document's own first load without a fragment target is the exception: the
 * browser has already placed the page (the top on a new visit, the old position
 * on a reload or a Back into this document), and the visitor may have scrolled
 * the prerendered page before React attached. That position is kept and
 * remembered, never reset.
 */
const ScrollToTop = () => {
  const { pathname, search, hash, key } = useLocation();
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
  // The path and query of the location before this one, to tell a fragment
  // navigation within the open page from an arrival on it.
  const previousPageRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    lenisRef.current = lenis;
  }, [lenis]);

  // The key of the entry the browser is on: the committed location's, until a
  // `popstate` names another. The browser scrolls for a traversal or a fragment
  // (its own restoration, its jump to the target) before React commits the new
  // location, while the old location's effect is still listening: that scroll
  // belongs to the entry arrived at, and must not be remembered for the one
  // left, or Back would return to the wrong place.
  const browserKeyRef = useRef(key);

  // Capture phase, in a child of the router (a child's effects run first):
  // either puts this ahead of React Router's own `popstate` listener.
  useLayoutEffect(() => {
    const onPopState = () => {
      keyBrowserEntry();
      browserKeyRef.current = browserEntryKey();
    };
    window.addEventListener('popstate', onPopState, true);
    return () => window.removeEventListener('popstate', onPopState, true);
  }, []);

  useLayoutEffect(() => {
    browserKeyRef.current = key;
    if (key !== bootKeyRef.current) bootKeyRef.current = null;
    const isBoot = bootKeyRef.current !== null && navigationType === 'POP' && !positions.has(key);
    const keepPlace = isBoot && !fragmentTarget(hash);
    // Remembered now, not on the first scroll: a later Back to this entry (and
    // StrictMode's second run of this effect) must find a position.
    if (keepPlace) rememberPosition(key);
    const remembered = navigationType === 'POP' ? positions.get(key) : undefined;
    const page = pathname + search;
    const fragmentNavigation =
      navigationType === 'POP' && !isBoot && remembered === undefined && previousPageRef.current === page;
    previousPageRef.current = page;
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
      // A fragment that names nothing on the open page moves nothing, as in
      // the browser.
      if (fragmentNavigation && hash.length > 1) return null;
      const top = remembered ?? 0;
      if (lenis) lenis.scrollTo(top, { immediate: true });
      else window.scrollTo({ top, left: 0, behavior: 'instant' });
      return null;
    };
    const landed = keepPlace ? null : restore();
    // Once more after layout settles (the page may still be committing).
    const frame = keepPlace ? null : requestAnimationFrame(restore);
    let stopHolding = landed ? holdWhileRevealed(landed, restore) : null;
    // Remembered now, as on the first load: the browser's own jump to the
    // target can come and go before this effect listens, and a Back to this
    // entry must find where it was placed.
    if (fragmentNavigation) rememberPosition(key);
    const remember = () => {
      if (browserKeyRef.current === key) rememberPosition(key);
    };
    window.addEventListener('scroll', remember, { passive: true });
    // Keyboard users continue from the new page, or from the fragment's
    // target, as a native fragment navigation would leave them.
    const movesFocus = navigationType === 'PUSH' || fragmentNavigation;
    const focusStart = navigationType === 'PUSH' ? (landed ?? document.querySelector('main')) : landed;
    if (movesFocus) focusWithoutScroll(focusStart);
    // The fragment's target is not on the page yet (see above): land it when
    // it is. Not on the document's first load, which keeps its place.
    const awaitsTarget = !keepPlace && remembered === undefined && hash.length > 1 && !landed;
    let lateFrame: number | null = null;
    const stopWaiting = awaitsTarget
      ? whenFragmentTargetArrives(hash, () => {
          const target = restore();
          lateFrame = requestAnimationFrame(restore);
          if (target) stopHolding = holdWhileRevealed(target, restore);
          // Focus follows only if it is still where this navigation left it.
          const active = document.activeElement;
          if (movesFocus && (active === focusStart || active === document.body || !active)) {
            focusWithoutScroll(target);
          }
        })
      : null;
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      if (lateFrame !== null) cancelAnimationFrame(lateFrame);
      stopHolding?.();
      stopWaiting?.();
      window.removeEventListener('scroll', remember);
    };
  }, [pathname, search, hash, key, navigationType]);

  return null;
};

export default ScrollToTop;
