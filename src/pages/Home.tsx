import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import HomeHero, { QdevBand } from '../components/home/HomeHero';
import { typography } from '../utils/typography';
import { homeFAQs, buildWebPageSchema } from '../utils/schemas';
import { SOCIAL_LINKS } from '../constants/links';
import SocialIcon from '../components/SocialIcon';
import NewsletterForm from '../components/NewsletterForm';
import Testimonials from '../components/Testimonials';
import DirectAnswerSummary from '../components/aeo/DirectAnswerSummary';
import FAQSection from '../components/aeo/FAQSection';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { slugify } from '../utils/slugify';
import Icon from '../components/icons/Icon';

/**
 * The index under the hero. QDEV INC has its own band in HomeHero, directly
 * above this list, so it is not repeated here. Altivum stays listed, after the
 * personal and media work.
 */
const keyPoints = [
  { title: 'Personal Biography', subtitle: 'Christian Perez', link: '/about' },
  { title: 'The Vector Podcast', subtitle: 'Host', link: '/podcast' },
  { title: 'Beyond the Assessment', subtitle: 'Author', link: '/beyond-the-assessment' },
  { title: 'Claude', subtitle: 'Applied AI Engineer', link: '/claude' },
  { title: 'Amazon Web Services', subtitle: 'AWS Community Builder (AI Engineering)', link: '/aws' },
  { title: 'Altivum Inc', subtitle: 'Founder & CEO', link: '/altivum' },
  { title: 'The Altivum Foundation', subtitle: 'Founder & President', link: '/foundation' },
  { title: 'thechrisgrey Blueprint', subtitle: 'Architect', link: '/blueprint' },
] as const;

const Home = () => {
  return (
    <div className="min-h-screen">
      <SEO
        title="Christian Perez"
        description="Personal website of Christian Perez, Founder & CEO of QDEV INC and Altivum Inc., Former Green Beret, Bronze Star Recipient, and Host of The Vector Podcast."
        keywords="Christian Perez, thechrisgrey, Altivum Inc, Green Beret, The Vector Podcast, veteran entrepreneur, AI technology, cloud architecture"
        url="https://thechrisgrey.com"
        imageAlt="Christian Perez — Founder & CEO of QDEV INC and Altivum Inc., former Green Beret, host of The Vector Podcast"
        faq={homeFAQs}
        structuredData={[
          buildWebPageSchema({
            name: 'Christian Perez - thechrisgrey',
            description:
              'Personal website of Christian Perez, Founder & CEO of QDEV INC and Altivum Inc., Former Green Beret, and Host of The Vector Podcast.',
            url: 'https://thechrisgrey.com',
          }),
        ]}
      />
      <HomeHero />
      <div className="sr-only">
        {/* Direct-answer summary — first in DOM order, before the first H2
            (VAL-AEO-001, VAL-AEO-002), which is what the build-time [seo-gate]
            and AI answer engines read.
            Deliberately sr-only: the hero already gives sighted visitors
            the concise introduction, while this fuller summary remains in the
            accessible DOM and is visible again in the scroll section below. */}
        <DirectAnswerSummary text={AEO_SUMMARIES['/']} className="sr-only" />
      </div>
      <QdevBand />

      <section id="work" className="bg-canvas py-16 md:py-24 scroll-mt-24">
        <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-12">
          <div className="mb-8 md:mb-12 lg:flex lg:items-end lg:justify-between lg:gap-12">
            <h2 id="work-service-ideas" className="text-ink" style={typography.sectionHeader}>
              Work, service <em className="italic text-accent">&amp;</em> ideas
            </h2>
            <p className="mt-4 max-w-md text-muted lg:mt-0" style={typography.bodyText}>
              The companies, community work, and conversations that connect my experience in service with the systems I
              build today.
            </p>
          </div>
          <ol className="grid border-t border-ink/15 md:grid-cols-2 md:gap-x-12">
            {keyPoints.map((point, index) => (
              <li key={point.link} className="border-b border-ink/15">
                <ViewTransitionLink
                  to={point.link}
                  className="group flex min-h-24 items-center gap-5 py-5 transition-colors duration-300 touch-manipulation"
                >
                  <span aria-hidden="true" className="w-7 shrink-0 text-xs font-medium tabular-nums text-accent">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="min-w-0 flex-1">
                    <h3
                      id={slugify(point.title)}
                      className="text-ink transition-colors duration-300 group-hover:text-accent"
                      style={typography.cardTitleLarge}
                    >
                      {point.title}
                    </h3>
                    <p className="mt-1 text-sm text-muted">{point.subtitle}</p>
                  </span>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-ink/15 text-ink transition duration-300 group-hover:border-accent group-hover:bg-accent group-hover:text-canvas">
                    <Icon name="north_east" className="text-base" />
                  </span>
                </ViewTransitionLink>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Social proof (renders only once real testimonials exist) */}
      <Testimonials />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={homeFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). Below-fold:
          content-visibility: auto skips render until scrolled near
          (VAL-PERF-010). */}
      <FAQSection faqs={homeFAQs} className="cv-below-fold" />

      {/* CTA Section. Below-fold: content-visibility: auto skips render until
          scrolled near (VAL-PERF-010). */}
      <section className="cv-below-fold bg-linear-to-br from-surface to-raised py-16 md:py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 id={slugify("Let's Connect")} className="text-ink mb-4 sm:mb-6" style={typography.sectionHeader}>
            Let's Connect
          </h2>
          <p className="text-muted mb-8 sm:mb-10 max-w-2xl mx-auto" style={typography.subtitle}>
            Field notes on AI, cloud, and leadership — plus the occasional dispatch on what I'm building. Straight to
            your inbox, no noise.
          </p>

          {/* Primary: owned-audience capture */}
          <div className="mb-10 sm:mb-12">
            <NewsletterForm variant="compact" source="home" />
          </div>

          {/* Secondary: explore the work */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4 mb-10">
            <ViewTransitionLink
              to="/podcast"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:py-3 bg-accent text-canvas font-semibold rounded-md hover:shadow-[0_0_20px_color-mix(in_oklab,var(--color-accent)_30%,transparent)] active:scale-[0.98] transition-all duration-300 touch-manipulation min-h-[48px]"
            >
              <Icon name="podcasts" className="text-xl" aria-hidden="true" />
              Listen to the Podcast
            </ViewTransitionLink>
            <ViewTransitionLink
              to="/beyond-the-assessment"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 sm:py-3 bg-transparent border-2 border-accent text-accent font-semibold rounded-md hover:bg-accent/10 active:scale-[0.98] transition-all duration-300 touch-manipulation min-h-[48px]"
            >
              <Icon name="menu_book" className="text-xl" aria-hidden="true" />
              Get the Book
            </ViewTransitionLink>
          </div>

          {/* Tertiary: socials, demoted */}
          <div className="flex items-center justify-center gap-6">
            <a
              href={SOCIAL_LINKS.linkedin}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="LinkedIn"
              className="text-muted hover:text-accent transition-colors touch-manipulation"
            >
              <SocialIcon platform="linkedin" className="w-6 h-6" />
            </a>
            <a
              href={SOCIAL_LINKS.instagram}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Instagram"
              className="text-muted hover:text-accent transition-colors touch-manipulation"
            >
              <SocialIcon platform="instagram" className="w-6 h-6" />
            </a>
            <ViewTransitionLink
              to="/links"
              className="text-muted hover:text-ink underline transition-colors touch-manipulation"
              style={typography.smallText}
            >
              All links
            </ViewTransitionLink>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
