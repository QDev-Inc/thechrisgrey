import type { SiteImage } from '../../data/imagery';

/**
 * Layout data for PageHero's `poster` variant (PosterHero.tsx), kept apart
 * from the component so it can be shared with tests without breaking fast
 * refresh.
 */

/**
 * The picture's frame, by how large its master is. The frame's width is CSS
 * (--poster-width in the "Poster hero" block of src/index.css) and `sizes`
 * states the same widths, so the browser picks the file the frame draws
 * (square masters in a square window: `object-cover` draws them at exactly
 * that width). Where the first screen is short the CSS draws the picture
 * narrower than its frame (--poster-picture: the room the first screen has
 * left, never under 40svh nor the floor that keeps the title lines apart),
 * never wider, so the browser may load a larger file than it needs there,
 * never a smaller one. src/data/imagery.test.ts checks every master is at
 * least twice its widest draw.
 *
 * - `photo`: 64vw on phones up to 34rem (544px) on wide screens, for masters at
 *   least 1088px wide. It stands right of centre on phones, left of centre
 *   beside the black column from lg.
 * - `artwork`: 64vw up to 15.5rem (248px), for a small master (the podcast's
 *   500px cover art), so it is never drawn larger than half its pixels.
 */
export const POSTER_FRAMES = {
  photo: {
    sizes: '(min-width: 100rem) 544px, (min-width: 64rem) 34vw, (min-width: 40rem) 52vw, 64vw',
  },
  artwork: {
    sizes: '(min-width: 24.25rem) 248px, 64vw',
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
 *
 * Where the summary starts does not depend on its length: below lg the
 * picture is given only the room the first screen has left after the nav, the
 * title lines and the start of the black block (its eyebrow and the summary's
 * first two lines; --poster-room in src/index.css), so the summary starts on
 * the first screen of any portrait phone (360x640, 390x664, 393x659).
 *
 * Whether the whole summary is on the first screen does: on a 390x844 phone,
 * under the full-size picture, and in the black column from lg (1024x600,
 * 1280x600, 1366x657, 1440x900). This bound keeps it there. Today's longest
 * is the /altivum summary (419 characters), which leaves about one line spare
 * in the column of a 1024x600 or 1280x600 window and two at 390x844; a longer
 * summary needs those screens measured again.
 */
export const POSTER_SUMMARY_MAX_CHARS = 420;

/** The title as the two display lines, split after `breakAfter` words. */
export function posterLines(title: string, breakAfter = 1): [back: string, front: string] {
  const words = title.trim().split(/\s+/);
  const at = Math.min(Math.max(1, breakAfter), Math.max(1, words.length - 1));
  return [words.slice(0, at).join(' '), words.slice(at).join(' ')];
}
