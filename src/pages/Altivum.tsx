import type { ReactNode } from 'react';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import ResponsiveImage from '../components/ResponsiveImage';
import altivumImage from '../assets/altivum.jpg?responsive';
import awsPartnerLogo from '../assets/aws-partner-dark.png?responsive';
import { typography } from '../utils/typography';
import { staggerStyle } from '../utils/motion';
import { altivumFAQs, buildAltivumServicesSchemas } from '../utils/schemas';
import FAQSection from '../components/aeo/FAQSection';
import MobileCollapse from '../components/MobileCollapse';
import SplitReveal from '../components/SplitReveal';
import Icon from '../components/icons/Icon';
import { BUTTON_OUTLINE, BUTTON_SOLID, PageHero, PhotoFrame } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { DisplayHeading, Eyebrow, ROW, STATEMENT } from '../components/page/EditorialBlocks';
import { HeroIntro, Parallax, Reveal } from '../components/page/ScrollMotion';
import { AEO_SUMMARIES } from '../data/aeoSummaries';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Altivum', url: 'https://thechrisgrey.com/altivum' },
];

const IMPERATIVES = [
  {
    title: 'Advance AI through real-world application',
    description:
      'We deploy AI into high-stakes, real-world environments, not just to test performance, but to expand its frontier by solving problems that matter.',
  },
  {
    title: 'Strengthen human-machine integration',
    description:
      'We integrate AI with the decisiveness, adaptability, and mission-first mindset of veterans, creating systems that think fast, act smart, and align with human intent.',
  },
  {
    title: 'Position veterans as strategic leaders',
    description:
      'We equip veterans to lead the charge, not just as users of autonomous technology, but as architects, commanders, and ethical stewards of the AI-driven future.',
  },
];

const CRITERIA = [
  {
    title: 'Accuracy',
    description:
      "Every system must deliver reliable, verifiable outputs, whether it's a semantic summary, alignment score, or chatbot response.",
  },
  {
    title: 'Effectiveness',
    description:
      "Features must produce meaningful outcomes for the user. If it doesn't move the mission forward, it doesn't ship.",
  },
  {
    title: 'Efficient Use of Resources',
    description:
      "Infrastructure, compute, and development time must be optimized. Lean execution is not optional. It's a principle.",
  },
  {
    title: 'Security',
    description:
      'From data handling to IAM policies, all systems must be secure by design. Veterans entrust Altivum with sensitive transitions. That trust must be earned and defended.',
  },
  {
    title: 'Scalability',
    description:
      'Every feature must be architected to grow, from a single veteran to an enterprise or federal deployment, without rework.',
  },
];

const EXTERNAL_LINK =
  'inline-flex min-h-11 items-center gap-1.5 text-ink underline decoration-accent decoration-1 underline-offset-4 transition-colors hover:text-accent touch-manipulation';

/** The three divisions under Altivum HQ. `items` may hold links to live products. */
const DIVISIONS: { name: string; description: ReactNode; items: ReactNode[] }[] = [
  {
    name: 'Altivum Vanguard',
    description: (
      <>
        Serving the <span className="text-ink">veteran population</span>. Empowering those who served with technology
        and opportunity.
      </>
    ),
    items: [
      <a href="https://vetroi.altivum.ai" target="_blank" rel="noopener noreferrer" className={EXTERNAL_LINK}>
        VetROI™
      </a>,
      <a href="https://elo.altivum.ai" target="_blank" rel="noopener noreferrer" className={EXTERNAL_LINK}>
        Elo™
      </a>,
      'NextMission.ai on Amazon PartyRock',
    ],
  },
  {
    name: 'Altivum Logic',
    description: (
      <>
        Serving <span className="text-ink">small businesses</span>. Democratizing access to enterprise-grade cloud & AI
        solutions.
      </>
    ),
    items: ['Web Design', 'SEO and AEO', 'Cloud Migration', 'AI Integration'],
  },
  {
    name: 'Altivum Press',
    description: 'The media arm amplifying our message.',
    items: ['Social Media', 'Publications & Books', 'Blogs', 'The Vector Podcast'],
  },
];

const number = (index: number) => String(index + 1).padStart(2, '0');

/** Sub-heading inside a founder-journey entry. */
const JourneyLabel = ({ children }: { children: string }) => (
  <h4 className="label-mono mt-8 flex items-center gap-3 text-accent">
    <span aria-hidden="true" className="h-px w-8 bg-accent" />
    {children}
  </h4>
);

/** Titled points as a numbered hairline list. */
const PointList = ({ points }: { points: { title: string; description: string }[] }) => (
  <ul className="list-none border-t border-ink/15">
    {points.map((point, index) => (
      <li key={point.title} className="flex gap-4 border-b border-ink/15 py-4 text-muted" style={typography.bodyText}>
        <span aria-hidden="true" className="label-mono w-7 shrink-0 pt-1 text-accent">
          {number(index)}
        </span>
        <div>
          <span className="font-semibold text-ink">{point.title}:</span> {point.description}
        </div>
      </li>
    ))}
  </ul>
);

const Altivum = () => {
  const timelineItems = [
    {
      title: 'Why does Altivum exist?',
      preview: "Why Altivum exists and the future I'm building",
      content: (
        <div className="space-y-4">
          <p className="text-muted" style={typography.bodyText}>
            Altivum™ Inc. is a veteran-founded technology firm building intelligent, cloud-native architectures that
            integrate AI at the core of their operations. Our mission is to engineer artificial intelligence systems
            that empower people and organizations to adapt and excel.
          </p>
          <p className="text-muted" style={typography.bodyText}>
            From local business enablement to national mission alignment, we translate real-world experience into
            transformative digital solutions. Designed to operate at speed, serve with integrity, and endure.
          </p>
          <p className="text-muted" style={typography.bodyText}>
            Our technology bridges military precision with civilian innovation, creating systems that empower veterans
            to lead in any environment. We transform experience into advantage through intelligence, structure, and
            measurable impact.
          </p>
          <div className="mt-8 border-l-2 border-accent pl-5 md:pl-7">
            <p className="font-serif text-[clamp(1.5rem,1.1rem+1.5vw,2.25rem)] italic leading-[1.18] text-ink">
              "We deploy AI into high-stakes, real-world environments, not just to test performance, but to expand its
              frontier by solving problems that matter."
            </p>
          </div>
        </div>
      ),
    },
    {
      title: 'How does Altivum build for impact?',
      preview: 'Three imperatives that drive everything we build',
      content: (
        <div className="space-y-4">
          <p className="text-muted" style={typography.bodyText}>
            In February 2025, I made a deliberate choice: Altivum would be a Public Benefit Corporation because
            profitability and public benefit are not mutually exclusive.
          </p>
          <JourneyLabel>Our Imperatives</JourneyLabel>
          <PointList points={IMPERATIVES} />
          <p className="text-muted mt-6" style={typography.bodyText}>
            These imperatives guide every line of code, every deployment, and every partnership. They define who we are
            and what we're building.
          </p>
        </div>
      ),
    },
    {
      title: 'What is the road ahead for Altivum?',
      preview: 'Operational excellence criteria that define our standard',
      content: (
        <div className="space-y-4">
          <p className="text-muted" style={typography.bodyText}>
            The goal is to be the hub of Cloud and AI architecture, inference, and data in Clarksville and the
            surrounding areas. We're building the technical infrastructure and talent pipeline that positions this
            region as a center of excellence for intelligent systems and cloud-native solutions.
          </p>
          <JourneyLabel>Operational Excellence Criteria</JourneyLabel>
          <PointList points={CRITERIA} />
          <div className="mt-8 border-t-2 border-accent bg-surface p-5 md:p-7">
            <p className="text-muted" style={typography.bodyText}>
              <span className="font-semibold text-ink">My Legacy:</span> Empowerment. Emblematic of the first SOF Truth,
              Altivum is built on the principle that humans are more important than hardware. People—not equipment—make
              the critical difference. The right people, highly trained and working as a team, will accomplish the
              mission with the equipment available. The best technology in the world cannot compensate for a lack of the
              right people.
            </p>
          </div>
        </div>
      ),
    },
  ];

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Altivum Inc."
        description="Altivum Inc. is a veteran-founded public benefit corporation building intelligent, cloud-native architectures. Three divisions: Vanguard, Logic, and Press."
        keywords="Altivum Inc, Altivum Logic, Altivum Vanguard, Altivum Press, VetROI, Elo, Cloud Architecture, AI Integration, Christian Perez, veteran entrepreneur"
        url="https://thechrisgrey.com/altivum"
        imageAlt="Altivum Inc. — veteran-founded public benefit corporation building cloud-native AI architectures"
        faq={altivumFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[...buildAltivumServicesSchemas()]}
      />

      {/* Hero: the company name as the poster. The breadcrumb trail, the h1 and the
          direct-answer summary (first viewport, before the first H2: VAL-AEO-001,
          VAL-AEO-002) all come from PageHero. */}
      <HeroIntro className="relative">
        {/* Plus-mark field with the red block, in the space beside the summary. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
          <div className={`${PAGE_CONTAINER} relative h-full`}>
            <div data-intro style={staggerStyle(2)} className="absolute bottom-[24%] right-12 top-[47%] w-[30%]">
              <div className="plus-grid absolute inset-0" />
              <div className="absolute right-0 top-0 size-28 bg-accent xl:size-36" />
            </div>
          </div>
        </div>
        <PageHero
          breadcrumbs={breadcrumbs}
          eyebrow="Veteran-founded · Public benefit corporation"
          title="Altivum Inc."
          titleSuffix="- Veteran-Founded AI Technology Company"
          summary={AEO_SUMMARIES['/altivum']}
          below={
            <div
              data-intro
              style={staggerStyle(1)}
              className="mt-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-5 border-t border-ink/15 pt-5 md:mt-16"
            >
              <a
                href="https://www.clarksvilleonline.com/2025/12/12/clarksville-area-chamber-of-commerces-veteran-business-of-the-month-altivum-inc/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Veteran Business of the Month — Clarksville Chamber, December 2025 (opens in new tab)"
                className="group label-mono inline-flex min-h-12 items-center gap-4 text-ink transition-colors hover:text-accent touch-manipulation"
              >
                <span aria-hidden="true" className="size-2.5 shrink-0 bg-accent" />
                <span>
                  Veteran Business of the Month
                  <span className="block text-muted">Clarksville Chamber - Dec 2025</span>
                </span>
                <Icon
                  name="north_east"
                  className="text-lg transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
                />
              </a>
              <ResponsiveImage src={awsPartnerLogo} alt="AWS Partner" sizes="64px" className="size-16 object-contain" />
            </div>
          }
        />
      </HeroIntro>

      {/* Company structure: HQ, then its three divisions as numbered rows. */}
      <section className="band-inverse py-16 md:py-28">
        <div className={PAGE_CONTAINER}>
          <div className="mb-10 grid gap-6 md:mb-16 lg:grid-cols-12 lg:items-end">
            <div className="lg:col-span-8">
              <Eyebrow className="mb-5">Structure</Eyebrow>
              <DisplayHeading>What is the Altivum ecosystem?</DisplayHeading>
            </div>
            <p className="max-w-sm text-ink lg:col-span-4 lg:justify-self-end" style={typography.subtitle}>
              A unified structure designed for impact
            </p>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 border-t-2 border-ink py-5 md:py-7">
            <h3 id="altivum-hq" className="type-display text-[clamp(2rem,1.2rem+3.4vw,4.25rem)] text-accent">
              Altivum HQ
            </h3>
            <p className="label-mono text-muted">Strategic Core</p>
          </div>

          <Reveal as="ol" className="list-none border-t border-ink/20">
            {DIVISIONS.map((division, index) => (
              <li key={division.name} className={ROW}>
                <div data-reveal className="relative grid gap-x-8 gap-y-4 py-7 md:grid-cols-12 md:py-10">
                  <span aria-hidden="true" className="label-mono text-accent md:col-span-1 md:pt-3">
                    {number(index)}
                  </span>
                  <h4 className="type-display text-[clamp(2rem,1.1rem+3vw,3.75rem)] text-ink transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] md:col-span-4 md:group-hover:translate-x-3">
                    {division.name}
                  </h4>
                  <p className="max-w-md text-muted md:col-span-4 md:pt-1.5" style={typography.bodyText}>
                    {division.description}
                  </p>
                  <ul className="label-mono list-none text-ink md:col-span-3">
                    {division.items.map((item, itemIndex) => (
                      <li
                        key={itemIndex}
                        className="flex min-h-11 items-center gap-3 border-t border-ink/15 first:border-t-0 max-md:first:border-t"
                      >
                        <span aria-hidden="true" className="size-1.5 shrink-0 bg-accent" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Founder journey: the workspace photograph holds still while the three entries scroll past. */}
      <section className="bg-canvas py-16 md:py-28">
        <div className={PAGE_CONTAINER}>
          <Eyebrow className="mb-5">Founder</Eyebrow>
          <DisplayHeading className="mb-12 max-w-[14em] md:mb-20">
            What is Christian Perez's founder journey?
          </DisplayHeading>

          <div className="grid gap-x-10 gap-y-14 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <figure className="relative mx-auto w-full max-w-sm lg:sticky lg:top-28 lg:max-w-none">
                <div
                  aria-hidden="true"
                  className="plus-grid absolute -right-3 bottom-16 left-1/2 top-1/4 lg:-right-10"
                />
                <div aria-hidden="true" className="absolute -left-3 -top-3 size-20 bg-accent md:size-24" />
                <Parallax className="relative">
                  <PhotoFrame
                    src={altivumImage}
                    alt="Altivum Inc. workspace"
                    sizes="(min-width: 1024px) 30vw, 24rem"
                    className="aspect-square"
                    position="center 90%"
                  />
                </Parallax>
                <figcaption className="label-mono relative mt-4 flex justify-between text-muted">
                  <span>Altivum Inc.</span>
                  <span>Est. February 2025</span>
                </figcaption>
              </figure>
            </div>

            <div className="lg:col-span-7 lg:col-start-6">
              {/* On phones this section alone ran 3,800px (4.5 screens), so it opens
                  clipped with a "show full timeline" button. */}
              <MobileCollapse label="Show full timeline" size="tall">
                <ol className="list-none">
                  {timelineItems.map((item, index) => (
                    <li
                      key={item.title}
                      className="grid gap-x-6 gap-y-3 border-t border-ink/20 pb-14 pt-6 md:grid-cols-[3.5rem_minmax(0,1fr)] md:pb-20"
                    >
                      <span aria-hidden="true" className="label-mono text-accent md:pt-2">
                        {number(index)}
                      </span>
                      <div className="min-w-0">
                        <DisplayHeading as="h3" size="md" className="mb-3">
                          {item.title}
                        </DisplayHeading>
                        <p className="mb-6 text-ink" style={typography.subtitle}>
                          {item.preview}
                        </p>
                        <div className="max-w-[40em]">{item.content}</div>
                      </div>
                    </li>
                  ))}
                </ol>
              </MobileCollapse>
            </div>
          </div>
        </div>
      </section>

      {/* Mission: the page's one red moment. The statement assembles word by word on scroll. */}
      <section className="band-signal relative overflow-hidden py-16 md:py-28">
        <span
          aria-hidden="true"
          className="vertical-label label-mono absolute bottom-16 left-4 hidden text-ink min-[100rem]:block"
        >
          Public benefit corporation
        </span>
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-8 lg:grid-cols-12`}>
          <div className="lg:col-span-5">
            <p className="label-mono mb-5 flex items-center gap-3 text-ink">
              <span aria-hidden="true" className="h-px w-8 bg-ink" />
              Mission
            </p>
            <DisplayHeading size="lg">What is Altivum's mission?</DisplayHeading>
          </div>
          <SplitReveal
            as="p"
            className={`${STATEMENT} lg:col-span-7 lg:pt-10`}
            triggerStart="top 85%"
            triggerEnd="top 35%"
          >
            To engineer artificial intelligence systems that empower people and organizations to adapt and excel. From
            local business enablement to national mission alignment, we translate real-world experience into
            transformative digital solutions.
          </SplitReveal>
        </div>
      </section>

      {/* Imperatives */}
      <section className="band-inverse py-16 md:py-28">
        <div className={PAGE_CONTAINER}>
          <Eyebrow className="mb-5">Imperatives</Eyebrow>
          <DisplayHeading as="h3" size="lg" className="mb-10 md:mb-16">
            What are Altivum's imperatives?
          </DisplayHeading>
          <Reveal as="ol" className="list-none border-t border-ink/20">
            {IMPERATIVES.map((imperative, index) => (
              <li key={imperative.title} className={ROW}>
                <div data-reveal className="relative grid gap-x-8 gap-y-3 py-7 md:grid-cols-12 md:py-9">
                  <span aria-hidden="true" className="label-mono text-accent md:col-span-1 md:pt-2">
                    {number(index)}
                  </span>
                  <h4 className="type-display text-balance text-[clamp(1.75rem,1.1rem+2.4vw,3.25rem)] text-ink transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] md:col-span-6 md:group-hover:translate-x-3">
                    {imperative.title}
                  </h4>
                  <p className="max-w-lg text-muted md:col-span-5 md:pt-1" style={typography.bodyText}>
                    {imperative.description}
                  </p>
                </div>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      {/* Learn more */}
      <section className="bg-canvas py-16 md:py-28">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-10 lg:grid-cols-12 lg:items-end`}>
          <DisplayHeading className="lg:col-span-8">Want to learn more about Altivum?</DisplayHeading>
          <div className="flex flex-col gap-3 lg:col-span-4">
            <a
              href="https://altivum.ai"
              target="_blank"
              rel="noopener noreferrer"
              className={`${BUTTON_SOLID} group justify-between`}
            >
              Visit Altivum.ai
              <Icon
                name="north_east"
                className="text-lg transition-transform duration-300 group-hover:translate-x-1 group-hover:-translate-y-1"
              />
            </a>
            <ViewTransitionLink to="/contact" className={`${BUTTON_OUTLINE} group justify-between`}>
              Get in Touch
              <Icon
                name="arrow_forward"
                className="text-lg transition-transform duration-300 group-hover:translate-x-1"
              />
            </ViewTransitionLink>
          </div>
        </div>
      </section>

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={altivumFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={altivumFAQs} align="page" />

      <NewsletterCTA
        source="altivum"
        heading="Follow Altivum's build"
        blurb="I share field notes on engineering AI systems, veteran opportunity, and the road from Special Operations to startup life. Get new pieces in your inbox."
      />

      <CrossLinkBand
        heading="Explore more"
        eyebrow="Keep exploring"
        links={[
          {
            to: '/foundation',
            label: 'Altivum Foundation',
            description:
              'The nonprofit arm investing in veteran futures across cloud, AI, robotics, and cybersecurity.',
          },
          {
            to: '/aws',
            label: 'AWS Work',
            description: "Christian's AWS Community Builder practice in AI engineering and cloud-native architecture.",
          },
          {
            to: '/about',
            label: 'About Christian',
            description: 'The journey from Green Beret medic to founder and CEO of Altivum Inc.',
          },
        ]}
      />
    </div>
  );
};

export default Altivum;
