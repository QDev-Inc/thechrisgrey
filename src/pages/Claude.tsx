import { SEO } from '../components/SEO';
import NewsletterCTA from '../components/NewsletterCTA';
import CrossLinkBand from '../components/CrossLinkBand';
import ResponsiveImage from '../components/ResponsiveImage';
import { typography } from '../utils/typography';
import { buildWebPageSchema, buildCredentialSchema, claudeFAQs } from '../utils/schemas';
import { ogImageForUrl } from '../utils/ogCards';
import claudeBedrockCert from '../assets/claude-bedrock-cert.png?responsive';
import { ArchitectureXRay } from '../components/claude/ArchitectureXRay';
import { McpInstallBadge } from '../components/McpInstallBadge';
import FAQSection from '../components/aeo/FAQSection';
import ClaudeChangelog from '../components/claude/ClaudeChangelog';
import NumberedQA from '../components/page/NumberedQA';
import { CountUp, RuleDraw } from '../components/page/ScrollMotion';
import { BUTTON_OUTLINE, BUTTON_SOLID, EYEBROW_CLASS, PageHero, PhotoFrame } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { IMAGERY, PAGE_HERO_MEDIA_SIZES } from '../data/imagery';
import { slugify } from '../utils/slugify';
import Icon from '../components/icons/Icon';
import { SOCIAL_LINKS } from '../constants/links';

const pad = (n: number) => String(n).padStart(2, '0');

/** Section title in the display voice, with the slug id question headings carry (VAL-AEO-005). */
const SECTION_TITLE = 'type-display text-balance text-[clamp(2.5rem,1rem+6.4vw,7.5rem)] text-ink';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Claude', url: 'https://thechrisgrey.com/claude' },
];

const Claude = () => {
  const featuredCert = {
    name: 'Claude with Amazon Bedrock',
    issued: 'January 2026',
    verifyUrl: 'https://verify.skilljar.com/c/chryt9ap866c',
  };

  const certGroups = [
    {
      label: 'Building with Claude',
      certs: [
        {
          name: 'Claude with the Anthropic API',
          issued: 'April 2026',
          verifyUrl: 'https://verify.skilljar.com/c/op29b22ona53',
        },
        {
          name: 'Introduction to Subagents',
          issued: 'March 2026',
          verifyUrl: 'https://verify.skilljar.com/c/n7rpsuyzh9ou',
        },
        {
          name: 'Claude Code in Action',
          issued: 'August 2025',
          verifyUrl: 'https://verify.skilljar.com/c/6x2epqfq2d23',
        },
        {
          name: 'Introduction to Model Context Protocol',
          issued: 'August 2025',
          verifyUrl: 'https://verify.skilljar.com/c/tpb2c5g4xf8n',
        },
      ],
    },
    {
      label: 'Claude Foundations',
      certs: [
        {
          name: 'Claude Code 101',
          issued: 'April 2026',
          verifyUrl: 'https://verify.skilljar.com/c/okegg2vghmqi',
        },
        {
          name: 'Claude 101',
          issued: 'March 2026',
          verifyUrl: 'https://verify.skilljar.com/c/3cda366afju7',
        },
        {
          name: 'Introduction to Claude Cowork',
          issued: 'March 2026',
          verifyUrl: 'https://verify.skilljar.com/c/6zjd4w9o9wut',
        },
      ],
    },
    {
      label: 'AI Fluency',
      certs: [
        {
          name: 'AI Fluency for Nonprofits',
          issued: 'March 2026',
          verifyUrl: 'https://verify.skilljar.com/c/9ifn2btkng7p',
        },
        {
          name: 'AI Fluency: Framework & Foundations',
          issued: 'August 2025',
          verifyUrl: 'https://verify.skilljar.com/c/migozd8amwfu',
        },
        {
          name: 'AI Fluency for Educators',
          issued: 'August 2025',
          verifyUrl: 'https://verify.skilljar.com/c/bo34q6bzx5ip',
        },
        {
          name: 'Teaching the AI Fluency Framework',
          issued: 'August 2025',
          verifyUrl: 'https://verify.skilljar.com/c/n526wya3fa69',
        },
      ],
    },
  ];

  const focusAreas = [
    {
      title: 'Conversational AI & RAG',
      description:
        "Designing retrieval-augmented generation systems that ground Claude's responses in domain-specific knowledge. From vector embeddings to real-time streaming, building conversational interfaces that are accurate, fast, and useful.",
      tools: ['Claude API', 'Bedrock Knowledge Bases', 'Titan Embeddings', 'Streaming'],
    },
    {
      title: 'AI-Augmented Development',
      description:
        'Using Claude Code as a force multiplier for full-stack engineering. Automated testing, architecture planning, code review, and iterative development workflows that compress weeks into days.',
      tools: ['Claude Code', 'Agent SDK', 'MCP Servers', 'Automated Testing'],
    },
    {
      title: 'Intelligent Systems Design',
      description:
        "Architecting AI-native applications where Claude isn't bolted on but built in. Guardrails, rate limiting, cost monitoring, and observability as first-class concerns in every system.",
      tools: ['System Prompts', 'Guardrails', 'Observability', 'Cost Optimization'],
    },
  ];

  const principles = [
    {
      question: 'Why production first?',
      answer:
        "Every system ships with guardrails, rate limiting, cost monitoring, and observability built in. AI in production isn't a demo — it requires the same engineering rigor as any critical infrastructure.",
    },
    {
      question: 'Why keep humans in the loop?',
      answer:
        "Claude augments decision-making — it doesn't replace it. The best AI systems are designed to make people more effective, not to remove them from the process. Every system I build keeps humans at the center.",
    },
    {
      question: 'What does full-stack AI mean?',
      answer:
        'From prompt engineering and system design to frontend streaming and infrastructure — I own the entire stack. Claude Code accelerates every layer, from architecture planning to automated test generation.',
    },
  ];

  const certCount = 1 + certGroups.reduce((total, group) => total + group.certs.length, 0);

  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="Claude"
        description="Christian Perez is an Applied AI Engineer building production systems with Claude. From RAG pipelines to AI-augmented development workflows."
        keywords="Claude AI, Applied AI Engineer, Anthropic, Claude API, Claude Code, RAG systems, AI engineering, Christian Perez AI, Anthropic Academy, Claude certifications"
        url="https://thechrisgrey.com/claude"
        imageAlt="Applied AI Engineer building production systems with Claude by Anthropic"
        breadcrumbs={breadcrumbs}
        faq={claudeFAQs}
        structuredData={[
          buildWebPageSchema({
            name: 'Claude - Christian Perez',
            description: 'Christian Perez is an Applied AI Engineer building production systems with Claude.',
            url: 'https://thechrisgrey.com/claude',
            image: ogImageForUrl('https://thechrisgrey.com/claude'),
          }),
          // Page-specific EducationalOccupationalCredential nodes for the
          // visible Anthropic Academy certifications (VAL-SD-006). Each
          // certification rendered on the page gets a corresponding node
          // outside the global Person.hasCredential array, with a verify URL
          // where Skilljar publishes the credential.
          buildCredentialSchema({
            name: featuredCert.name,
            description: `Anthropic Academy certification — ${featuredCert.name}, issued ${featuredCert.issued}.`,
            url: featuredCert.verifyUrl,
            credentialCategory: 'Professional Certification',
            recognizedBy: { name: 'Anthropic', url: 'https://www.anthropic.com' },
          }),
          ...certGroups.flatMap((group) =>
            group.certs.map((cert) =>
              buildCredentialSchema({
                name: cert.name,
                description: `Anthropic Academy certification — ${cert.name} (${group.label}), issued ${cert.issued}.`,
                url: cert.verifyUrl,
                credentialCategory: 'Professional Certification',
                recognizedBy: { name: 'Anthropic', url: 'https://www.anthropic.com' },
              }),
            ),
          ),
        ]}
      />

      <PageHero
        breadcrumbs={breadcrumbs}
        eyebrow="Applied AI Engineer"
        title="Claude"
        titleSuffix="- Applied AI Engineer"
        summary={AEO_SUMMARIES['/claude']}
        actions={
          // Public Claude profile: the artifacts Christian publishes with Claude.
          <a href={SOCIAL_LINKS.claudeProfile} target="_blank" rel="noopener noreferrer" className={BUTTON_SOLID}>
            See my public Claude artifacts
            <Icon name="north_east" />
          </a>
        }
        media={
          // A stock slot (src/data/imagery.ts): until its licensed photograph
          // arrives the hero is type only, rather than repeat a picture another
          // page leads with.
          IMAGERY.claude && (
            <PhotoFrame
              src={IMAGERY.claude.src}
              alt={IMAGERY.claude.alt}
              sizes={PAGE_HERO_MEDIA_SIZES}
              className="aspect-[4/3] md:aspect-[5/5.2]"
              position={IMAGERY.claude.position}
              priority
            />
          )
        }
      />

      {/* Introduction: three numbered questions */}
      <section className="band-inverse py-6 md:py-10">
        <div className={PAGE_CONTAINER}>
          <NumberedQA index={0} question="How does Christian use Claude in production?">
            Claude isn't just a tool I use — it's the foundation of the{' '}
            <span className="text-ink">AI systems I build</span>. Every conversational interface, every RAG pipeline,
            every intelligent automation at <span className="text-accent">Altivum Inc.</span> runs on Claude.
          </NumberedQA>
          <NumberedQA index={1} question="What AI systems run on Claude?">
            From the AI chat on this site, built on Claude Haiku 4.5 with retrieval-augmented generation, to the
            development workflows that built it, Claude is embedded in how I think about and deliver{' '}
            <span className="text-ink">production-grade AI applications</span>.
          </NumberedQA>
          <NumberedQA index={2} question="What is applied AI engineering?">
            This page represents the applied side of AI engineering:{' '}
            <span className="text-ink">building real systems</span> that are reliable, observable, and secure — not
            proofs of concept, but software that people use every day.
          </NumberedQA>
        </div>
      </section>

      {/* Architecture X-Ray */}
      <ArchitectureXRay />

      {/* MCP Install Badge */}
      <McpInstallBadge />

      {/* Focus Areas: numbered full-width rows */}
      <section className="border-t border-ink/15 bg-canvas pt-14 md:pt-24">
        <div className={`${PAGE_CONTAINER} mb-10 grid items-end gap-6 md:mb-14 lg:grid-cols-12`}>
          <h2 id={slugify('What does Christian build with Claude?')} className={`${SECTION_TITLE} lg:col-span-8`}>
            What does Christian build with Claude?
          </h2>
          <p className="font-serif text-[clamp(1.75rem,1rem+2vw,2.75rem)] italic leading-[1.05] text-accent lg:col-span-4 lg:text-right">
            Production systems powered by Claude
          </p>
        </div>

        <ol className="list-none">
          {focusAreas.map((area, index) => (
            <li key={area.title}>
              <RuleDraw />
              <div className={`${PAGE_CONTAINER} grid gap-x-8 gap-y-5 py-9 md:py-12 lg:grid-cols-12`}>
                <span aria-hidden="true" className="label-mono text-accent lg:col-span-1 lg:pt-3">
                  {pad(index + 1)}
                </span>
                <h3
                  id={slugify(area.title)}
                  className="type-display text-balance text-[clamp(2.25rem,1rem+4.4vw,5.5rem)] text-ink lg:col-span-6"
                  style={{ lineHeight: 0.9 }}
                >
                  {area.title}
                </h3>
                <div className="lg:col-span-5">
                  <p className="max-w-[36em] text-muted" style={typography.bodyText}>
                    {area.description}
                  </p>
                  <ul className="mt-6 flex list-none flex-wrap gap-x-5 gap-y-2 border-t border-ink/15 pt-4">
                    {area.tools.map((tool) => (
                      <li key={tool} className="label-mono flex items-center gap-2 text-ink">
                        <span aria-hidden="true" className="text-accent">
                          +
                        </span>
                        {tool}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </li>
          ))}
        </ol>
        <RuleDraw />
      </section>

      {/* How I Work: three principles under oversized numerals */}
      <section className="band-inverse py-14 md:py-24">
        <div className={PAGE_CONTAINER}>
          <h2
            id={slugify('How does Christian work with Claude?')}
            className={`${SECTION_TITLE} mb-10 max-w-[12em] md:mb-16`}
          >
            How does Christian work with Claude?
          </h2>

          <div className="grid border-t border-ink/20 md:grid-cols-3">
            {principles.map((principle, index) => (
              <div
                key={principle.question}
                className="border-b border-ink/20 py-8 md:border-b-0 md:border-l md:px-8 md:py-10 md:first:border-l-0 md:first:pl-0"
              >
                <span
                  aria-hidden="true"
                  className="type-display block text-[clamp(5rem,3rem+7vw,10rem)] leading-[0.8] text-accent"
                >
                  {pad(index + 1)}
                </span>
                <h3
                  id={slugify(principle.question)}
                  className="type-display mt-6 text-balance text-[clamp(1.75rem,1.2rem+1.4vw,2.5rem)] text-ink"
                  style={{ lineHeight: 0.95 }}
                >
                  {principle.question}
                </h3>
                <p className="mt-4 max-w-[34em] text-muted" style={typography.bodyText}>
                  {principle.answer}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Anthropic Academy */}
      <section className="bg-canvas pt-14 md:pt-24">
        <div className={`${PAGE_CONTAINER} grid items-end gap-8 pb-12 md:pb-16 lg:grid-cols-12`}>
          <div className="lg:col-span-9">
            <p className={`${EYEBROW_CLASS} mb-5 flex items-center gap-3`}>
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Certifications completed through Anthropic's training program
            </p>
            <h2 id={slugify('What Anthropic Academy certifications does Christian hold?')} className={SECTION_TITLE}>
              What Anthropic Academy certifications does Christian hold?
            </h2>
          </div>
          <div aria-hidden="true" className="lg:col-span-3 lg:text-right">
            <CountUp
              value={certCount}
              pad={2}
              className="type-display block text-[clamp(6rem,4rem+10vw,15rem)] leading-[0.78] text-accent"
            />
            <span className="label-mono mt-3 block text-muted">Certifications</span>
          </div>
        </div>

        {/* Featured Certification: the page's one red field */}
        <div className="band-signal relative overflow-hidden">
          <div className={`${PAGE_CONTAINER} grid items-center gap-10 py-14 md:py-20 lg:grid-cols-12 lg:gap-14`}>
            <div className="relative lg:col-span-5">
              <div
                aria-hidden="true"
                className="absolute -left-3 -top-3 size-20 bg-accent md:-left-4 md:-top-4 md:size-28"
              />
              <div
                aria-hidden="true"
                className="plus-grid absolute -bottom-8 -right-6 left-1/3 top-1/2 hidden [--plus-color:var(--color-ink)] md:block"
              />
              <ResponsiveImage
                src={claudeBedrockCert}
                alt="Certificate of Completion — Claude with Amazon Bedrock"
                sizes="(min-width: 1024px) 520px, 100vw"
                className="relative block h-auto w-full"
              />
            </div>
            <div className="min-w-0 lg:col-span-7">
              <p className="label-mono mb-5 flex items-center gap-3 text-ink">
                <span aria-hidden="true" className="h-px w-8 bg-ink" />
                Featured
              </p>
              <h3
                id={slugify(featuredCert.name)}
                className="type-display text-balance text-[clamp(2.75rem,1rem+6.6vw,7.5rem)] text-ink"
              >
                {featuredCert.name}
              </h3>
              <p className="mt-6 max-w-[18em] font-serif text-[clamp(1.75rem,1rem+2vw,2.75rem)] italic leading-[1.05] text-ink">
                Where AWS Community Builder meets Applied AI Engineering
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-5 border-t border-ink/40 pt-5">
                <p className="label-mono text-ink">Issued {featuredCert.issued}</p>
                <a href={featuredCert.verifyUrl} target="_blank" rel="noopener noreferrer" className={BUTTON_OUTLINE}>
                  Verify
                  <Icon name="open_in_new" />
                </a>
              </div>
            </div>
          </div>
        </div>

        {/* Other Certifications, grouped by theme: one hairline row each */}
        <div className="pb-14 md:pb-24">
          {certGroups.map((group, groupIndex) => {
            const offset = certGroups.slice(0, groupIndex).reduce((total, g) => total + g.certs.length, 0);
            return (
              <div key={group.label} className="pt-12 md:pt-16">
                <div className={`${PAGE_CONTAINER} mb-4 flex items-baseline justify-between gap-4`}>
                  <span className="label-mono text-accent">{group.label}</span>
                  <span aria-hidden="true" className="label-mono text-muted">
                    {pad(group.certs.length)}
                  </span>
                </div>

                <ul className="list-none border-t border-ink/20">
                  {group.certs.map((cert, index) => (
                    <li key={cert.name} className="border-b border-ink/20">
                      <a
                        href={cert.verifyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Verify ${cert.name} certification`}
                        className="group relative grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-5 py-4 touch-manipulation sm:px-8 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,12rem)_auto] md:gap-x-6 md:py-5 lg:px-12"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
                        />
                        <span
                          aria-hidden="true"
                          className="label-mono relative text-accent transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent"
                        >
                          {pad(offset + index + 1)}
                        </span>
                        <h4
                          className="type-display relative text-[clamp(1.375rem,1rem+1.9vw,2.75rem)] text-ink transition-[color,transform] duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:translate-x-2 group-hover:text-on-accent group-focus-visible:text-on-accent"
                          style={{ lineHeight: 0.95 }}
                        >
                          {cert.name}
                        </h4>
                        <span className="label-mono relative col-start-2 row-start-2 text-muted transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent md:col-start-3 md:row-start-1 md:text-right">
                          Issued {cert.issued}
                        </span>
                        <span className="label-mono relative col-start-3 row-start-1 inline-flex items-center gap-1.5 text-ink transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent md:col-start-4">
                          <span className="max-sm:sr-only">Verify</span>
                          <Icon
                            name="north_east"
                            className="text-xl transition-transform duration-500 group-hover:rotate-45"
                          />
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* Latest entries from Anthropic's public Claude changelog (build-time feed) */}
      <ClaudeChangelog />

      <NewsletterCTA
        source="claude"
        heading="Build with Claude, in your inbox"
        blurb="Notes on shipping agentic systems with Claude, Bedrock, and the Model Context Protocol. Practical patterns, no hype."
      />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={claudeFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004, VAL-SD-007). */}
      <FAQSection faqs={claudeFAQs} align="page" />

      <CrossLinkBand
        heading="Explore more"
        eyebrow="Keep exploring"
        links={[
          {
            to: '/aws',
            label: 'AWS Work',
            description: 'The cloud-native architecture that hosts these Claude-powered agents on Amazon Bedrock.',
          },
          {
            to: '/altivum',
            label: 'Altivum Inc.',
            description: 'The production AI systems where these Claude patterns are applied every day.',
          },
          {
            to: '/about',
            label: 'About Christian',
            description: 'How a Green Beret medic became an Anthropic Academy-certified AI builder.',
          },
        ]}
      />
    </div>
  );
};

export default Claude;
