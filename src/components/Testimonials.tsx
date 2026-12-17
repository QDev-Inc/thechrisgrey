import { PAGE_CONTAINER } from './page/pageContainer';
import { slugify } from '../utils/slugify';
import { TESTIMONIALS, type Testimonial } from '../data/testimonials';

interface TestimonialsProps {
  /** Override the global list (e.g. page-specific quotes). Defaults to TESTIMONIALS. */
  items?: Testimonial[];
  eyebrow?: string;
  heading?: string;
}

/**
 * Social-proof band: attributed testimonials in the brand's pull-quote style.
 * Renders NOTHING when there are no testimonials, so it's safe to mount on pages
 * now and it simply appears once real quotes are added to src/data/testimonials.ts.
 */
const Testimonials = ({
  items = TESTIMONIALS,
  eyebrow = 'What people say',
  heading = 'In their words',
}: TestimonialsProps) => {
  if (!items || items.length === 0) return null;

  return (
    <section className="band-paper cv-below-fold py-20 sm:py-28">
      <div className={`${PAGE_CONTAINER} grid gap-10 lg:grid-cols-12 lg:gap-12`}>
        <div className="lg:col-span-4">
          <p className="label-mono mb-5 text-accent">{eyebrow}</p>
          <h2 id={slugify(heading)} className="type-display text-[clamp(2.5rem,5.5vw,5rem)] leading-[0.88] text-ink">
            {heading}
          </h2>
        </div>
        <div className="border-t border-ink/20 lg:col-span-8">
          {items.map((t, i) => (
            <figure key={`${t.author}-${i}`} className="grid gap-4 border-b border-ink/20 py-8 sm:grid-cols-[3rem_1fr]">
              <span aria-hidden="true" className="label-mono pt-2 text-accent">
                {String(i + 1).padStart(2, '0')}
              </span>
              <div>
                <blockquote className="mb-5 font-serif text-[clamp(1.5rem,2.6vw,2.25rem)] italic leading-[1.2] text-ink">
                  &ldquo;{t.quote}&rdquo;
                </blockquote>
                <figcaption className="label-mono">
                  <span className="text-ink">{t.author}</span>
                  {t.role ? <span className="text-muted"> · {t.role}</span> : null}
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Testimonials;
