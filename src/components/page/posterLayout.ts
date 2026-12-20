import type { SiteImage } from '../../data/imagery';

/**
 * Layout data for PageHero's `poster` variant (PosterHero.tsx), kept apart
 * from the component so it can be shared with tests without breaking fast
 * refresh.
 */

/**
 * The picture's window, by how large its master is. The window's width is CSS
 * (--poster-picture in the "Poster hero" block of src/index.css) and `sizes`
 * states the same widths, so the browser picks the file the window draws
 * (square masters in a square window: `object-cover` draws them at exactly
 * that width). On a short screen the CSS caps the window by the height left
 * for it (--poster-room), so it is only ever narrower than `sizes` says: the
 * browser may load a larger file than it needs there, never a smaller one.
 * src/data/imagery.test.ts checks every master is at least twice its widest
 * draw.
 *
 * - `photo`: 64vw on phones up to 34rem (544px) on wide screens, for masters at
 *   least 1088px wide. It stands right of centre on phones, left of centre
 *   beside the black column from lg.
 * - `artwork`: a 144-240px square, for a small master (the podcast's 500px
 *   cover art), so it is never drawn larger than it can hold.
 */
export const POSTER_FRAMES = {
  photo: {
    sizes: '(min-width: 100rem) 544px, (min-width: 64rem) 34vw, (min-width: 48rem) 40vw, (min-width: 40rem) 52vw, 64vw',
    place: 'right-[6vw] lg:right-auto lg:left-[24%]',
  },
  artwork: {
    sizes: '(min-width: 64rem) 240px, (min-width: 48rem) 192px, 144px',
    place: 'right-[8vw] lg:right-auto lg:left-[44%]',
  },
} as const;

export interface PosterArt {
  /** The page's primary picture from src/data/imagery.ts, in black and white unless it is `color`. */
  image: SiteImage;
  /** Which window it is drawn in (POSTER_FRAMES). Defaults to `photo`. */
  frame?: keyof typeof POSTER_FRAMES;
  /**
   * How many words of the title make the first line, which runs behind the
   * picture; the rest cross in front of it. Defaults to 1.
   */
  breakAfter?: number;
}

/**
 * The longest direct-answer summary a poster page may carry, in characters.
 * Below lg the poster's picture is given the height the first screen has left
 * after the nav, the lines, the eyebrow and a summary this long (--poster-room
 * in src/index.css), so that the summary is on the first screen of a 360x640
 * phone. A longer summary needs that budget raised. Today's longest is the
 * /altivum summary (419 characters, eleven lines at 360px wide).
 */
export const POSTER_SUMMARY_MAX_CHARS = 420;

/** The title as the two display lines, split after `breakAfter` words. */
export function posterLines(title: string, breakAfter = 1): [back: string, front: string] {
  const words = title.trim().split(/\s+/);
  const at = Math.min(Math.max(1, breakAfter), Math.max(1, words.length - 1));
  return [words.slice(0, at).join(' '), words.slice(at).join(' ')];
}
