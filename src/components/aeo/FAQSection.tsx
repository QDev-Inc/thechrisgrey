import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import Icon from '../icons/Icon';
import { PAGE_CONTAINER } from '../page/pageContainer';

// Questions sit in a compact row, so they use the small card title size with a
// tighter line height rather than the large one the open list used.
const FAQ_QUESTION_STYLE = {
  ...typography.cardTitleSmall,
  fontSize: 'clamp(1rem, 0.95rem + 0.25vw, 1.125rem)',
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
      className={`py-20 sm:py-24 border-t border-white/5 ${className}`}
      aria-labelledby="frequently-asked-questions"
      data-aio-faq
    >
      <div className={align === 'page' ? PAGE_CONTAINER : 'max-w-3xl mx-auto px-4 sm:px-6 lg:px-8'}>
        <div className={align === 'page' ? 'max-w-3xl' : undefined}>
          <h2 id="frequently-asked-questions" className="text-white mb-8" style={typography.sectionHeader}>
            {heading}
          </h2>
          {/* Each answer folds closed behind its question. A list of five to eight
            open answers ran 800-1,500px on a phone at the foot of every page.
            <details> keeps every answer in the DOM and the prerendered HTML, so
            the FAQPage JSON-LD still matches visible text (VAL-AEO-004), works
            without JavaScript, and is opened by find-in-page. */}
          <ul className="space-y-2.5 list-none">
            {faqs.map((faq) => {
              // Prefix with `faq-` so FAQ question IDs never collide with
              // page-level QuestionHeading IDs that use the same question text
              // (e.g. /aws has both a section "What is the AWS Community Builders
              // program?" and a FAQ question with the same text). The prefix is
              // slug-form so VAL-AEO-005's slug check still passes.
              const questionId = `faq-${slugify(faq.question)}`;
              return (
                <li key={questionId || faq.question} className="block">
                  <details className="group rounded-2xl border border-white/10 bg-altivum-navy/40 open:border-altivum-gold/30 transition-colors">
                    <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 px-5 py-3 touch-manipulation rounded-2xl focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-altivum-gold focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
                      <h3 id={questionId} className="text-white" style={FAQ_QUESTION_STYLE}>
                        {faq.question}
                      </h3>
                      <Icon
                        name="expand_more"
                        className="shrink-0 text-xl text-altivum-gold transition-transform duration-200 group-open:rotate-180"
                      />
                    </summary>
                    <p className="px-5 pb-5 text-altivum-silver" style={typography.bodyText} data-aio-answer>
                      {faq.answer}
                    </p>
                  </details>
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
