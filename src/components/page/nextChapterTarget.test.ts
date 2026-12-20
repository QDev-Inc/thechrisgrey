import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../routes';
import { IMAGERY, SUPPORTING_IMAGERY, type SiteImage } from '../../data/imagery';
import { CHAPTER_IMAGERY, backdropFor, backdropSizes, coverScale, nextChapterFor } from './nextChapterTarget';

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

describe('coverScale', () => {
  it('is how much wider than its frame object-cover draws a wider picture', () => {
    expect(coverScale({ width: 1440, height: 1080 })).toBeCloseTo(4 / 3);
    expect(coverScale({ width: 1600, height: 900 }, 16 / 9)).toBe(1);
  });

  it('is 1 for a picture as tall as the frame or taller, and for unknown dimensions', () => {
    expect(coverScale({ width: 1200, height: 1200 })).toBe(1);
    expect(coverScale({ width: 1200, height: 1236 })).toBe(1);
    expect(coverScale({ width: 0, height: 0 })).toBe(1);
  });
});

describe('backdropSizes', () => {
  const withSize = (width: number, height: number): SiteImage => ({ ...photo, src: { ...photo.src, width, height } });

  it("states the square frame's width for a square or taller picture", () => {
    expect(backdropSizes(withSize(1200, 1236))).toBe(
      '(min-width: 52.5rem) 480px, (min-width: 40rem) calc(62vw - 40px), calc(62vw - 25px)',
    );
  });

  it('states the wider width a landscape picture is drawn at, so it is never stretched', () => {
    // The /foundation photograph is 4:3: drawn 640px wide in the 480px square.
    expect(backdropSizes(withSize(1440, 1080))).toBe(
      '(min-width: 52.5rem) 640px, (min-width: 40rem) calc(1.333 * (62vw - 40px)), calc(1.333 * (62vw - 25px))',
    );
  });
});
