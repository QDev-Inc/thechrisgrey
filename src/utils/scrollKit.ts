import type gsap from 'gsap';
import type { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Where the shared code finds GSAP without importing it.
 *
 * GSAP and ScrollTrigger are 44 KB gzipped, and only the pages that animate
 * with them need them. Those pages import `utils/gsap.ts`, which hands the
 * loaded library over here. Everything every page loads (the smooth-scroll
 * clock, the poster hero, the re-measure hook) reads it through this module,
 * whose own imports are types only: one static import of gsap from shared code
 * puts it back on every route's boot path (gsap.test.ts holds that line).
 */
export interface ScrollKit {
  gsap: typeof gsap;
  ScrollTrigger: typeof ScrollTrigger;
}

let kit: ScrollKit | null = null;
const waiting = new Set<(kit: ScrollKit) => void>();

/** Called once by `utils/gsap.ts`, when a page brings GSAP in. */
export function provideScrollKit(loaded: ScrollKit): void {
  kit = loaded;
  const callbacks = [...waiting];
  waiting.clear();
  for (const callback of callbacks) callback(loaded);
}

/** GSAP if some page has loaded it, else null. Never starts a load. */
export function peekScrollKit(): ScrollKit | null {
  return kit;
}

/** Calls back with GSAP, at once when it is already loaded. Never starts a load. Returns an unsubscribe. */
export function onScrollKit(callback: (kit: ScrollKit) => void): () => void {
  if (kit) {
    callback(kit);
    return () => {};
  }
  waiting.add(callback);
  return () => void waiting.delete(callback);
}
