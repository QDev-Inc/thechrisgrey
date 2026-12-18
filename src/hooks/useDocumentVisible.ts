import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
};

/**
 * True while the document is foregrounded, updated on `visibilitychange`.
 *
 * Every rAF-driven surface needs this: a backgrounded tab keeps running the
 * render loop and burning GPU/battery off-screen unless the loop is explicitly
 * paused. Extracted so the R3F canvases stop hand-rolling the identical state +
 * listener pair (AltiMascot and TopologyScene had it byte-for-byte). The server
 * render and hydration assume a visible page.
 */
export function useDocumentVisible(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => !document.hidden,
    () => true,
  );
}
