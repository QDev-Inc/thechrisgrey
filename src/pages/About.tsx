import ViewTransitionLink from '../components/ViewTransitionLink';
import { SEO } from '../components/SEO';
import Icon from '../components/icons/Icon';
import { typography } from '../utils/typography';
import { aboutFAQs, buildProfilePageSchema } from '../utils/schemas';
import NextChapter from '../components/page/NextChapter';
import Credentials from '../components/Credentials';
import FAQSection from '../components/aeo/FAQSection';
import { BUTTON_OUTLINE, BUTTON_QUIET, PageHero, SectionBand } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import ChapterStory, { type StoryChapter } from '../components/about/ChapterStory';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { CONTACT_FORM_HREF } from '../data/contactIntents';
import { IMAGERY, SUPPORTING_IMAGERY } from '../data/imagery';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'About', url: 'https://thechrisgrey.com/about' },
];

/** The four facts under the hero. Each is stated in full elsewhere on the page. */
const FACTS = [
  { title: 'Founder & CEO', detail: 'QDEV INC and Altivum Inc.' },
  { title: 'Green Beret', detail: 'Special Forces Medic (18D)' },
  { title: 'Bronze Star', detail: 'Afghanistan, SFOD-A 1236' },
  { title: 'Author', detail: 'Beyond the Assessment' },
] as const;

const PROSE = 'max-w-[36em] text-ink/80';
// On the red field, reduced white (3.42:1) and the black accent (4.14:1) are
// both below 4.5:1 for body-size text, so that band uses full white.
const PROSE_ON_SIGNAL = 'max-w-[36em] text-ink';
const EYEBROW_ON_SIGNAL = 'label-mono text-ink';

/**
 * The biography, in order. Each title is a fragment id (`#boston` is the hero's
 * "Read the story" link); each marker is set large on the pinned photograph.
 *
 * Boston has no photograph until the licensed black-and-white photograph of
 * the city arrives: add it to src/data/imagery.ts (SUPPORTING_IMAGERY, with its
 * source and licence) and give the chapter a `photo`. Until then ChapterStory
 * sets the chapter's place in type where the photograph goes. No photograph of
 * Christian stands in for it: every one of them was taken as an adult, and
 * beside "Early life" it would read as a picture of his childhood.
 */
const CHAPTERS: readonly StoryChapter[] = [
  {
    title: 'Boston',
    eyebrow: 'Early life',
    marker: 'Early life',
    body: (
      <p className={PROSE} style={typography.readingText}>
        I was born in <span className="text-ink">Guatemala City</span> and came to the United States with my family when
        I was two. <span className="text-ink">Boston</span> shaped me. From enjoying Italian cuisine in the North End to
        runs along the Charles River, the city's energy became part of who I am.
      </p>
    ),
  },
  {
    title: 'Service',
    eyebrow: '2012–2022 · U.S. Army',
    marker: '2012',
    photo: SUPPORTING_IMAGERY.aboutService,
    body: (
      <p className={PROSE} style={typography.readingText}>
        In <span className="text-ink">2012</span>, I joined the Army and later earned my{' '}
        <span className="text-accent">Green Beret</span> as a Special Forces Medic (18D). I was then assigned to 1st
        Special Forces Group and soon thereafter deployed to <span className="text-ink">Afghanistan</span> with SFOD-A
        1236, where I was awarded a <span className="text-accent">Bronze Star</span>. After ten years in the Army, five
        of them in Special Forces, I received an Honorable Discharge in <span className="text-ink">2022</span>. I then
        wrote{' '}
        <ViewTransitionLink to="/beyond-the-assessment" className="text-accent italic link-underline">
          Beyond the Assessment
        </ViewTransitionLink>
        , a reflection on modern masculinity and a dedication to my son, <span className="text-ink">Elijah</span>.
      </p>
    ),
  },
  {
    title: 'Why tech',
    eyebrow: 'February 2025',
    marker: '2025',
    photo: SUPPORTING_IMAGERY.aboutWhyTech,
    body: (
      <p className={PROSE} style={typography.readingText}>
        Throughout my military career, I watched the rapid evolution of computing and artificial intelligence. In{' '}
        <span className="text-ink">February 2025</span>, I founded{' '}
        <ViewTransitionLink to="/altivum" className="text-accent link-underline">
          Altivum Inc.
        </ViewTransitionLink>
        , a public benefit corporation dedicated to engineering AI systems that{' '}
        <span className="text-ink">empower people and organizations to adapt and excel</span>. I am also the Founder
        &amp; CEO of{' '}
        <a
          href="https://quantumdev.io"
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent link-underline"
        >
          QDEV INC
        </a>
        , which builds software for quantum computing developers.
      </p>
    ),
  },
];

const About = () => {
  return (
    <div className="min-h-screen bg-canvas">
      <SEO
        title="About Christian Perez"
        description="Christian Perez: Green Beret and Special Forces Medic (18D) to Founder & CEO of QDEV INC and Altivum Inc. A journey of service, leadership, and innovation."
        keywords="Christian Perez bio, Green Beret, 18D, Special Forces Medic, Altivum founder, veteran entrepreneur, Bronze Star, 1st Special Forces Group"
        url="https://thechrisgrey.com/about"
        imageAlt="About Christian Perez — former Green Beret, Bronze Star recipient, and Founder of QDEV INC and Altivum Inc."
        type="website"
        faq={aboutFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[
          buildProfilePageSchema({
            name: 'About Christian Perez',
            description:
              'Biography of Christian Perez: From Special Forces Medic (18D) to Founder & CEO of QDEV INC and Altivum Inc.',
            url: 'https://thechrisgrey.com/about',
          }),
        ]}
      />

      {/* The flagship poster: the name at poster scale around the armchair
          portrait, the summary on a black block (PosterHero.tsx). */}
      <PageHero
        variant="poster"
        breadcrumbs={breadcrumbs}
        eyebrow="Founder · Green Beret · Builder"
        titlePrefix="About"
        title="Christian Perez"
        summary={AEO_SUMMARIES['/about']}
        poster={{ image: IMAGERY.about }}
        actions={
          <>
            <a href="#boston" className={BUTTON_OUTLINE}>
              Read the story <Icon name="expand_more" />
            </a>
            <a href="/press-kit.zip" className={BUTTON_QUIET} download>
              Download press kit
            </a>
          </>
        }
        below={
          <ul className="grid list-none grid-cols-2 md:grid-cols-4">
            {FACTS.map((fact, index) => (
              <li key={fact.title} className="border-b border-ink/20 py-5 pr-4 md:border-b-0 md:py-8">
                <span aria-hidden="true" className="label-mono block text-accent">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="type-display mt-3 block text-[clamp(1.5rem,1rem+1.6vw,2.5rem)] text-ink">
                  {fact.title}
                </span>
                <span className="label-mono mt-2 block normal-case tracking-[0.04em] text-muted">{fact.detail}</span>
              </li>
            ))}
          </ul>
        }
      />

      {/* The biography: three chapters, each with its photograph (Boston's is
          still to come), pinned beside the text on wide screens. It ends on
          the red "builder" band below. */}
      <section className="band-inverse py-14 md:py-24">
        <div className={PAGE_CONTAINER}>
          <ChapterStory chapters={CHAPTERS} />
        </div>
      </section>

      {/* Core mission, on the red field, with the page's one call to action */}
      <SectionBand tone="signal">
        <div className="grid items-start gap-8 md:grid-cols-2 md:gap-14">
          <div className="min-w-0">
            <p className={`${EYEBROW_ON_SIGNAL} mb-3`}>What drives me</p>
            <h2
              id="what-drives-me"
              className="type-display mb-6 text-balance text-[clamp(2.75rem,1.5rem+5vw,6rem)] text-ink"
            >
              At my core, I'm a{' '}
              <em className="font-serif font-normal normal-case italic tracking-normal text-accent">builder</em>.
            </h2>
            <p className={`${PROSE_ON_SIGNAL} mb-5`} style={typography.readingText}>
              I create systems that turn experience into opportunity. I work with veterans, students, and small
              businesses to help them step confidently into a rapidly changing world.
            </p>
            <p className={PROSE_ON_SIGNAL} style={typography.readingText}>
              I believe the next decade belongs to those who understand how to combine{' '}
              <span className="font-semibold">human judgment</span> with{' '}
              <span className="font-semibold">intelligent machines</span>, and my mission is to ensure the people I
              serve are among them.
            </p>
          </div>
          {/* The line is sized from the card (cqi), so its longest word,
              "collaborations.", fits the card at every width: on a phone and in
              the narrow half-width column at md. */}
          <ViewTransitionLink
            to={CONTACT_FORM_HREF}
            className="group @container flex flex-col gap-5 bg-accent p-7 text-left text-on-accent transition-colors duration-300 hover:bg-ink hover:text-canvas md:p-9"
          >
            <span className="label-mono">Connect</span>
            <span className="type-display text-balance text-[min(clamp(2rem,1.2rem+2.4vw,3.25rem),12.75cqi)]">
              Speaking, consulting, and thoughtful collaborations.
            </span>
            <span>Tell me what you have in mind.</span>
            <span className="label-mono inline-flex min-h-12 items-center gap-2.5 self-start border border-current px-5">
              Start a conversation <Icon name="north_east" />
            </span>
          </ViewTransitionLink>
        </div>
      </SectionBand>

      {/* Credentials & Recognition: visible trust signals mirroring the Person /
          Organization JSON-LD (Bronze Star, Green Beret / 18D, AWS Community
          Builder, Anthropic Academy certifications, Veteran Business of the Month). */}
      <Credentials heading="Recognition" align="page" />

      {/* Visible FAQ: mirrors the FAQPage JSON-LD emitted by <SEO faq={aboutFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={aboutFAQs} align="page" />

      {/* The ending: newsletter, then onward to the next page in the reading order. */}
      <NextChapter
        from="/about"
        newsletter={{
          source: 'about',
          heading: "Want to follow Christian's work?",
          blurb:
            'I write about building with AI, the road from the military to tech, and lessons in leadership. Get new pieces in your inbox.',
        }}
      />
    </div>
  );
};

export default About;
