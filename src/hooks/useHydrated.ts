import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};

/**
 * False on the server render and during hydration, true on every other render.
 *
 * Prerendered pages are hydrated (src/main.tsx): the visitor's first render must
 * produce exactly the markup the build-time server render saved, so it cannot
 * read anything that only exists in the visitor's browser (WebGL support, the
 * viewport, storage). Gate such a value on this hook. React renders the
 * deterministic default while hydrating, then re-renders right away with the
 * browser's value. A client-side navigation is not a hydration, so it gets true
 * from the first render.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
