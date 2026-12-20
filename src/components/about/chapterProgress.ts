/**
 * Where the reader is in a ChapterStory, derived from geometry alone.
 *
 * Nothing here remembers the previous answer: each measurement reads where the
 * chapters are now and returns the chapter and progress for that position, so
 * a jump (an anchor, the End key, find-in-page), a resize or a back/forward
 * restore lands on the right chapter without replaying the ones in between.
 */

/**
 * The reading line, as a fraction of the viewport height from its top. A
 * chapter takes over once its top edge has risen to this line.
 */
export const READING_LINE = 0.55;

/**
 * The active chapter: the last one whose top is at or above the reading line,
 * or the first while none has reached it. `tops` are viewport-relative and in
 * document order.
 */
export function activeChapterIndex(tops: readonly number[], line: number): number {
  let active = 0;
  tops.forEach((top, index) => {
    if (top <= line) active = index;
  });
  return active;
}

/**
 * How far the reading line has travelled through the story, from the first
 * chapter's top (`start`) to the last chapter's bottom (`end`), clamped to 0..1.
 */
export function storyProgress(start: number, end: number, line: number): number {
  if (!(end > start)) return 0;
  return Math.min(1, Math.max(0, (line - start) / (end - start)));
}

export type ChapterState = 'before' | 'active' | 'after';

/** A chapter's place relative to the active one, which its photo and marker style from. */
export const chapterState = (index: number, active: number): ChapterState =>
  index < active ? 'before' : index === active ? 'active' : 'after';
