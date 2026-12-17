import type { ReactNode } from 'react';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { RuleDraw } from './ScrollMotion';

interface NumberedQAProps {
  /** Zero-based position in the list; rendered as `01`, `02`, ... */
  index: number;
  /** The question, used for the heading text and its slug id (VAL-AEO-003, VAL-AEO-005). */
  question: string;
  /** The answer paragraph's content. */
  children: ReactNode;
}

/**
 * One question and its answer as a full-width numbered row: mono counter,
 * display-type question on the left, the answer in reading text on the right,
 * a hairline above. The heading keeps the slug id `QuestionHeading` would give
 * it, so fragment links to a question still resolve.
 */
const NumberedQA = ({ index, question, children }: NumberedQAProps) => (
  <div>
    <RuleDraw />
    <div className="grid gap-x-8 gap-y-5 py-10 md:py-14 lg:grid-cols-12">
      <span aria-hidden="true" className="label-mono text-accent lg:col-span-1 lg:pt-2">
        {String(index + 1).padStart(2, '0')}
      </span>
      <h2
        id={slugify(question)}
        className="type-display text-balance text-[clamp(2rem,1.2rem+2.9vw,3.75rem)] text-ink lg:col-span-5"
        style={{ lineHeight: 0.92 }}
      >
        {question}
      </h2>
      <p className="max-w-[36em] text-ink/80 lg:col-span-5 lg:col-start-8" style={typography.readingText}>
        {children}
      </p>
    </div>
  </div>
);

export default NumberedQA;
