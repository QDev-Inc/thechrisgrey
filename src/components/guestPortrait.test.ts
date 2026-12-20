import { describe, it, expect } from 'vitest';
import { portraitWidths } from './guestPortrait';

describe('portraitWidths', () => {
  it('offers every standard width a large square upload can fill at 3:4', () => {
    // A 1080px square cuts to 810x1080.
    expect(portraitWidths({ width: 1080, height: 1080 })).toEqual([320, 480, 640, 800]);
  });

  it("adds the cut's own width when it falls short of the largest", () => {
    // 1024 square: the 3:4 cut is 768 wide.
    expect(portraitWidths({ width: 1024, height: 1024 })).toEqual([320, 480, 640, 768]);
    // A small upload offers only what it has, never an upscale.
    expect(portraitWidths({ width: 400, height: 400 })).toEqual([300]);
  });

  it('is limited by the height of a landscape upload', () => {
    // 2000x900: the 3:4 cut is 675 wide.
    expect(portraitWidths({ width: 2000, height: 900 })).toEqual([320, 480, 640, 675]);
  });

  it('falls back to the standard widths without usable dimensions', () => {
    expect(portraitWidths()).toEqual([320, 480, 640, 800]);
    expect(portraitWidths({ width: 0, height: 1080 })).toEqual([320, 480, 640, 800]);
  });
});
