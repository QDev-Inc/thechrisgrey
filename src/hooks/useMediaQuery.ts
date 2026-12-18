import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, re-rendering when it changes.
 *
 * `serverValue` is what the build-time server render and the hydration render
 * use, since neither can know the visitor's screen. Pick the value whose
 * markup is the safer first paint; the visitor's real value follows in the
 * render straight after hydration. On a client-side navigation the real value
 * is used from the first render.
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}
