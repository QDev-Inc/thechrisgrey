/**
 * Colour theme state. `public/theme-init.js` applies the theme before first
 * paint; this module is the React-side reader/writer and must agree with it on
 * the storage key, the attribute, and the two `theme-color` values.
 */
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tcg-theme';
const THEME_COLOR: Record<Theme, string> = { light: '#f4f0e6', dark: '#0b110e' };
const THEME_EVENT = 'tcg-theme-change';

const isTheme = (value: unknown): value is Theme => value === 'light' || value === 'dark';

/** The theme currently applied to the document. Dark when nothing is set (SSR, prerender). */
export function getTheme(): Theme {
  if (typeof document === 'undefined') return 'dark';
  const applied = document.documentElement.getAttribute('data-theme');
  return isTheme(applied) ? applied : 'dark';
}

/** Applies a theme and remembers it. Storage failures (private mode) are non-fatal. */
export function setTheme(theme: Theme): void {
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme]);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // The choice still holds for this page view.
  }
  window.dispatchEvent(new Event(THEME_EVENT));
}

/** Subscribe to theme changes; shaped for `useSyncExternalStore`. */
export function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener(THEME_EVENT, onChange);
  return () => window.removeEventListener(THEME_EVENT, onChange);
}

/** Resolves a CSS colour role (e.g. `accent`) to its current value, for canvas/WebGL code. */
export function themeColor(role: 'canvas' | 'surface' | 'raised' | 'edge' | 'muted' | 'ink' | 'accent'): string {
  return getComputedStyle(document.documentElement).getPropertyValue(`--color-${role}`).trim();
}

export type ThemeColorRole = Parameters<typeof themeColor>[0];
