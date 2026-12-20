/**
 * Sizing for the guest portraits on /podcast (GuestCard): pure, so it can be
 * tested without the Sanity client.
 */

/** The portrait's shape: width over height. */
export const PORTRAIT_ASPECT = 3 / 4;
/** Widths the CDN is asked for: a phone's column at 1x up to the widest column (427px) at about 2x. */
const PORTRAIT_WIDTHS: readonly number[] = [320, 480, 640, 800];
export const PORTRAIT_QUALITY = 80;

/**
 * The portrait's drawn width in the guests grid on /podcast: one column in
 * PAGE_CONTAINER (px-5 / sm:px-8 / lg:px-12, at most 90rem), two from sm with
 * a 1.5rem gap (2rem from md), three from lg.
 */
export const GUEST_PORTRAIT_SIZES =
  '(min-width: 90rem) 427px, (min-width: 64rem) calc(33.33vw - 54px), (min-width: 48rem) calc(50vw - 48px), (min-width: 40rem) calc(50vw - 44px), calc(100vw - 40px)';

/**
 * The widths to offer for a portrait cut from a picture of the given size: the
 * standard ones the 3:4 cut of the original can fill, plus the cut's own width
 * when it falls short of the largest, so a small upload is never stretched or
 * asked for twice at the same size. Without known dimensions, the standard ones.
 */
export function portraitWidths(dimensions?: { width?: number; height?: number }): readonly number[] {
  const { width, height } = dimensions ?? {};
  if (!width || !height || width <= 0 || height <= 0) return PORTRAIT_WIDTHS;
  const cut = Math.floor(Math.min(width, height * PORTRAIT_ASPECT));
  const fitting = PORTRAIT_WIDTHS.filter((w) => w <= cut);
  return cut < PORTRAIT_WIDTHS[PORTRAIT_WIDTHS.length - 1] && !fitting.includes(cut) ? [...fitting, cut] : fitting;
}
