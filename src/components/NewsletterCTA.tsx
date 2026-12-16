import NewsletterForm from './NewsletterForm';
import { typography } from '../utils/typography';
import { slugify } from '../utils/slugify';

interface NewsletterCTAProps {
  /** Surface name passed through to the Plausible "Newsletter Subscribe" goal. */
  source: string;
  eyebrow?: string;
  heading?: string;
  blurb?: string;
}

/**
 * Drop-in newsletter capture band on the red field: caption, display heading,
 * benefit blurb and the compact NewsletterForm. Used to surface owned-audience capture on top-of-funnel
 * pages (About, Podcast, Links) that previously dead-ended. The copy is
 * overridable per surface; `source` attributes signups to the page in analytics.
 */
const NewsletterCTA = ({
  source,
  eyebrow = 'Newsletter',
  heading = 'Stay in the loop',
  blurb = 'Field notes on AI, cloud, and leadership — straight to your inbox. No spam; unsubscribe anytime.',
}: NewsletterCTAProps) => (
  <section className="band-signal">
    <div className="grid gap-8 px-5 py-14 sm:px-8 md:py-20 lg:grid-cols-12 lg:items-end lg:gap-10 lg:px-12">
      <div className="lg:col-span-7">
        <p className="label-mono mb-5 flex items-center gap-3 text-ink">
          <span aria-hidden="true" className="h-px w-8 bg-ink" />
          {eyebrow}
        </p>
        <h2
          id={slugify(heading)}
          className="type-display text-balance text-[clamp(2.5rem,1rem+5.5vw,6rem)] text-ink"
          style={{ lineHeight: 0.88 }}
        >
          {heading}
        </h2>
      </div>
      <div className="lg:col-span-5 [&_form]:mx-0 [&_form]:max-w-none [&_[role=alert]]:mx-0 [&_[role=alert]]:max-w-none">
        <p className="mb-6 max-w-xl text-ink" style={typography.bodyText}>
          {blurb}
        </p>
        <NewsletterForm variant="compact" source={source} />
      </div>
    </div>
  </section>
);

export default NewsletterCTA;
