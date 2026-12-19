import { useSyncExternalStore } from 'react';
import { REDUCED_MOTION_QUERY, isMotionDisabled } from '../utils/motion';
import { useMediaQuery } from './useMediaQuery';

/**
 * True while the visitor has `prefers-reduced-motion: reduce` set, re-rendering
 * if they toggle the OS/browser setting mid-session.
 *
 * Use this wherever a live rAF loop has to react to the preference changing
 * (the R3F canvases). The server render and hydration assume motion is allowed;
 * those canvases only mount after hydration anyway.
 *
 * Exists so the query string is not hand-written at each canvas: a typo fails
 * open (`matches` false), animating for exactly the visitor who asked it not to.
 */
export function useReducedMotion(): boolean {
  return useMediaQuery(REDUCED_MOTION_QUERY);
}

const subscribeToReducedMotion = (onChange: () => void) => {
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
};

/**
 * `isMotionDisabled()` for render-time decisions: true for reduced motion and
 * during the prerender crawl.
 *
 * Markup that differs between the still and animated versions of a component
 * must not call `isMotionDisabled()` while rendering. The crawl's server render
 * is still (motion is off there), so a visitor's hydration render has to be
 * still too, or React discards the prerendered nodes. This hook returns true
 * on the server render and during hydration, then the visitor's real setting.
 */
export function useMotionDisabled(): boolean {
  return useSyncExternalStore(subscribeToReducedMotion, isMotionDisabled, () => true);
}
