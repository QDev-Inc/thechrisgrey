import { afterEach, describe, expect, it, vi } from 'vitest';
import { getTheme, setTheme, subscribeTheme, THEME_STORAGE_KEY } from './theme';

describe('theme', () => {
  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    localStorage.clear();
  });

  it('defaults to dark when nothing has been applied', () => {
    expect(getTheme()).toBe('dark');
  });

  it('ignores an unknown data-theme value', () => {
    document.documentElement.setAttribute('data-theme', 'sepia');
    expect(getTheme()).toBe('dark');
  });

  it('applies, stores, and announces a change', () => {
    const meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.appendChild(meta);
    const listener = vi.fn();
    const unsubscribe = subscribeTheme(listener);

    setTheme('light');

    expect(getTheme()).toBe('light');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(meta.content).toBe('#f4f0e6');
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    setTheme('dark');
    expect(listener).toHaveBeenCalledTimes(1);
    meta.remove();
  });

  it('still switches when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => setTheme('light')).not.toThrow();
    expect(getTheme()).toBe('light');
    spy.mockRestore();
  });
});
