import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import ResponsiveImage from '../components/ResponsiveImage';
import btaLogo from '../assets/bta.png?responsive';
import readingImage from '../assets/reading.jpeg?responsive';
import { typography } from '../utils/typography';
import { bookFAQs, buildBookSchema } from '../utils/schemas';
import { trackEvent } from '../utils/analytics';
import Testimonials from '../components/Testimonials';
import DirectAnswerSummary from '../components/aeo/DirectAnswerSummary';
import FAQSection from '../components/aeo/FAQSection';
import QuestionHeading from '../components/aeo/QuestionHeading';
import { AEO_SUMMARIES } from '../data/aeoSummaries';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Beyond the Assessment', url: 'https://thechrisgrey.com/beyond-the-assessment' },
];

const BeyondTheAssessment = () => {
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

      {/* Visible breadcrumb trail — mirrors the BreadcrumbList JSON-LD emitted
          by <SEO> above. Ancestors are SPA-transition links; the current page
          carries aria-current="page". */}
      <div className="pt-24 pb-3 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs items={breadcrumbs} />
      </div>

      {/* Hero Section - Standard Style */}
      <section className="relative min-h-[80vh] flex items-center justify-center overflow-hidden opacity-0 animate-fade-in">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 md:py-32">
          <div className="max-w-4xl mx-auto text-center">
            <div className="mb-6 sm:mb-8">
              <ResponsiveImage
                src={btaLogo}
                alt="Beyond the Assessment"
                sizes="(min-width: 768px) 768px, 100vw"
                className="w-full max-w-3xl mx-auto opacity-90 mono-on-light"
                priority
              />
              <h1 className="sr-only">Beyond the Assessment - A Book by Christian Perez</h1>
            </div>
            {/* Direct-answer summary — first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
            <DirectAnswerSummary text={AEO_SUMMARIES['/beyond-the-assessment']} className="max-w-2xl mx-auto mt-6" />
          </div>
        </div>
      </section>

      {/* Content Section */}
      <section className="pb-24 md:pb-32 lg:pb-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
            {/* Image Column */}
            <div className="relative opacity-0 animate-fade-in" style={{ animationDelay: '0.2s' }}>
              <div className="relative rounded-lg overflow-hidden shadow-2xl border border-muted/10 group">
                <div className="absolute inset-0 bg-raised/10 group-hover:bg-transparent transition-colors duration-500"></div>
                <ResponsiveImage
                  src={readingImage}
                  alt="Christian Perez reading Beyond the Assessment"
                  sizes="(min-width: 1024px) 512px, 100vw"
                  className="w-full h-auto object-cover transform scale-100 group-hover:scale-105 transition-transform duration-700 ease-out"
                />
              </div>
              {/* Decorative Quote Card */}
              <div className="hidden lg:block absolute -bottom-12 -right-12 max-w-xs bg-surface p-6 rounded-lg border border-accent/20 shadow-xl">
                <p className="text-accent italic text-sm leading-relaxed" style={typography.bodyText}>
                  “Control the controllable. Influence the variables.”
                </p>
                <p className="text-ink/60 text-xs mt-3 uppercase tracking-wider">— Christian Perez</p>
              </div>
            </div>

            {/* Text Column */}
            <div className="opacity-0 animate-fade-in" style={{ animationDelay: '0.4s' }}>
              <QuestionHeading as="h2" className="mb-6">
                What is Beyond the Assessment about?
              </QuestionHeading>

              <div className="space-y-6 text-ink/80" style={typography.subtitle}>
                <p>
                  “Men, congratulations on the success you have achieved here after a challenging 21 days. Own it. Enjoy
                  it. Celebrate it. You’ve earned that much.”
                </p>
                <p>
                  These words marked the end of Special Forces Assessment and Selection (SFAS)—a 21-day back-breaking,
                  knee-buckling job interview shrouded in secrecy. But the most important lesson wasn’t about the
                  physical feat; it was the warning that followed:
                </p>
                <p className="text-ink font-medium border-l-2 border-accent pl-4 italic">
                  “Do not make the catastrophic mistake of forgetting the following: you are always being assessed.”
                </p>
                <p>
                  <em>Beyond the Assessment</em> explores the intangible qualities that define true leadership and
                  resilience. It bridges the gap between tactical precision and human connection, challenging you to
                  prove—every day—that you have the character and capability to excel.
                </p>
              </div>

              <div className="mt-10 flex flex-col sm:flex-row gap-4">
                <a
                  href="https://a.co/d/iC9TEDW"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Get the book — order Beyond the Assessment on Amazon"
                  onClick={() => trackEvent('Book Amazon Click')}
                  className="inline-flex items-center justify-center px-8 py-4 bg-accent hover:bg-accent/90 text-canvas font-bold rounded-lg transition-all duration-300 transform hover:-translate-y-1 hover:shadow-lg hover:shadow-accent/20 active:scale-[0.98] touch-manipulation min-h-[48px] min-w-[200px]"
                >
                  <span>Get the book</span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className="h-5 w-5 ml-2"
                    viewBox="0 0 20 20"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10.293 3.293a1 1 0 011.414 0l6 6a1 1 0 010 1.414l-6 6a1 1 0 01-1.414-1.414L14.586 11H3a1 1 0 110-2h11.586l-4.293-4.293a1 1 0 010-1.414z"
                      clipRule="evenodd"
                    />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Reader proof (renders only once real testimonials exist) */}
      <Testimonials eyebrow="From readers" heading="What readers are saying" />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={bookFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={bookFAQs} />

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
