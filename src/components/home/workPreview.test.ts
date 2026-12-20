import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PREVIEW_EDGE,
  PREVIEW_MAX_TILT,
  PREVIEW_OFFSET,
  previewCentre,
  rowAnchor,
  withNeighbours,
} from './workPreview';

const CARD = { width: 272, height: 336 };
const VIEWPORT = { width: 1440, height: 900 };
// Half the bounding box of the card at its full tilt: what must stay on screen.
const TILT = (PREVIEW_MAX_TILT * Math.PI) / 180;
const HALF_W = (CARD.width * Math.cos(TILT) + CARD.height * Math.sin(TILT)) / 2;
const HALF_H = (CARD.height * Math.cos(TILT) + CARD.width * Math.sin(TILT)) / 2;

describe('previewCentre', () => {
  it('sits PREVIEW_OFFSET to the right of the anchor, at its height, when that fits', () => {
    expect(previewCentre(400, 450, CARD, VIEWPORT)).toEqual({ x: 400 + PREVIEW_OFFSET, y: 450 });
  });

  it('stops at the right edge, tilt included, instead of running off screen', () => {
    const { x } = previewCentre(1400, 450, CARD, VIEWPORT);
    expect(x + HALF_W).toBeCloseTo(VIEWPORT.width - PREVIEW_EDGE);
  });

  it('stays below the top and above the bottom of the viewport, tilt included', () => {
    expect(previewCentre(400, 0, CARD, VIEWPORT).y - HALF_H).toBeCloseTo(PREVIEW_EDGE);
    expect(previewCentre(400, VIEWPORT.height, CARD, VIEWPORT).y + HALF_H).toBeCloseTo(VIEWPORT.height - PREVIEW_EDGE);
  });

  it('never returns the unpositioned origin, which would clip the card into the top-left corner', () => {
    const { x, y } = previewCentre(0, 0, CARD, VIEWPORT);
    expect(x - HALF_W).toBeGreaterThanOrEqual(PREVIEW_EDGE - 1e-9);
    expect(y - HALF_H).toBeGreaterThanOrEqual(PREVIEW_EDGE - 1e-9);
  });

  it('centres the card in a viewport too small to hold it', () => {
    expect(previewCentre(10, 10, CARD, { width: 200, height: 300 })).toEqual({ x: 100, y: 150 });
  });
});

describe('rowAnchor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("anchors to the end of the title's text at the row's vertical centre", () => {
    const row = document.createElement('a');
    row.innerHTML = '<h3>Personal Biography</h3>';
    vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 300, 1440, 120));
    const range = { selectNodeContents: vi.fn(), getBoundingClientRect: () => new DOMRect(80, 320, 520, 80) };
    vi.spyOn(document, 'createRange').mockReturnValue(range as unknown as Range);

    expect(rowAnchor(row)).toEqual({ x: 600, y: 360 });
    expect(range.selectNodeContents).toHaveBeenCalledWith(row.querySelector('h3'));
  });
});

describe('withNeighbours', () => {
  it('adds the row and the rows either side', () => {
    expect([...withNeighbours(new Set(), 3, 8)].sort()).toEqual([2, 3, 4]);
  });

  it('stops at the first and last rows', () => {
    expect([...withNeighbours(new Set(), 0, 8)].sort()).toEqual([0, 1]);
    expect([...withNeighbours(new Set(), 7, 8)].sort()).toEqual([6, 7]);
  });

  it('keeps what is already loaded', () => {
    expect([...withNeighbours(new Set([6]), 1, 8)].sort()).toEqual([0, 1, 2, 6]);
  });

  it('returns the same set when nothing new is needed, so the state update is a no-op', () => {
    const loaded = new Set([1, 2, 3]);
    expect(withNeighbours(loaded, 2, 8)).toBe(loaded);
  });
});
