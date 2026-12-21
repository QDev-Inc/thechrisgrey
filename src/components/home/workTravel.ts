/**
 * Screens where the home work index travels sideways as the page scrolls:
 * motion allowed and a viewport tall enough for what holds under the fixed
 * nav. From a tablet's width that is the heading, a row of panels and the
 * progress cue (40rem beside the heading's two-column desktop layout, 48rem
 * below it). Below it, on a phone held upright, the heading scrolls away and
 * only the row and its cue hold, which 32rem is enough for: the shortest
 * (512px, consent strip up) still gives a panel about 250px.
 * Everything else gets the swipeable track: reduced motion, the prerender
 * crawl, a page without JavaScript, and a phone on its side or any other
 * screen too short for a legible row.
 *
 * The "Work index" block in src/index.css sizes the hold with the same query
 * (plus html.motion-ok), so keep the two identical; workTravel.test.ts fails
 * when they differ.
 */
export const WORK_TRAVEL_QUERY =
  '(prefers-reduced-motion: no-preference) and (((width >= 64rem) and (height >= 40rem)) or ((width >= 48rem) and (height >= 48rem)) or ((width < 48rem) and (height >= 32rem)))';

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

/** A stretch of the page's scroll, in px. */
interface Stretch {
  start: number;
  end: number;
}

/**
 * The share of the band's rest (the scroll it holds for beyond the travel:
 * --work-rest in the "Work index" CSS) that comes before the track moves. The
 * remainder follows the travel, with the last panel whole.
 */
const REST_BEFORE = 1 / 3;

/**
 * The band's hold: the page's scroll position (px) at which its sticky part
 * comes to rest, and how much scroll it stays there for.
 */
export interface Hold {
  top: number;
  length: number;
}

/**
 * Where on the page the track travels: it starts `REST_BEFORE` of the rest
 * after the hold begins and runs for exactly `travel` px, so the track moves
 * one pixel per pixel scrolled whatever the band's height says.
 */
export function travelStretch(hold: Hold, travel: number): Stretch {
  const run = Math.max(1, travel);
  const start = hold.top + Math.max(0, hold.length - run) * REST_BEFORE;
  return { start, end: start + run };
}

/** Whether a trigger measured earlier no longer covers the stretch the layout now gives. */
export const outOfStep = (measured: Stretch, now: Stretch) =>
  Math.abs(measured.start - now.start) > 1 || Math.abs(measured.end - now.end) > 1;

/**
 * How long a title's widest word is, in em of its display type: the measure
 * its panel's text column is divided by (--work-measure). Condensed Archivo
 * 800 in capitals averages `EM_PER_LETTER` a letter across the words used
 * ("thechrisgrey", the widest, is 6.38em); no title sets larger than a column
 * of `BASE_MEASURE` em allows, so all but the longest word share one size.
 */
const EM_PER_LETTER = 0.542;
const BASE_MEASURE = 5.7;
export const titleMeasure = (title: string) =>
  Math.max(BASE_MEASURE, ...title.split(/\s+/).map((word) => Number((word.length * EM_PER_LETTER).toFixed(2))));
