import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { PAGE_CONTAINER } from '../page/pageContainer';

// Questions sit in a compact row, so they use the small card title size with a
// tighter line height rather than the large one.
const FAQ_QUESTION_STYLE = {
  ...typography.cardTitleSmall,
  fontSize: 'clamp(1.0625rem, 0.95rem + 0.5vw, 1.375rem)',
  lineHeight: 1.35,
};

interface FAQItem {
  question: string;
  answer: string;
}

interface FAQSectionProps {
  /**
   * The SAME FAQ array passed to `<SEO faq={...}>` so the visible Q&A text and
   * the `FAQPage` JSON-LD `mainEntity` text agree byte-for-byte (VAL-AEO-004).
   * Do not paraphrase — pass the exact source array.
   */
  faqs: FAQItem[];
  /** Optional section heading override. Defaults to "Frequently Asked Questions". */
  heading?: string;
  /** Extra className for the outer `<section>`. */
  className?: string;
  /**
   * `column` (default) centers a narrow column. `page` aligns the section to the
   * shared page container's left edge, for pages built from PagePrimitives.
   */
  align?: 'column' | 'page';
}

/**
 * Visible FAQ section — renders the same Q/A pairs that `<SEO faq={...}>`
 * emits as a `FAQPage` JSON-LD node, so AI crawlers and readers see the same
 * text in the DOM and the structured data (VAL-AEO-004).
 *
 * Every answer is always shown, never behind a disclosure, so no reader or
 * agent has to click to get it.
 *
 * Each question is an `<h3>` with a stable slug-form `id` derived from the
 * question text, so a fragment like `/about#what-is-christian-perezs-military-background`
 * links directly to the question (VAL-AEO-005). The section heading is an `<h2>`
 * with the id `frequently-asked-questions`.
 *
 * Render this AFTER the page's main content but before the closing CTAs, on
 * every route that passes a `faq` array to `<SEO>`.
 */
const FAQSection = ({
  faqs,
  heading = 'Frequently Asked Questions',
  className = '',
  align = 'column',
}: FAQSectionProps) => {
  if (!faqs || faqs.length === 0) return null;

  return (
    <section
      className={`border-t border-ink/15 py-16 md:py-24 ${className}`}
      aria-labelledby="frequently-asked-questions"
      data-aio-faq
    >
      <div className={align === 'page' ? PAGE_CONTAINER : 'px-5 sm:px-8 lg:px-12'}>
        <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
          <h2
            id="frequently-asked-questions"
            className="text-ink lg:col-span-5"
            style={{ ...typography.sectionHeader, fontSize: 'clamp(2.25rem, 1.4rem + 3vw, 4rem)' }}
          >
            {heading}
          </h2>
          {/* Every answer is always open: a reader, a crawler, a fetch-based
            agent, an accessibility-tree agent and a screenshot all get it with
            no interaction, and the visible text matches the FAQPage JSON-LD
            (VAL-AEO-004). Each page has a handful of short answers. */}
          <ul className="list-none border-t border-ink/20 lg:col-span-7">
            {faqs.map((faq, index) => {
              // Prefix with `faq-` so FAQ question IDs never collide with
              // page-level question heading IDs that use the same question text
              // (e.g. /aws has both a section "What is the AWS Community Builders
              // program?" and a FAQ question with the same text). The prefix is
              // slug-form so VAL-AEO-005's slug check still passes.
              const questionId = `faq-${slugify(faq.question)}`;
              return (
                <li
                  key={questionId || faq.question}
                  className="flex items-baseline gap-4 border-b border-ink/20 py-5 md:py-6"
                >
                  <span aria-hidden="true" className="label-mono w-7 shrink-0 text-accent">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 id={questionId} className="text-ink" style={FAQ_QUESTION_STYLE}>
                      {faq.question}
                    </h3>
                    <p className="mt-3 max-w-2xl text-muted" style={typography.bodyText} data-aio-answer>
                      {faq.answer}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </section>
  );
};

export default FAQSection;
