import { useMemo, useSyncExternalStore } from 'react';
import { getTheme, subscribeTheme, themeColor, type Theme } from '../utils/theme';

const getServerTheme = (): Theme => 'dark';

/**
 * Resolved colour values for code that cannot use CSS variables directly
 * (WebGL materials, canvas backgrounds, third-party diagram themes). Recomputed
 * when the visitor switches theme.
 */
export function useThemeColors() {
  const theme = useSyncExternalStore(subscribeTheme, getTheme, getServerTheme);
  return useMemo(
    () => ({
      theme,
      canvas: themeColor('canvas'),
      surface: themeColor('surface'),
      raised: themeColor('raised'),
      muted: themeColor('muted'),
      ink: themeColor('ink'),
      accent: themeColor('accent'),
    }),
    [theme],
  );
}
