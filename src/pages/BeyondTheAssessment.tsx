import { useRef } from 'react';
import { SEO } from '../components/SEO';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import readingImage from '../assets/reading.jpeg?responsive';
import { typography } from '../utils/typography';
import { bookFAQs, buildBookSchema } from '../utils/schemas';
import { trackEvent } from '../utils/analytics';
import Testimonials from '../components/Testimonials';
import FAQSection from '../components/aeo/FAQSection';
import SplitReveal from '../components/SplitReveal';
import Icon from '../components/icons/Icon';
import { BUTTON_SOLID, PageHero, PhotoFrame } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { DisplayHeading, Eyebrow, STATEMENT } from '../components/page/EditorialBlocks';
import { HeroIntro, Parallax, Reveal } from '../components/page/ScrollMotion';
import { AEO_SUMMARIES } from '../data/aeoSummaries';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Beyond the Assessment', url: 'https://thechrisgrey.com/beyond-the-assessment' },
];

const WARNING = 'type-display text-[clamp(2.25rem,1rem+5.6vw,6.25rem)]';

const BeyondTheAssessment = () => {
  const warningRef = useRef<HTMLParagraphElement>(null);

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Beyond the Assessment"
        description="Beyond the Assessment: A book by Christian Perez exploring leadership, resilience, and the intangible qualities that define success in high-stakes environments."
        keywords="Beyond the Assessment, Christian Perez book, leadership book, special operations leadership, resilience, Green Beret author, military leadership"
        url="https://thechrisgrey.com/beyond-the-assessment"
        imageAlt="Beyond the Assessment — a book by Christian Perez on leadership and resilience"
        type="website"
        faq={bookFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[buildBookSchema()]}
      />

      {/* Hero: breadcrumb trail, the title as real text, and the direct-answer
          summary (first viewport, before the first H2: VAL-AEO-001, VAL-AEO-002). */}
      <HeroIntro>
        <PageHero
          breadcrumbs={breadcrumbs}
          eyebrow="A book by Christian Perez"
          title="Beyond the Assessment"
          titleSuffix="- A Book by Christian Perez"
          summary={AEO_SUMMARIES['/beyond-the-assessment']}
          media={
            <Parallax>
              <PhotoFrame
                src={readingImage}
                alt="Christian Perez reading Beyond the Assessment"
                sizes="(min-width: 768px) 520px, 100vw"
                className="aspect-[4/3] md:aspect-[4/5]"
                position="50% 22%"
                priority
              />
            </Parallax>
          }
        />
      </HeroIntro>

      {/* The book, in three bands under one heading: the congratulations, the
          warning that followed (the page's red moment), then what the book does with it. */}
      <section aria-labelledby="what-is-beyond-the-assessment-about">
        <div className="band-inverse py-16 md:py-28">
          <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-8 lg:grid-cols-12`}>
            <div className="lg:col-span-5">
              <Eyebrow className="mb-5">SFAS · Day 21</Eyebrow>
              <DisplayHeading size="lg">What is Beyond the Assessment about?</DisplayHeading>
            </div>
            <Reveal className="space-y-7 lg:col-span-7 lg:pt-10">
              <p data-reveal className={STATEMENT}>
                “Men, congratulations on the success you have achieved here after a challenging 21 days. Own it. Enjoy
                it. Celebrate it. You’ve earned that much.”
              </p>
              <p data-reveal className="max-w-[36em] text-muted" style={typography.readingText}>
                These words marked the end of Special Forces Assessment and Selection (SFAS)—a 21-day back-breaking,
                knee-buckling job interview shrouded in secrecy. But the most important lesson wasn’t about the physical
                feat; it was the warning that followed:
              </p>
            </Reveal>
          </div>
        </div>

        <div className="band-signal relative overflow-hidden py-16 md:py-28">
          <div className={PAGE_CONTAINER}>
            <p ref={warningRef} className={`${WARNING} max-w-[12em]`}>
              <SplitReveal
                as="span"
                className="text-ink"
                triggerRef={warningRef}
                triggerStart="top 85%"
                triggerEnd="top 45%"
              >
                “Do not make the catastrophic mistake of forgetting the following:
              </SplitReveal>{' '}
              <SplitReveal
                as="span"
                className="text-accent"
                triggerRef={warningRef}
                triggerStart="top 50%"
                triggerEnd="top 15%"
              >
                you are always being assessed.”
              </SplitReveal>
            </p>
          </div>
        </div>

        <div className="bg-canvas py-16 md:py-28">
          <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-14 lg:grid-cols-12 lg:items-end`}>
            <div className="lg:col-span-6">
              <p className="max-w-[36em] text-ink" style={typography.subtitle}>
                <em>Beyond the Assessment</em> explores the intangible qualities that define true leadership and
                resilience. It bridges the gap between tactical precision and human connection, challenging you to
                prove—every day—that you have the character and capability to excel.
              </p>
              <a
                href="https://a.co/d/iC9TEDW"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Get the book — order Beyond the Assessment on Amazon"
                onClick={() => trackEvent('Book Amazon Click')}
                className={`${BUTTON_SOLID} group mt-9 min-w-[16rem] justify-between`}
              >
                <span>Get the book</span>
                <Icon
                  name="arrow_forward"
                  className="text-lg transition-transform duration-300 group-hover:translate-x-1"
                />
              </a>
            </div>

            <figure className="border-t-2 border-accent pt-6 lg:col-span-5 lg:col-start-8">
              <blockquote>
                <p className="font-serif text-[clamp(2.25rem,1.4rem+3.4vw,4.5rem)] italic leading-[1.02] text-ink">
                  “Control the controllable. Influence the variables.”
                </p>
              </blockquote>
              <figcaption className="label-mono mt-5 text-muted">— Christian Perez</figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* Reader proof (renders only once real testimonials exist) */}
      <Testimonials eyebrow="From readers" heading="What readers are saying" />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={bookFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={bookFAQs} align="page" />

      <NewsletterCTA
        source="beyond-the-assessment"
        heading="Read more from Christian"
        blurb="New writing on leadership, service, and building in public. Get the next piece in your inbox."
      />

      <CrossLinkBand
        heading="Explore more"
        eyebrow="Keep exploring"
        links={[
          {
            to: '/about',
            label: 'About Christian',
            description: 'The Green Beret-to-founder journey that this book reflects on.',
          },
          {
            to: '/foundation',
            label: 'Altivum Foundation',
            description: 'The nonprofit extending this mission into veteran opportunity.',
          },
          {
            to: '/podcast',
            label: 'The Vector Podcast',
            description: 'Long-form conversations with leaders at the intersection of service, tech, and AI.',
          },
        ]}
      />
    </div>
  );
};

export default BeyondTheAssessment;
