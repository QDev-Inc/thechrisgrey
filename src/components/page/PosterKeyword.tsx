/**
 * A question heading under a poster keyword: one short word set at display
 * scale above the question, so a band of questions reads as design rather
 * than as an FAQ. SectionHeading (`scale: 'band'`) and NumberedQA
 * (`scale: 'row'`) take it as their `keyword`.
 *
 * The word is decoration: it is aria-hidden, and the heading under it keeps
 * the whole question as its text, its level and its slug id, so screen
 * readers, crawlers, the AEO checks and anchors such as /aws#what-is-... read
 * exactly what they did before. Sizing and the heading's scroll margin are the
 * "Poster keywords" rules in src/index.css: the word is capped to fit its
 * column, and an anchor lands with the word on the anchor line.
 */

interface PosterKeywordProps {
  /** One short word (two at most). It never wraps; a long one is set smaller to fit its column. */
  children: string;
}

export const PosterKeyword = ({ children }: PosterKeywordProps) => (
  <p aria-hidden="true" data-poster-keyword className="type-display text-accent">
    {children}
  </p>
);
