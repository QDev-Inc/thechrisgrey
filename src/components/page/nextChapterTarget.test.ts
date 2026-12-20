import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../routes';
import { IMAGERY, SUPPORTING_IMAGERY, type SiteImage } from '../../data/imagery';
import { CHAPTER_IMAGERY, backdropFor, nextChapterFor } from './nextChapterTarget';

const photo: SiteImage = { ...IMAGERY.altivum };

describe('CHAPTER_IMAGERY', () => {
  it('lists exactly the chapters of the reading order', () => {
    expect(Object.keys(CHAPTER_IMAGERY).sort()).toEqual(CHAPTERS.map((chapter) => chapter.path).sort());
  });

  it('names primary pictures only, never a supporting one', () => {
    const supporting = new Set<SiteImage>(Object.values(SUPPORTING_IMAGERY));
    const primaries = new Set<SiteImage | null>(Object.values(IMAGERY));
    for (const image of Object.values(CHAPTER_IMAGERY)) {
      expect(primaries.has(image)).toBe(true);
      if (image) expect(supporting.has(image)).toBe(false);
    }
  });
});

describe('backdropFor', () => {
  it('takes a photograph shown in black and white', () => {
    expect(backdropFor(photo)).toBe(photo);
  });

  it('leaves out issuer art kept in its own colours', () => {
    expect(backdropFor({ ...photo, color: true })).toBeUndefined();
    expect(backdropFor(IMAGERY.aws)).toBeUndefined();
  });

  it('leaves out artwork that shows no photograph', () => {
    expect(backdropFor({ ...photo, photograph: null })).toBeUndefined();
    expect(backdropFor(IMAGERY.podcast)).toBeUndefined();
  });

  it('has nothing for an empty slot', () => {
    expect(backdropFor(null)).toBeUndefined();
    expect(backdropFor(undefined)).toBeUndefined();
  });
});

describe('nextChapterFor', () => {
  it("gives the next chapter, its place, the count, and that page's photograph", () => {
    expect(nextChapterFor('/about')).toEqual({
      chapter: CHAPTERS[1],
      position: 2,
      total: CHAPTERS.length,
      picture: IMAGERY.altivum,
    });
  });

  it('wraps from the last chapter to the first', () => {
    const last = CHAPTERS[CHAPTERS.length - 1].path;
    expect(nextChapterFor(last)).toMatchObject({ chapter: CHAPTERS[0], position: 1 });
  });

  it('has nothing for a page outside the reading order', () => {
    expect(nextChapterFor('/contact')).toBeUndefined();
  });
});
