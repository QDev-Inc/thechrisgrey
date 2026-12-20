import { useEffect, useRef } from 'react';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Re-measure every ScrollTrigger after `content` changes.
 *
 * A page that renders build-time data and then swaps in a newer copy from the
 * CMS (the /blog index, the podcast guests) can change its height after the
 * triggers below it measured their start and end lines, which then fire at
 * stale scroll positions. The effect runs after the commit that changed the
 * layout, so the refresh measures the new one. The first render, and a
 * revalidation that returned the same content (the same reference), refresh
 * nothing.
 *
 * ScrollTrigger is registered with GSAP by useLenis, which every page mounts.
 */
export function useRefreshScrollOnChange(content: unknown): void {
  const measured = useRef(content);
  useEffect(() => {
    if (measured.current === content) return;
    measured.current = content;
    ScrollTrigger.refresh();
  }, [content]);
}
