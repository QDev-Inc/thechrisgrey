import { useState, useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { useHydrated } from './useHydrated';
import { createLogger } from '../utils/logger';

const log = createLogger('SessionStorage');

/**
 * Custom hook for managing state persisted in sessionStorage.
 * Handles JSON serialization with Date revival for timestamp fields.
 *
 * Hydration-safe: a prerendered page cannot know what this tab stored, so on a
 * hydration render the hook starts from `initialValue` (matching the server
 * markup) and restores the stored value in a layout effect, before the browser
 * paints. Any other mount (a client-side navigation) reads storage straight
 * away, as before.
 */
export function useSessionStorage<T>(
  key: string,
  initialValue: T,
): [T, (value: T | ((prev: T) => T)) => void, () => void] {
  const hydrated = useHydrated();
  const [storedValue, setStoredValue] = useState<T>(() =>
    hydrated ? readStoredValue(key, initialValue) : initialValue,
  );

  // Set while a hydration mount still has to pull the stored value in.
  const pendingRestore = useRef(!hydrated);
  // The seed value the restore replaced: its pending write-back is skipped so it
  // never overwrites what the tab stored.
  const skipWriteOf = useRef<{ value: T } | null>(null);

  useLayoutEffect(() => {
    if (!pendingRestore.current) return;
    pendingRestore.current = false;
    const stored = readStoredValue<T | typeof NOT_STORED>(key, NOT_STORED);
    if (stored !== NOT_STORED) {
      skipWriteOf.current = { value: storedValue };
      // The two-pass render hydration needs: the first pass matched the server
      // markup, this one brings in what only the browser knows. A layout
      // effect, so the restored value is what the visitor first sees.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setStoredValue(stored);
    }
    // Runs once, on the hydration mount; storedValue is the seed it replaces.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  // Sync to sessionStorage whenever value changes
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }
    if (skipWriteOf.current && Object.is(skipWriteOf.current.value, storedValue)) {
      skipWriteOf.current = null;
      return;
    }

    try {
      window.sessionStorage.setItem(key, JSON.stringify(storedValue));
    } catch (error) {
      log.warn('write_failed', { key, error: error instanceof Error ? error.message : String(error) });
    }
  }, [key, storedValue]);

  // Setter that handles both direct values and updater functions
  const setValue = useCallback((value: T | ((prev: T) => T)) => {
    setStoredValue((prev) => {
      const nextValue = value instanceof Function ? value(prev) : value;
      return nextValue;
    });
  }, []);

  // Clear function to reset to initial value and remove from storage
  const clearValue = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(key);
    }
    setStoredValue(initialValue);
  }, [key, initialValue]);

  return [storedValue, setValue, clearValue];
}

const NOT_STORED = Symbol('not stored');

function readStoredValue<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') {
    return fallback;
  }

  try {
    const item = window.sessionStorage.getItem(key);
    if (item) {
      return JSON.parse(item, dateReviver);
    }
    return fallback;
  } catch (error) {
    log.warn('read_failed', { key, error: error instanceof Error ? error.message : String(error) });
    return fallback;
  }
}

/**
 * JSON reviver function that converts ISO date strings back to Date objects.
 * Handles timestamp fields commonly used in chat messages.
 */
function dateReviver(_key: string, value: unknown): unknown {
  if (typeof value === 'string') {
    // ISO 8601 date format regex
    const isoDateRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/;
    if (isoDateRegex.test(value)) {
      return new Date(value);
    }
  }
  return value;
}
