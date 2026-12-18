import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO, SITE_TITLE } from '../components/SEO';
import HomeHero from '../components/home/HomeHero';
import QdevBand from '../components/home/QdevBand';
import CredentialMarquee from '../components/home/CredentialMarquee';
import WorkIndex from '../components/home/WorkIndex';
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
import casualSmall from '../assets/portrait-casual-480.jpg';
import casualLarge from '../assets/portrait-casual-900.jpg';

const Home = () => {
  return (
    <div className="min-h-screen">
      <SEO
        title={SITE_TITLE}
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
      <CredentialMarquee />

      {/* Profile, on paper. The paragraph is the page's direct-answer summary:
          first in DOM order ahead of the first H2 (VAL-AEO-001, VAL-AEO-002),
          which is what the build-time [seo-gate] and AI answer engines read. */}
      <section className="band-paper relative overflow-hidden">
        <div className="mx-auto grid max-w-[100rem] gap-x-10 gap-y-12 px-5 py-16 sm:px-8 md:py-24 lg:grid-cols-12 lg:px-12 lg:py-32">
          <div aria-hidden="true" className="hidden lg:col-span-1 lg:flex lg:flex-col lg:items-center lg:gap-5">
            <span className="h-14 w-px bg-accent" />
            <span className="vertical-label label-mono text-ink">thechrisgrey</span>
          </div>

          <div className="lg:col-span-6 lg:pt-4">
            <p className="label-mono mb-6 flex items-center gap-3 text-accent md:mb-8">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Profile
            </p>
            <div
              className="[&_[data-aio-summary]]:text-ink"
              style={{ ['--summary-size' as string]: 'clamp(1.5rem, 1rem + 2vw, 2.625rem)' }}
            >
              <DirectAnswerSummary
                text={AEO_SUMMARIES['/']}
                className="!text-[length:var(--summary-size)] !font-medium !leading-[1.12] !tracking-[-0.03em] text-balance"
              />
            </div>
            <ViewTransitionLink
              to="/about"
              className="group label-mono mt-8 inline-flex min-h-12 items-center gap-4 border-b border-ink pb-1 text-ink transition-colors hover:border-accent hover:text-accent md:mt-10 touch-manipulation"
            >
              Read the biography
              <Icon
                name="arrow_forward"
                className="text-base transition-transform duration-300 group-hover:translate-x-1"
              />
            </ViewTransitionLink>
          </div>

          <figure className="relative mx-auto w-full max-w-sm lg:col-span-4 lg:col-start-9 lg:max-w-none">
            <div aria-hidden="true" className="plus-grid absolute -bottom-10 -right-6 left-1/4 top-1/3 lg:-right-12" />
            <div aria-hidden="true" className="absolute -left-3 -top-3 h-24 w-24 bg-accent" />
            <img
              src={casualLarge}
              srcSet={`${casualSmall} 480w, ${casualLarge} 900w`}
              sizes="(min-width: 1024px) 30vw, 24rem"
              width={900}
              height={1088}
              alt="Christian Perez seated in a leather chair, hands clasped, looking off to one side"
              loading="lazy"
              decoding="async"
              className="relative aspect-[5/6] w-full object-cover shadow-[0_30px_70px_rgba(0,0,0,0.25)]"
            />
            <figcaption className="label-mono relative mt-4 flex justify-between bg-canvas text-muted">
              <span>Christian Perez</span>
              <span>@thechrisgrey</span>
            </figcaption>
          </figure>
        </div>
      </section>

      <QdevBand />

      <section id="work" className="scroll-mt-24 bg-canvas pt-16 md:pt-24">
        <div className="mb-10 grid gap-6 px-5 sm:px-8 md:mb-14 lg:grid-cols-12 lg:items-end lg:px-12">
          <h2
            id="work-service-ideas"
            className="type-display text-[clamp(3rem,10.5vw,10rem)] text-ink lg:col-span-8"
            style={{ lineHeight: 0.84 }}
          >
            Work, service{' '}
            <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em> ideas
          </h2>
          <p className="max-w-md text-muted lg:col-span-4 lg:justify-self-end" style={typography.bodyText}>
            The companies, community work, and conversations that connect my experience in service with the systems I
            build today.
          </p>
        </div>
        <WorkIndex />
      </section>

      {/* Social proof (renders only once real testimonials exist) */}
      <Testimonials />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={homeFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). Below-fold:
          content-visibility: auto skips render until scrolled near
          (VAL-PERF-010). */}
      <FAQSection faqs={homeFAQs} className="cv-below-fold bg-canvas" />

      {/* CTA Section. Below-fold: content-visibility: auto skips render until
          scrolled near (VAL-PERF-010). */}
      <section className="band-signal cv-below-fold relative overflow-hidden">
        <div className="grid gap-12 px-5 py-16 sm:px-8 md:py-24 lg:grid-cols-12 lg:gap-10 lg:px-12">
          <div className="lg:col-span-7">
            <p className="label-mono mb-6 flex items-center gap-3 text-ink">
              <span aria-hidden="true" className="h-px w-8 bg-ink" />
              Newsletter
            </p>
            <h2
              id={slugify("Let's Connect")}
              className="type-display text-[clamp(3.75rem,12vw,11.5rem)] text-ink"
              style={{ lineHeight: 0.8 }}
            >
              Let&apos;s <span className="block">Connect</span>
            </h2>
          </div>

          <div className="flex flex-col justify-end lg:col-span-5">
            <p className="mb-8 max-w-xl text-ink" style={typography.leadText}>
              Field notes on AI, cloud, and leadership — plus the occasional dispatch on what I&apos;m building.
              Straight to your inbox, no noise.
            </p>

            {/* Primary: owned-audience capture */}
            <div className="mb-8 [&_form]:mx-0 [&_form]:max-w-none">
              <NewsletterForm variant="compact" source="home" />
            </div>

            {/* Secondary: explore the work */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <ViewTransitionLink
                to="/podcast"
                className="label-mono inline-flex min-h-12 flex-1 items-center justify-between gap-3 bg-accent px-5 text-white transition-colors duration-300 hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation"
              >
                Listen to the Podcast
                <Icon name="podcasts" className="text-lg" aria-hidden="true" />
              </ViewTransitionLink>
              <ViewTransitionLink
                to="/beyond-the-assessment"
                className="label-mono inline-flex min-h-12 flex-1 items-center justify-between gap-3 border border-ink px-5 text-ink transition-colors duration-300 hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation"
              >
                Get the Book
                <Icon name="menu_book" className="text-lg" aria-hidden="true" />
              </ViewTransitionLink>
            </div>

            {/* Tertiary: socials, demoted */}
            <div className="mt-8 flex items-center gap-6 border-t border-ink/30 pt-6">
              <a
                href={SOCIAL_LINKS.linkedin}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="LinkedIn"
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink transition-opacity hover:opacity-70 touch-manipulation"
              >
                <SocialIcon platform="linkedin" className="h-6 w-6" />
              </a>
              <a
                href={SOCIAL_LINKS.instagram}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Instagram"
                className="inline-flex min-h-11 min-w-11 items-center justify-center text-ink transition-opacity hover:opacity-70 touch-manipulation"
              >
                <SocialIcon platform="instagram" className="h-6 w-6" />
              </a>
              <ViewTransitionLink
                to="/links"
                className="label-mono ml-auto inline-flex min-h-11 items-center text-ink underline underline-offset-4 transition-opacity hover:opacity-70 touch-manipulation"
              >
                All links
              </ViewTransitionLink>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default Home;
