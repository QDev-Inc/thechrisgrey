import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { REDUCED_MOTION_QUERY } from '../utils/motion';

gsap.registerPlugin(ScrollTrigger);

type LenisContextValue = {
  lenis: Lenis | null;
  scrollTo: (target: string | number | HTMLElement, options?: { immediate?: boolean; offset?: number }) => void;
};

export const LenisContext = createContext<LenisContextValue>({
  lenis: null,
  scrollTo: () => {},
});

export function useLenisContext() {
  return useContext(LenisContext);
}

/** Elements that take focus without a tabindex of their own. */
export const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, summary, [tabindex], [contenteditable]';

/**
 * The element a click on `anchor` scrolls to on the current page, or null when
 * the link leads anywhere else (another path or query, a new window, a
 * download, an empty or unknown fragment) and the click should stay native.
 */
export function samePageAnchorTarget(anchor: HTMLAnchorElement): HTMLElement | null {
  if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return null;
  const url = new URL(anchor.href, window.location.href);
  const here = window.location;
  if (url.origin !== here.origin || url.pathname !== here.pathname || url.search !== here.search) return null;
  let id: string;
  try {
    id = decodeURIComponent(url.hash.slice(1));
  } catch {
    return null;
  }
  return id ? document.getElementById(id) : null;
}

/**
 * In-page hash links (the /about "Read the story" button, the /links jump nav,
 * the /privacy contents, the skip link): one scroll that lands every target at
 * the page's `scroll-padding-top` (src/index.css), smooth through Lenis when it
 * runs and instant when motion is reduced.
 *
 * The browser's own fragment jump is cancelled rather than raced. Left alone it
 * pushes a history entry and fires `popstate`, which React Router reads as a
 * POP to a new location key, and ScrollToTop then restores that key's
 * remembered position (whatever the first entry had) instead of the target.
 * The hash is written with `replaceState`, keeping React Router's history state,
 * and focus moves to the target as the native jump would move the keyboard's
 * starting point, so the next Tab continues from there.
 */
function useSamePageAnchors(lenis: Lenis | null) {
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(anchor instanceof HTMLAnchorElement)) return;
      const target = samePageAnchorTarget(anchor);
      if (!target) return;

      event.preventDefault();
      if (lenis && !lenis.isStopped) lenis.scrollTo(target);
      else target.scrollIntoView({ block: 'start' });
      if (window.location.hash !== anchor.hash) {
        window.history.replaceState(window.history.state, '', anchor.hash);
      }
      if (!target.matches(FOCUSABLE)) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    };

    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [lenis]);
}

export function useLenisInstance() {
  const [lenis, setLenis] = useState<Lenis | null>(null);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (prefersReducedMotion) return;

    const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

    const instance = new Lenis({
      lerp: isTouchDevice ? 0.07 : 0.1,
      duration: 1.2,
      orientation: 'vertical',
      touchMultiplier: isTouchDevice ? 1.5 : 2,
      smoothWheel: true,
    });

    // Bridge Lenis to GSAP ScrollTrigger: scrub-linked reveals read Lenis's
    // animated scroll position (not native scroll), and both run off GSAP's single
    // ticker clock — eliminating the scrub lag/jitter on the homepage's sticky scroll.
    instance.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => instance.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    ScrollTrigger.refresh();

    // Lenis must be constructed in a browser-only context (window-dependent +
    // matchMedia check above), so this useEffect IS the construction site.
    // Exposing the instance via context provider requires it in state, not a
    // ref. The setState here is the API, not an anti-pattern.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLenis(instance);

    return () => {
      gsap.ticker.remove(tick);
      instance.off('scroll', ScrollTrigger.update);
      instance.destroy();
      // Cleanup runs after unmount; rule doesn't flag setState here.
      setLenis(null);
    };
  }, []);

  useSamePageAnchors(lenis);

  const scrollTo = useCallback(
    (target: string | number | HTMLElement, options?: { immediate?: boolean; offset?: number }) => {
      if (lenis) {
        lenis.scrollTo(target, options);
      } else {
        if (typeof target === 'number') {
          window.scrollTo({ top: target, left: 0, behavior: 'instant' });
        }
      }
    },
    [lenis],
  );

  // Stable while the instance is unchanged, so the context does not re-render
  // every consumer (or update a page still hydrating) on each provider render.
  return useMemo(() => ({ lenis, scrollTo }), [lenis, scrollTo]);
}
