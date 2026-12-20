import { describe, expect, it } from 'vitest';
import { activeChapterIndex, chapterState, storyProgress } from './chapterProgress';

describe('activeChapterIndex', () => {
  const line = 500;

  it('names the first chapter while none has reached the reading line', () => {
    expect(activeChapterIndex([900, 1500, 2100], line)).toBe(0);
  });

  it('names the last chapter whose top is at or above the line', () => {
    expect(activeChapterIndex([-300, 500, 1100], line)).toBe(1);
    expect(activeChapterIndex([-900, -300, 300], line)).toBe(2);
  });

  it('answers from the current geometry alone, so a jump past several chapters lands on the right one', () => {
    // From the top of the story straight to its end, and straight back.
    expect(activeChapterIndex([-2000, -1400, -800], line)).toBe(2);
    expect(activeChapterIndex([700, 1300, 1900], line)).toBe(0);
  });

  it('handles an empty story', () => {
    expect(activeChapterIndex([], line)).toBe(0);
  });
});

describe('storyProgress', () => {
  it('runs from 0 at the first chapter top to 1 at the last chapter bottom', () => {
    expect(storyProgress(500, 2500, 500)).toBe(0);
    expect(storyProgress(0, 2000, 500)).toBe(0.25);
    expect(storyProgress(-2000, 500, 500)).toBe(1);
  });

  it('clamps before and after the story', () => {
    expect(storyProgress(900, 2900, 500)).toBe(0);
    expect(storyProgress(-3000, -1000, 500)).toBe(1);
  });

  it('is 0 for a story with no height', () => {
    expect(storyProgress(100, 100, 500)).toBe(0);
    expect(storyProgress(Number.NaN, 100, 500)).toBe(0);
  });
});

describe('chapterState', () => {
  it('places each chapter before, at or after the active one', () => {
    expect([0, 1, 2].map((index) => chapterState(index, 1))).toEqual(['before', 'active', 'after']);
  });
});
