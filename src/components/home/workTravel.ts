/**
 * Screens where the home work index travels sideways as the page scrolls:
 * motion allowed, at least a tablet's width, and a viewport tall enough to
 * hold the heading, a row of panels and the progress cue under the fixed nav
 * (40rem beside the heading's two-column desktop layout, 48rem below it).
 * Everything else gets the swipeable track: reduced motion, the prerender
 * crawl, a page without JavaScript, and phones, whose first screen (about
 * 640px once the browser's bars are up) cannot hold a stage, and where a
 * sideways swipe is the gesture a row of panels asks for.
 *
 * The "Work index" block in src/index.css sizes the hold with the same query
 * (plus html.motion-ok), so keep the two identical; workTravel.test.ts fails
 * when they differ.
 */
export const WORK_TRAVEL_QUERY =
  '(prefers-reduced-motion: no-preference) and (((width >= 64rem) and (height >= 40rem)) or ((width >= 48rem) and (height >= 48rem)))';

/** A panel's place in the track, in px from the track's left edge. */
interface Span {
  left: number;
  width: number;
}

/**
 * How far the track must have travelled (px, 0 to `travel`: the page's scroll
 * through the hold, or the native scroller's scrollLeft) for a panel to be
 * wholly on screen, or null when it already is at `current`. A panel that is
 * cut off, or off screen, is brought to the track's gutter, the place panel 01
 * rests at, so the panels after it show too; the last panels stop at the end
 * of the travel, where they are whole.
 */
export function travelToReveal(
  panel: Span,
  current: number,
  view: number,
  travel: number,
  gutter: number,
): number | null {
  // Half a pixel of slack: offsets are whole numbers, the travel is not.
  const whole = panel.left - current >= -0.5 && panel.left + panel.width - current <= view + 0.5;
  if (whole) return null;
  return Math.min(Math.max(panel.left - gutter, 0), Math.max(travel, 0));
}

/** Which panel (0-based) the cue names at `progress` (0 to 1) through `count` panels. */
export const panelAt = (progress: number, count: number) =>
  Math.min(count - 1, Math.max(0, Math.round(progress * (count - 1))));

/** The rail's fill (0 to 1): one panel's share at rest, full at the end. */
export const railFill = (progress: number, count: number) =>
  (1 + Math.min(1, Math.max(0, progress)) * (count - 1)) / count;
