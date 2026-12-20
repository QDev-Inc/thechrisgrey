import type { CSSProperties } from 'react';

/**
 * The props that pair a PosterKeyword with the question heading under it (see
 * PosterKeyword.tsx, and "Poster keywords" in src/index.css).
 */

export type KeywordScale = 'band' | 'row';

/**
 * Props for the wrapper that holds the word and the heading. `above` is the
 * height of anything in the wrapper above the word (an eyebrow row), so the
 * heading's scroll margin covers it too.
 */
export const keywordScope = (keyword: string, scale: KeywordScale, above?: string) => ({
  'data-keyword-scope': scale,
  style: {
    '--keyword-chars': [...keyword].length,
    ...(above ? { '--keyword-above': above } : {}),
  } as CSSProperties,
});

/** Props for the heading under the word: the fragment target. */
export const KEYWORD_TARGET = { 'data-keyword-target': '' } as const;
