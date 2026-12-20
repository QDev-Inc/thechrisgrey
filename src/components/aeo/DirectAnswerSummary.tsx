import { typography } from '../../utils/typography';

interface DirectAnswerSummaryProps {
  /**
   * The direct-answer summary text. Must answer the page's implicit question in
   * plain language, 40-80 words (VAL-AEO-001). Sourced from the per-page typed
   * AEO content module, not hardcoded in JSX, so it stays a single source of
   * truth the schema / prerender gate can also read.
   */
  text: string;
  /**
   * Element to render. Defaults to `<p>`; use `"div"` when the summary contains
   * block-level markup. The `data-aio-summary` selector is the contract the
   * prerender SEO gate and AI crawlers look for.
   */
  as?: 'p' | 'div';
  /** Extra className for the rendered element. */
  className?: string;
  /**
   * The opening clause of `text`, to set apart as the headline of the summary.
   * When given (and `text` starts with it), the element's own text is that
   * clause, styled only by `className`, and the rest of the sentence follows
   * in a nested span in the summary's usual lead-text voice. Still one element
   * holding the whole summary, so the AEO contract is unchanged.
   */
  lead?: string;
}

/**
 * Direct-answer summary — a concise 40-80 word plain-language answer to the
 * page's implicit question, placed in the first viewport and BEFORE the first
 * `<h2>` (VAL-AEO-001, VAL-AEO-002).
 *
 * The `data-aio-summary` attribute is the stable selector the build-time
 * prerender SEO gate and AI answer-engine extraction look for. The summary is
 * intentionally NOT inside an `<h2>`-headed section so it appears first in the
 * DOM source order, ahead of every question-based heading.
 */
const DirectAnswerSummary = ({ text, as: Tag = 'p', className = '', lead }: DirectAnswerSummaryProps) => {
  if (lead && text.startsWith(lead) && text.length > lead.length) {
    // The space stays in the outer text so the element's text content reads
    // as the original sentence; the gate reads it up to the span's closing tag.
    return (
      <Tag data-aio-summary className={className}>
        {`${lead} `}
        <span className="mt-5 block text-muted md:mt-6" style={typography.leadText}>
          {text.slice(lead.length).trimStart()}
        </span>
      </Tag>
    );
  }

  return (
    <Tag data-aio-summary className={`text-muted ${className}`} style={typography.leadText}>
      {text}
    </Tag>
  );
};

export default DirectAnswerSummary;
