import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import foundationImage from '../assets/foundation-hero-4x3.webp?responsive';
import { typography } from '../utils/typography';
import { staggerStyle } from '../utils/motion';
import { foundationFAQs, buildFoundationOrganizationSchema } from '../utils/schemas';
import DirectAnswerSummary from '../components/aeo/DirectAnswerSummary';
import FAQSection from '../components/aeo/FAQSection';
import Icon from '../components/icons/Icon';
import { BUTTON_OUTLINE, BUTTON_SOLID, PhotoFrame } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { DisplayHeading, Eyebrow, ROW, STATEMENT } from '../components/page/EditorialBlocks';
import { CountUp, HeroIntro, Parallax, Reveal } from '../components/page/ScrollMotion';
import { AEO_SUMMARIES } from '../data/aeoSummaries';

/**
 * `sizes` for the hero photo: the width the picture is DRAWN at, not the frame
 * width. The master is a 4:3 crop (the phone frame's shape) and the desktop
 * frame is 4:5, so there `object-cover` fills the frame's height and draws the
 * image 4/3 x 5/4 = 1.67x wider than the frame; Parallax then scales it by 1.15.
 * Choosing by frame width picked the 480w file for a 527px-tall frame (a 2x
 * upscale). Desktop frame: four of twelve columns (gap 40px) in the 90rem
 * container (48px gutters), i.e. min(100vw, 1440px) / 3 - 58.7px wide.
 * Phones: the frame is the 4:3 container width (20px gutters), times 1.15.
 */
const HERO_PHOTO_SIZES = '(min-width: 90rem) 810px, (min-width: 64rem) calc(64vw - 112px), calc(115vw - 46px)';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'The Altivum Foundation', url: 'https://thechrisgrey.com/foundation' },
];

const FOCUS_AREAS = [
  {
    ordinal: '01',
    name: 'Cloud Computing',
    description:
      'Infrastructure and certification paths across AWS, Azure, and GCP — the operational backbone of the modern economy.',
  },
  {
    ordinal: '02',
    name: 'Artificial Intelligence',
    description:
      'Machine learning, large language models, and applied AI systems. The fields redefining every industry veterans enter.',
  },
  {
    ordinal: '03',
    name: 'Robotics',
    description:
      'Autonomous systems, industrial automation, and field logistics. The civilian discipline closest to operational military work.',
  },
  {
    ordinal: '04',
    name: 'Cybersecurity',
    description:
      'Threat analysis and defense operations. A field that rewards the exact instincts trained by years of service.',
  },
];

const FOUNDATION_URL = 'https://altivumfoundation.org';
const GIVE_URL = 'https://altivumfoundation.org/give';

// Shared external CTA button, used in both the hero and the closing CTA.
// `fullWidth` stretches the button across its column with the arrow at the far edge.
const ctaButtonVariant = { gold: BUTTON_SOLID, outline: BUTTON_OUTLINE } as const;

interface FoundationCtaButtonProps {
  href: string;
  variant: keyof typeof ctaButtonVariant;
  fullWidth?: boolean;
  children: string;
}

const FoundationCtaButton = ({ href, variant, fullWidth = false, children }: FoundationCtaButtonProps) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className={`${ctaButtonVariant[variant]} group ${fullWidth ? 'w-full justify-between' : ''}`}
  >
    {children}
    <Icon
      name="north_east"
      className="text-lg transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
    />
  </a>
);

const STAT_FIGURE = 'type-display block text-ink text-[clamp(5rem,23vw,8.5rem)] md:text-[clamp(4rem,10vw,8.75rem)]';

const Foundation = () => {
  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="The Altivum Foundation"
        description="The Altivum Foundation is a 501(c)(3) nonprofit funding U.S. military veterans pursuing education in cloud, AI, robotics, and cybersecurity at no cost."
        keywords="The Altivum Foundation, Altivum Foundation, veteran scholarships, 501c3, cloud computing education, AI education, robotics education, cybersecurity education, Christian Perez Founder"
        url="https://thechrisgrey.com/foundation"
        imageAlt="The Altivum Foundation — 501(c)(3) nonprofit funding veteran education in cloud, AI, robotics, and cybersecurity"
        faq={foundationFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[buildFoundationOrganizationSchema()]}
      />

      {/* Hero */}
      <HeroIntro>
        <section className="relative overflow-hidden border-b border-ink/15 pb-12 pt-24 md:pb-20 md:pt-28">
          <span
            aria-hidden="true"
            className="vertical-label label-mono absolute bottom-16 left-4 hidden text-muted min-[100rem]:block"
          >
            501(c)(3) nonprofit
          </span>
          <div className={PAGE_CONTAINER}>
            {/* Visible breadcrumb trail, mirroring the BreadcrumbList JSON-LD from <SEO>. */}
            <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />
            <div className="grid items-end gap-x-10 gap-y-12 lg:grid-cols-12">
              <div className="flex min-w-0 flex-col items-start gap-6 lg:col-span-8">
                <Eyebrow>The Altivum Foundation</Eyebrow>
                <h1 className="type-display text-balance text-[clamp(2.5rem,0.9rem+5.6vw,6.25rem)] text-ink">
                  Veteran scholarships in AI, Cloud, Robotics{' '}
                  <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em>{' '}
                  Cybersecurity.
                </h1>
                {/* Direct-answer summary — first viewport, before the first H2 (VAL-AEO-001, VAL-AEO-002). */}
                <DirectAnswerSummary text={AEO_SUMMARIES['/foundation']} className="max-w-[34em]" />
                <div data-intro style={staggerStyle(1)} className="flex flex-wrap gap-2.5">
                  <FoundationCtaButton href={FOUNDATION_URL} variant="gold">
                    Visit altivumfoundation.org
                  </FoundationCtaButton>
                  <FoundationCtaButton href={GIVE_URL} variant="outline">
                    Give Now
                  </FoundationCtaButton>
                </div>
              </div>
              <div data-intro style={staggerStyle(2)} className="relative min-w-0 lg:col-span-4">
                <div
                  aria-hidden="true"
                  className="absolute -left-3 -top-3 size-20 bg-accent md:-left-4 md:-top-4 md:size-28"
                />
                <div
                  aria-hidden="true"
                  className="plus-grid absolute -bottom-8 -right-8 left-1/3 top-1/2 hidden md:block"
                />
                <Parallax className="relative">
                  <PhotoFrame
                    src={foundationImage}
                    alt="Veterans pursuing education in technology"
                    sizes={HERO_PHOTO_SIZES}
                    className="aspect-[4/3] lg:aspect-[4/5]"
                    position="62% 50%"
                    priority
                  />
                </Parallax>
              </div>
            </div>
          </div>
        </section>
      </HeroIntro>

      {/* Vision */}
      <section className="band-inverse py-16 md:py-28">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-8 lg:grid-cols-12`}>
          <div className="lg:col-span-5">
            <Eyebrow className="mb-5">Our Vision</Eyebrow>
            <DisplayHeading size="lg">What is the Altivum Foundation's vision?</DisplayHeading>
          </div>
          <Reveal className="lg:col-span-7 lg:pt-10">
            <p className={STATEMENT}>
              The men and women who served this country bring discipline, adaptability, and leadership forged under
              pressure. The industries shaping the next century — cloud computing, artificial intelligence, robotics,
              and cybersecurity — need exactly those qualities. The Altivum Foundation exists to connect the two.
            </p>
          </Reveal>
        </div>
      </section>

      {/* Stats: the page's one red moment. */}
      <section className="band-signal py-14 md:py-24">
        <div className={PAGE_CONTAINER}>
          <ul className="grid list-none gap-y-10 md:grid-cols-3 md:gap-x-10">
            <li className="border-t border-ink/50 pt-5">
              <p className={STAT_FIGURE}>
                <CountUp value={200} suffix="K+" />
              </p>
              <p className="mt-3 max-w-[16em] text-ink" style={typography.bodyText}>
                Veterans transition out of service annually
              </p>
            </li>
            <li className="border-t border-ink/50 pt-5">
              <p className={STAT_FIGURE}>
                <CountUp value={3.5} decimals={1} suffix="M" />
              </p>
              <p className="mt-3 max-w-[16em] text-ink" style={typography.bodyText}>
                Tech jobs unfilled in the United States
              </p>
            </li>
            <li className="border-t border-ink/50 pt-5">
              <p className={`${STAT_FIGURE} !text-accent`}>$0</p>
              <p className="mt-3 max-w-[16em] text-ink" style={typography.bodyText}>
                Cost to our scholars
              </p>
            </li>
          </ul>
        </div>
      </section>

      {/* Focus Areas */}
      <section className="bg-canvas py-16 md:py-28">
        <div className={PAGE_CONTAINER}>
          <div className="mb-10 grid gap-6 md:mb-16 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <Eyebrow className="mb-5">Eligible Paths</Eyebrow>
              <DisplayHeading>What fields does the Foundation fund?</DisplayHeading>
            </div>
            <p className="max-w-sm text-ink lg:col-span-4 lg:justify-self-end" style={typography.subtitle}>
              Four fields. Each rewards exactly the skills veterans already have.
            </p>
          </div>

          <Reveal as="ul" className="list-none border-t border-ink/20">
            {FOCUS_AREAS.map((area) => (
              <li key={area.ordinal} className={ROW}>
                <div data-reveal className="relative grid gap-x-8 gap-y-3 py-7 md:grid-cols-12 md:items-center md:py-9">
                  <p className="label-mono text-accent md:col-span-1">{area.ordinal}</p>
                  <DisplayHeading
                    as="h3"
                    size="md"
                    className="transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] md:col-span-6 md:group-hover:translate-x-3"
                  >
                    {`Why ${area.name}?`}
                  </DisplayHeading>
                  <p className="max-w-lg text-muted md:col-span-5" style={typography.bodyText}>
                    {area.description}
                  </p>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Founder tie-in */}
      <section className="band-inverse py-16 md:py-28">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-8 lg:grid-cols-12`}>
          <div className="lg:col-span-5">
            <Eyebrow className="mb-5">Founder &amp; President</Eyebrow>
            <DisplayHeading size="lg">Why did I build the Foundation?</DisplayHeading>
          </div>
          <div className="lg:col-span-6 lg:col-start-7 lg:pt-10">
            <div className="max-w-[38em] space-y-5">
              <p className="text-ink" style={typography.readingText}>
                When I took off the uniform, the path from special operations to cloud architecture was not a roadmap.
                It was a lot of self-funded certifications, late nights, and the sense that a generation of proven
                leaders was being locked out of the industries that needed them most.
              </p>
              <p className="text-muted" style={typography.readingText}>
                The Altivum Foundation exists because certification costs are prohibitive and training programs are
                fragmented. The veterans who can lead a team through a combat zone can lead an engineering team through
                a product launch — if someone gives them the technical foundation.
              </p>
              <p className="text-muted" style={typography.readingText}>
                This is that foundation. A 501(c)(3) nonprofit (EIN 41-4163272) that funds the education at no cost to
                the scholar, with every contribution fully tax-deductible.
              </p>
            </div>
            <ViewTransitionLink
              to="/about"
              className="group label-mono mt-8 inline-flex min-h-12 items-center gap-4 border-b border-ink pb-1 text-ink transition-colors hover:border-accent hover:text-accent touch-manipulation"
            >
              More about Christian
              <Icon
                name="arrow_forward"
                className="text-base transition-transform duration-300 group-hover:translate-x-1"
              />
            </ViewTransitionLink>
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-canvas py-16 md:py-28">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-10 lg:grid-cols-12 lg:items-end`}>
          <DisplayHeading className="lg:col-span-8">Ready to invest in a veteran's future?</DisplayHeading>
          <div className="lg:col-span-4">
            <p className="mb-2 text-ink" style={typography.subtitle}>
              Every contribution is tax-deductible.
            </p>
            <p className="label-mono mb-7 text-muted">501(c)(3) &middot; EIN 41-4163272</p>
            <div className="flex flex-col gap-3">
              <FoundationCtaButton href={GIVE_URL} variant="gold" fullWidth>
                Give Now
              </FoundationCtaButton>
              <FoundationCtaButton href={FOUNDATION_URL} variant="outline" fullWidth>
                Visit altivumfoundation.org
              </FoundationCtaButton>
            </div>
          </div>
        </div>
      </section>

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={foundationFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={foundationFAQs} align="page" />

      <NewsletterCTA
        source="foundation"
        heading="Want to follow the Foundation?"
        blurb="Updates on veteran grants, program launches, and partnerships. We email rarely and never share your address."
      />

      <CrossLinkBand
        heading="Want to explore more?"
        eyebrow="Keep exploring"
        links={[
          {
            to: '/altivum',
            label: 'Altivum Inc.',
            description:
              'The public benefit corporation whose mission the Foundation extends into veteran opportunity.',
          },
          {
            to: '/about',
            label: 'About Christian',
            description: "The Green Beret-to-founder story behind the Foundation's mission.",
          },
          {
            to: '/beyond-the-assessment',
            label: 'Beyond the Assessment',
            description:
              "Christian's book on leadership, resilience, and the intangibles that define high-stakes success.",
          },
        ]}
      />
    </div>
  );
};

export default Foundation;
