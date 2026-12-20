/** Horizontal distance from the anchor point to the preview's centre, in px. */
export const PREVIEW_OFFSET = 230;
/** Smallest gap kept between the preview and the edge of the viewport, in px. */
export const PREVIEW_EDGE = 16;
/** The most the preview leans while following the pointer, in degrees either way. */
export const PREVIEW_MAX_TILT = 9;

const TILT = (PREVIEW_MAX_TILT * Math.PI) / 180;

interface Size {
  width: number;
  height: number;
}

const clamp = (min: number, max: number, value: number) =>
  // A viewport narrower than the card has no valid range: centre it instead.
  max < min ? (min + max) / 2 : Math.min(max, Math.max(min, value));

/**
 * Where the work-index preview's centre goes for an anchor point (the pointer,
 * or the end of a focused row's title): PREVIEW_OFFSET to the right of it, at
 * the same height, kept far enough from every edge that the whole card is on
 * screen, even at its full tilt.
 */
export function previewCentre(anchorX: number, anchorY: number, card: Size, viewport: Size) {
  // Half the bounding box of the card rotated by PREVIEW_MAX_TILT.
  const halfWidth = (card.width * Math.cos(TILT) + card.height * Math.sin(TILT)) / 2;
  const halfHeight = (card.height * Math.cos(TILT) + card.width * Math.sin(TILT)) / 2;
  return {
    x: clamp(halfWidth + PREVIEW_EDGE, viewport.width - halfWidth - PREVIEW_EDGE, anchorX + PREVIEW_OFFSET),
    y: clamp(halfHeight + PREVIEW_EDGE, viewport.height - halfHeight - PREVIEW_EDGE, anchorY),
  };
}

/**
 * The anchor point for a row reached by keyboard: just after the end of its
 * title text (not the title's grid cell, which spans the row), at the row's
 * vertical centre.
 */
export function rowAnchor(row: HTMLElement) {
  const rowRect = row.getBoundingClientRect();
  const title = row.querySelector('h3');
  let right = rowRect.left + rowRect.width / 2;
  if (title) {
    const range = document.createRange();
    range.selectNodeContents(title);
    right = range.getBoundingClientRect().right;
  }
  return { x: right, y: rowRect.top + rowRect.height / 2 };
}
