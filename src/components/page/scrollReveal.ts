import { createContext, useContext, useEffect, type RefObject } from 'react';
import { isMotionDisabled } from '../../utils/motion';

/**
 * One-time scroll reveals built into the page primitives: PhotoFrame's wipe,
 * RuleDraw's hairline (which SectionHeading draws beside its eyebrow) and
 * Reveal's rows (useScrollRevealTargets).
 *
 * The markup is always the final state. After mount, an element that starts
 * below the viewport is marked `data-enter="armed"`, which the "Scroll reveals
 * for the page primitives" rules in src/index.css turn into its hidden start
 * state. When its top crosses 85% of the viewport height it becomes
 * `data-enter="shown"` and a CSS transition plays it in, once. An element that
 * is on screen, or above it, when it is first measured is never armed, so
 * nothing the visitor has already seen disappears and replays (the hero's own
 * entrance covers what is in the first screen). The prerender crawl and
 * reduced motion never arm anything, and the CSS is gated on html.motion-ok and
 * the reduced-motion query too, so a setting changed later still wins.
 *
 * CSS transitions rather than GSAP: no per-frame script while scrolling, and
 * nothing for GSAP's CSSPlugin to fold into an inline transform. One shared
 * IntersectionObserver serves every element; elements that cross the line in
 * the same callback (two photographs side by side) are staggered in document
 * order through `--enter-order`.
 *
 * The observer's root runs from far above the viewport down to the reveal
 * line, so "its top is above the line" is a single intersecting state. An
 * IntersectionObserver reports only changes of that state: with a root that
 * ended at the viewport's top, a jump from below the line to above the
 * viewport (the End key, find-in-page, an instant anchor jump) would go from
 * not intersecting to not intersecting, deliver nothing, and leave the element
 * hidden until the visitor scrolled its top edge back into view. Chromium also
 * measures an armed frame through its own clip-path (a zero-height line at its
 * top edge) and a rule through its scale (zero width); both keep the top edge,
 * so only the top decides, which is the rule wanted here.
 */

/**
 * The observer's root: from far above the viewport (any page is shorter than
 * this) to the reveal line, 15% above the viewport's bottom edge.
 */
export const REVEAL_ROOT_MARGIN = '100000px 0px -15% 0px';
/** Elements beyond this place in one batch share the last delay, so a long batch never lags. */
export const MAX_ENTER_ORDER = 3;

type RevealState = 'measuring' | 'armed';

const states = new Map<Element, RevealState>();
let observer: IntersectionObserver | null = null;

function release(element: Element) {
  states.delete(element);
  observer?.unobserve(element);
}

const inDocumentOrder = (a: Element, b: Element) =>
  a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;

function onEntries(entries: IntersectionObserverEntry[]) {
  const crossed: Element[] = [];
  for (const entry of entries) {
    const element = entry.target;
    const state = states.get(element);
    if (!state) continue;
    const { top } = entry.boundingClientRect;
    if (state === 'measuring') {
      // The observer's first report: decide once, from real post-layout geometry
      // (after ScrollToTop or a back-navigation has restored the scroll).
      if (top < window.innerHeight) {
        release(element);
      } else {
        states.set(element, 'armed');
        element.setAttribute('data-enter', 'armed');
      }
      continue;
    }
    // Armed: play once the top is above the reveal line. The root reaches far
    // above the viewport, so this also holds after a jump carried the element
    // past the viewport in one step (see the module comment).
    if (entry.isIntersecting) crossed.push(element);
  }
  crossed.sort(inDocumentOrder).forEach((element, index) => {
    release(element);
    (element as HTMLElement).style.setProperty('--enter-order', String(Math.min(index, MAX_ENTER_ORDER)));
    element.setAttribute('data-enter', 'shown');
  });
}

function observe(element: Element) {
  observer ??= new IntersectionObserver(onEntries, { rootMargin: REVEAL_ROOT_MARGIN });
  states.set(element, 'measuring');
  observer.observe(element);
}

function forget(element: HTMLElement) {
  release(element);
  element.removeAttribute('data-enter');
  element.style.removeProperty('--enter-order');
}

/**
 * Whether anything may be armed now. Without html.motion-ok (the prerender
 * crawl, or theme-init.js not run) the CSS would never play the reveal, so
 * arming would only hide the element.
 */
const canArm = () =>
  !isMotionDisabled() &&
  typeof IntersectionObserver !== 'undefined' &&
  document.documentElement.classList.contains('motion-ok');

/**
 * Gives the element behind `ref` a one-time scroll reveal (see the module
 * comment). Its CSS selects on `data-enter`; the hook only sets that attribute,
 * so the first render, the server render and the prerendered HTML are all the
 * finished element.
 */
export function useScrollReveal(ref: RefObject<HTMLElement | null>, enabled = true): void {
  useEffect(() => {
    const element = ref.current;
    if (!element || !enabled || !canArm()) return;

    observe(element);
    return () => forget(element);
  }, [ref, enabled]);
}

/**
 * useScrollReveal for several elements inside the one behind `ref`: each
 * element `select` returns gets its own reveal, armed only if it starts below
 * the viewport, so a list assembles row by row as it is scrolled to and rows
 * that cross the line together are staggered. `select` runs once, after
 * mount, and must be a stable function (declare it at module level).
 */
export function useScrollRevealTargets(
  ref: RefObject<HTMLElement | null>,
  select: (root: HTMLElement) => HTMLElement[],
  enabled = true,
): void {
  useEffect(() => {
    const root = ref.current;
    if (!root || !enabled || !canArm()) return;

    const targets = select(root);
    targets.forEach(observe);
    return () => targets.forEach(forget);
  }, [ref, select, enabled]);
}

/**
 * What the motion wrappers around a primitive already do to it, so a primitive
 * never doubles their effect. `entrance`: an ancestor (Reveal) already plays an
 * entrance, so the primitive adds none. `parallax`: an ancestor (Parallax)
 * moves and scales the photograph, so PhotoFrame's reveal leaves the image
 * alone and only wipes the frame.
 */
export interface MotionScope {
  entrance: boolean;
  parallax: boolean;
}

export const MotionScopeContext = createContext<MotionScope>({ entrance: false, parallax: false });

export const useMotionScope = (): MotionScope => useContext(MotionScopeContext);
