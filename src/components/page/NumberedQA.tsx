import type { ReactNode } from 'react';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { PosterKeyword } from './PosterKeyword';
import { KEYWORD_TARGET, keywordScope } from './keywordScope';
import { RuleDraw } from './ScrollMotion';

interface NumberedQAProps {
  /** Zero-based position in the list; rendered as `01`, `02`, ... */
  index: number;
  /** The question, used for the heading text and its slug id (VAL-AEO-003, VAL-AEO-005). */
  question: string;
  /**
   * A short poster word set large above the question, which then drops to a
   * smaller display size, so a run of numbered questions reads as a poster
   * rather than an FAQ. Decoration only: aria-hidden, and the heading's text,
   * level and id are unchanged (see PosterKeyword).
   */
  keyword?: string;
  /** The answer paragraph's content. */
  children: ReactNode;
}

const QUESTION_CLASS = 'type-display text-balance text-ink';

/**
 * One question and its answer as a full-width numbered row: mono counter,
 * display-type question on the left, the answer in reading text on the right,
 * a hairline above. The heading keeps the slug id `QuestionHeading` would give
 * it, so fragment links to a question still resolve.
 */
const NumberedQA = ({ index, question, keyword, children }: NumberedQAProps) => (
  <div>
    <RuleDraw />
    <div className="grid gap-x-8 gap-y-5 py-10 md:py-14 lg:grid-cols-12">
      <span aria-hidden="true" className="label-mono text-accent lg:col-span-1 lg:pt-2">
        {String(index + 1).padStart(2, '0')}
      </span>
      {keyword ? (
        <div {...keywordScope(keyword, 'row')} className="lg:col-span-5">
          <PosterKeyword>{keyword}</PosterKeyword>
          <h2
            {...KEYWORD_TARGET}
            id={slugify(question)}
            className={`${QUESTION_CLASS} text-[clamp(1.5rem,1.1rem+1.5vw,2.5rem)]`}
            style={{ lineHeight: 0.95 }}
          >
            {question}
          </h2>
        </div>
      ) : (
        <h2
          id={slugify(question)}
          className={`${QUESTION_CLASS} text-[clamp(2rem,1.2rem+2.9vw,3.75rem)] lg:col-span-5`}
          style={{ lineHeight: 0.92 }}
        >
          {question}
        </h2>
      )}
      <p className="max-w-[36em] text-ink/80 lg:col-span-5 lg:col-start-8" style={typography.readingText}>
        {children}
      </p>
    </div>
  </div>
);

export default NumberedQA;
