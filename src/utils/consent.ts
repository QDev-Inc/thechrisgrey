/** Optional analytics start only after explicit consent. */
const CONSENT_KEY = 'tcg-analytics-consent';

export type ConsentValue = 'granted' | 'denied';

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** Calls back when the choice changes, in this tab or in another one on the site. */
export function subscribeToConsent(callback: () => void): () => void {
  // `key` is null when a tab clears the whole storage.
  const onStorage = (event: StorageEvent) => {
    if (event.key === CONSENT_KEY || event.key === null) callback();
  };
  listeners.add(callback);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(callback);
    window.removeEventListener('storage', onStorage);
  };
}

export function getConsent(): ConsentValue | null {
  try {
    const value = localStorage.getItem(CONSENT_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    // localStorage can throw in private mode / when storage is disabled.
    return null;
  }
}

export function setConsent(value: ConsentValue): void {
  try {
    localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // No-op: failing to persist consent must never break the page.
  }
  notify();
}

/** Clear the stored choice so the banner shows again (e.g. a "cookie settings" link). */
export function clearConsent(): void {
  try {
    localStorage.removeItem(CONSENT_KEY);
  } catch {
    // No-op.
  }
  notify();
}
