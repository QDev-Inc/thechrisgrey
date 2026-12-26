import { useRef, type ReactNode } from 'react';
import { SEO } from '../components/SEO';
import { typography } from '../utils/typography';
import ViewTransitionLink from '../components/ViewTransitionLink';
import builderQR from '../assets/builder-qr.png';
import { buildProfilePageSchema, linksFAQs } from '../utils/schemas';
import { ogImageForUrl } from '../utils/ogCards';
import { SOCIAL_LINKS } from '../constants/links';
import SocialIcon from '../components/SocialIcon';
import NewsletterForm from '../components/NewsletterForm';
import { PageHero, BUTTON_SOLID, BUTTON_OUTLINE } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import FAQSection from '../components/aeo/FAQSection';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { CONTACT_FORM_HREF } from '../data/contactIntents';
import { slugify } from '../utils/slugify';
import Icon from '../components/icons/Icon';
import { useLauncherClearance } from '../components/chat/launcherClearance';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Links', url: 'https://thechrisgrey.com/links' },
];

interface SocialLink {
  name: string;
  handle: string;
  url: string;
  icon: ReactNode;
}

const number = (index: number) => String(index + 1).padStart(2, '0');

/**
 * Shared hover flood: the row fills with the accent colour from the bottom
 * edge, on hover and while the row's link has keyboard focus. It sits under
 * the row's content (-z-10 in the row's isolated stacking context), so the
 * content needs no positioning to paint above it: a positioned box between the
 * title's stretched link and the row would become the box the link covers.
 */
const ROW_FLOOD =
  'absolute inset-0 -z-10 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-has-focus-visible:scale-y-100';
const ROW_TEXT_FLIP =
  'transition-colors duration-300 group-hover:text-on-accent group-has-focus-visible:text-on-accent';

/**
 * A numbered list of social/contact rows. Shared by the Personal and Company
 * sections. Each row's link is its name, inside the h3 and stretched over the
 * row, so the link is named by the profile and the heading is not inside it.
 *
 * `idPrefix` namespaces each row's h3 id so the Personal and Company lists —
 * which share profile names like "Facebook", "X (Twitter)", "LinkedIn", and
 * "Email" — never produce duplicate slug-form IDs on the same page
 * (VAL-AEO-005).
 */
const SocialRows = ({ socials, idPrefix }: { socials: SocialLink[]; idPrefix: string }) => (
  <ol className="grid border-b border-ink/20 md:grid-cols-2 md:gap-x-10 lg:gap-x-16">
    {socials.map((social, index) => (
      <li key={social.name + social.handle} className="border-t border-ink/20">
        <div className="group relative isolate grid min-h-[4.5rem] grid-cols-[1.75rem_2rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-4 sm:gap-x-4 sm:px-3">
          <span aria-hidden="true" className={ROW_FLOOD} />
          <span aria-hidden="true" className={`label-mono text-accent ${ROW_TEXT_FLIP}`}>
            {number(index)}
          </span>
          <span className={`flex size-8 items-center justify-center text-ink [&_svg]:size-6 ${ROW_TEXT_FLIP}`}>
            {social.icon}
          </span>
          <div className="min-w-0">
            <h3
              id={`${idPrefix}${slugify(social.name)}`}
              className={`type-display text-[clamp(1.5rem,1rem+1.6vw,2.5rem)] text-ink ${ROW_TEXT_FLIP}`}
              style={{ lineHeight: 0.95 }}
            >
              <a
                href={social.url}
                target="_blank"
                rel="noopener noreferrer"
                className="stretched-link touch-manipulation"
              >
                {social.name}
              </a>
            </h3>
            <p className={`label-mono mt-1.5 truncate normal-case tracking-[0.04em] text-muted ${ROW_TEXT_FLIP}`}>
              {social.handle}
            </p>
          </div>
          <Icon
            name="north_east"
            className="text-xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-has-focus-visible:text-on-accent"
          />
        </div>
      </li>
    ))}
  </ol>
);

/** Said after an outbound link's label, so a screen reader knows a new tab opens. */
const NEW_TAB_NOTICE = <span className="sr-only"> (opens in a new tab)</span>;

type StartHereEntry = { label: string; note: string } & ({ href: string } | { to: string });

/**
 * The destinations most visitors to a link-in-bio page come for, QDEV INC
 * first. They sit in the hero, right under the summary, so a phone visitor
 * arriving from a bio link has one to tap on the first screen; every one is
 * also in the full lists below.
 */
const START_HERE: StartHereEntry[] = [
  { label: 'QDEV INC', note: 'Quantum software', href: SOCIAL_LINKS.qdev },
  { label: 'LinkedIn', note: 'Christian Perez', href: SOCIAL_LINKS.linkedin },
  { label: 'The Vector Podcast', note: 'Episodes', to: '/podcast' },
  { label: 'Beyond the Assessment', note: 'The book', to: '/beyond-the-assessment' },
];

const START_HERE_ROW =
  'group flex min-h-14 items-center gap-4 py-3 text-ink transition-colors hover:text-accent touch-manipulation';

const StartHere = () => {
  // On a phone the list fills the first screen's bottom edge, where the chat
  // launcher sits; registering it makes the launcher step aside instead of
  // covering the rows' arrows (the attribute covers the launcher's first
  // measurement, before this effect runs).
  const listRef = useRef<HTMLUListElement>(null);
  useLauncherClearance(listRef);
  return (
    <div className="mt-10 md:mt-16">
      <p id="links-start-here" className="label-mono mb-3 text-muted">
        Start here
      </p>
      <ul
        ref={listRef}
        data-launcher-clearance=""
        aria-labelledby="links-start-here"
        className="grid border-t border-ink/20 sm:grid-cols-2 sm:gap-x-8 lg:grid-cols-4"
      >
        {START_HERE.map((entry) => {
          const content = (
            <>
              <span className="min-w-0 flex-1">
                <span
                  className="type-display block text-balance text-[clamp(1.5rem,1.1rem+1.4vw,2.25rem)]"
                  style={{ lineHeight: 0.95 }}
                >
                  {entry.label}
                </span>{' '}
                <span className="label-mono mt-1 block text-muted">{entry.note}</span>
              </span>
              {'href' in entry && NEW_TAB_NOTICE}
              <Icon
                name={'href' in entry ? 'north_east' : 'arrow_forward'}
                className="text-xl transition-transform duration-300 group-hover:translate-x-0.5"
              />
            </>
          );
          return (
            <li key={entry.label} className="border-b border-ink/20">
              {'href' in entry ? (
                <a href={entry.href} target="_blank" rel="noopener noreferrer" className={START_HERE_ROW}>
                  {content}
                </a>
              ) : (
                <ViewTransitionLink to={entry.to} className={START_HERE_ROW}>
                  {content}
                </ViewTransitionLink>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
};

/** Section title in the display voice, with a mono count on the right. */
const IndexHeading = ({ children, count, label }: { children: string; count: number; label: string }) => (
  <div data-print="keep-next" className="mb-8 flex flex-wrap items-end justify-between gap-x-8 gap-y-4 md:mb-12">
    <h2
      id={slugify(children)}
      className="type-display text-balance text-[clamp(2.5rem,1rem+6.5vw,7rem)] text-ink"
      style={{ lineHeight: 0.86 }}
    >
      {children}
    </h2>
    <p aria-hidden="true" className="label-mono flex items-center gap-3 pb-1 text-muted">
      <span className="h-px w-8 bg-accent" />
      {number(count - 1)} {label}
    </p>
  </div>
);

const Links = () => {
  const websites = [
    {
      name: 'QDEV INC',
      url: SOCIAL_LINKS.qdev,
      description: 'Software for quantum computing developers',
      category: 'Company',
    },
    {
      name: 'Altivum Inc.',
      url: SOCIAL_LINKS.altivum,
      description: 'Cloud-native AI integration for small businesses',
      category: 'Company',
    },
    {
      name: 'Altivum Logic',
      url: SOCIAL_LINKS.altivumLogic,
      description: 'Multicloud infrastructure & web development services',
      category: 'Product',
    },
    {
      name: 'VetROI',
      url: SOCIAL_LINKS.vetroi,
      description: 'AI-powered veteran career transition tool',
      category: 'Product',
    },
    {
      // No SOCIAL_LINKS entry for Elo \u2014 keep literal until one is added.
      name: 'Elo\u2122',
      url: 'https://elo.altivum.ai',
      description: 'Eloquence & articulation coach for career transition',
      category: 'Product',
    },
  ];

  const personalSocials: SocialLink[] = [
    {
      name: 'Claude',
      handle: 'Public artifacts · @christianperez',
      url: SOCIAL_LINKS.claudeProfile,
      icon: <Icon name="auto_awesome" className="text-2xl" />,
    },
    {
      name: 'AWS Builder',
      handle: 'AWS Community Builder Profile',
      url: SOCIAL_LINKS.awsBuilder,
      icon: <SocialIcon platform="aws" />,
    },
    { name: 'Substack', handle: '@thechrisgrey', url: SOCIAL_LINKS.substack, icon: <SocialIcon platform="substack" /> },
    { name: 'Linktree', handle: '@thechrisgrey', url: SOCIAL_LINKS.linktree, icon: <SocialIcon platform="linktree" /> },
    {
      name: 'Arizona State University',
      handle: 'ASU Search Profile',
      url: SOCIAL_LINKS.asu,
      icon: <SocialIcon platform="asu" />,
    },
    { name: 'Facebook', handle: '@thechrisgrey', url: SOCIAL_LINKS.facebook, icon: <SocialIcon platform="facebook" /> },
    {
      name: 'X (Twitter)',
      handle: '@thechrisgrey',
      url: SOCIAL_LINKS.twitter,
      icon: <SocialIcon platform="twitter" />,
    },
    {
      name: 'LinkedIn',
      handle: 'Christian Perez',
      url: SOCIAL_LINKS.linkedin,
      icon: <SocialIcon platform="linkedin" />,
    },
    { name: 'GitHub', handle: '@AltivumInc-Admin', url: SOCIAL_LINKS.github, icon: <SocialIcon platform="github" /> },
    { name: 'DEV Community', handle: '@thechrisgrey', url: SOCIAL_LINKS.devto, icon: <SocialIcon platform="devto" /> },
    {
      name: 'Email',
      handle: 'christian.perez@altivum.ai',
      url: SOCIAL_LINKS.email,
      icon: <SocialIcon platform="email" />,
    },
  ];

  const companySocials: SocialLink[] = [
    {
      name: 'Facebook',
      handle: 'Altivum Inc.',
      url: SOCIAL_LINKS.altivumFacebook,
      icon: <SocialIcon platform="facebook" />,
    },
    {
      name: 'X (Twitter)',
      handle: '@AltivumAI',
      url: SOCIAL_LINKS.altivumTwitter,
      icon: <SocialIcon platform="twitter" />,
    },
    {
      name: 'LinkedIn',
      handle: 'Altivum Inc.',
      url: SOCIAL_LINKS.altivumLinkedIn,
      icon: <SocialIcon platform="linkedin" />,
    },
    {
      name: 'YouTube',
      handle: '@AltivumPress',
      url: SOCIAL_LINKS.altivumYouTube,
      icon: <SocialIcon platform="youtube" />,
    },
    { name: 'Email', handle: 'info@altivum.ai', url: SOCIAL_LINKS.altivumEmail, icon: <SocialIcon platform="email" /> },
  ];

  const sections = [
    { title: 'Websites & Projects' },
    { title: 'Personal - Social Media' },
    { title: 'Company - Social Media' },
  ];

  return (
    <div className="min-h-screen">
      <SEO
        title="Links & Resources"
        description="Connect with Christian Perez across the web. Links to QDEV INC, Altivum Inc., The Vector Podcast, social media profiles, and featured projects."
        keywords="Christian Perez links, social media, QDEV links, Altivum links, podcast links, thechrisgrey socials"
        url="https://thechrisgrey.com/links"
        imageAlt="All of Christian Perez's links — social profiles, projects, and contact"
        breadcrumbs={breadcrumbs}
        faq={linksFAQs}
        structuredData={[
          buildProfilePageSchema({
            name: 'Christian Perez Links & Resources',
            description: 'Connect with Christian Perez across the web. All social profiles and projects in one place.',
            url: 'https://thechrisgrey.com/links',
            image: ogImageForUrl('https://thechrisgrey.com/links'),
          }),
        ]}
      />

      {/* Hero: breadcrumb trail (mirrors the BreadcrumbList JSON-LD), the giant
          title, and the direct-answer summary ahead of the first H2
          (VAL-AEO-001, VAL-AEO-002). Visitors here mostly arrive from a bio
          link on a phone, so the priority destinations (Start here) sit right
          under the summary and the three link lists follow the hero directly,
          QDEV INC first; the newsletter and AWS Builder come after them. */}
      <PageHero
        breadcrumbs={breadcrumbs}
        eyebrow="@thechrisgrey"
        title="All My Links"
        summary={AEO_SUMMARIES['/links']}
        below={
          <>
            <StartHere />
            <nav aria-label="Sections on this page" className="mt-8 border-t border-ink/20 md:mt-12">
              <ul className="grid sm:grid-cols-3">
                {sections.map((section, index) => (
                  <li
                    key={section.title}
                    className="border-b border-ink/20 sm:border-b-0 sm:border-r sm:pl-5 sm:pr-5 sm:first:pl-0 sm:last:border-r-0 sm:last:pr-0"
                  >
                    <a
                      href={`#${slugify(section.title)}`}
                      className="group label-mono flex min-h-14 items-center gap-4 py-3 text-ink transition-colors hover:text-accent touch-manipulation"
                    >
                      <span aria-hidden="true" className="text-accent">
                        {number(index)}
                      </span>
                      <span className="flex-1">{section.title}</span>
                      <Icon
                        name="arrow_forward"
                        className="rotate-90 text-base transition-transform duration-300 group-hover:translate-y-1"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </>
        }
      />

      {/* Websites: full-width numbered rows. */}
      <section className="bg-canvas pt-16 md:pt-24">
        <div data-print="keep-next" className={PAGE_CONTAINER}>
          <IndexHeading count={websites.length} label="Sites">
            Websites & Projects
          </IndexHeading>
        </div>
        <ol className="border-t border-ink/20">
          {websites.map((site, index) => (
            <li key={site.name} className="border-b border-ink/20">
              {/* The row's link is the site's name, inside the h3 and stretched over the row. */}
              <div className="group relative isolate">
                <span aria-hidden="true" className={ROW_FLOOD} />
                <div
                  data-site-row=""
                  className={`${PAGE_CONTAINER} grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-5 md:grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,19rem)_auto] md:gap-x-8 md:py-7`}
                >
                  <span
                    aria-hidden="true"
                    className={`label-mono self-start pt-[0.6em] text-accent md:self-center md:pt-0 ${ROW_TEXT_FLIP}`}
                  >
                    {number(index)}
                  </span>
                  <h3
                    id={slugify(site.name)}
                    className={`type-display text-[clamp(2.25rem,1rem+6vw,6rem)] text-ink ${ROW_TEXT_FLIP}`}
                    style={{ lineHeight: 0.9 }}
                  >
                    <a
                      href={site.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="stretched-link block touch-manipulation"
                    >
                      {/* The nudge moves the text, never the link: a transform on
                          the link or the heading would shrink the stretched link to it. */}
                      <span className="block transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] md:group-hover:translate-x-4">
                        {site.name}
                      </span>
                    </a>
                  </h3>
                  <span className="col-start-2 row-start-2 mt-3 block min-w-0 md:col-start-3 md:row-start-1 md:mt-0">
                    <span className={`label-mono block text-accent ${ROW_TEXT_FLIP}`}>{site.category}</span>
                    <span className={`mt-1.5 block text-muted ${ROW_TEXT_FLIP}`} style={typography.smallText}>
                      {site.description}
                    </span>
                    <span
                      className={`label-mono mt-1.5 block truncate normal-case tracking-[0.04em] text-ink ${ROW_TEXT_FLIP}`}
                    >
                      {site.url}
                    </span>
                  </span>
                  <Icon
                    name="north_east"
                    className="col-start-3 row-start-1 text-2xl text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-has-focus-visible:text-on-accent md:col-start-4 md:text-3xl"
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Personal social profiles */}
      <section className="band-inverse py-16 md:py-24">
        <div className={PAGE_CONTAINER}>
          <IndexHeading count={personalSocials.length} label="Profiles">
            Personal - Social Media
          </IndexHeading>
          <SocialRows socials={personalSocials} idPrefix="personal-" />
        </div>
      </section>

      {/* Company social profiles */}
      <section className="bg-canvas py-16 md:py-24">
        <div className={PAGE_CONTAINER}>
          <IndexHeading count={companySocials.length} label="Profiles">
            Company - Social Media
          </IndexHeading>
          <SocialRows socials={companySocials} idPrefix="company-" />
        </div>
      </section>

      {/* Newsletter: the page's one red moment, after the links a visitor came for. */}
      <section data-print="hide" className="band-signal relative overflow-hidden">
        <div className={`${PAGE_CONTAINER} grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:items-end`}>
          <div className="lg:col-span-7">
            <p className="label-mono mb-6 flex items-center gap-3 text-ink">
              <span aria-hidden="true" className="h-px w-8 bg-ink" />
              Newsletter
            </p>
            <h2
              id={slugify('The one link worth keeping')}
              className="type-display text-balance text-display-xl text-ink"
              style={{ lineHeight: 0.82 }}
            >
              The one link worth keeping
            </h2>
          </div>
          <div className="lg:col-span-5">
            <p className="mb-8 max-w-xl text-ink" style={typography.leadText}>
              Social platforms come and go. Join the newsletter and stay connected no matter where the internet moves
              next.
            </p>
            <div className="[&_form]:mx-0 [&_form]:max-w-none">
              <NewsletterForm variant="compact" source="links" />
            </div>
          </div>
        </div>
      </section>

      {/* AWS Builder, with the QR code where a photograph would sit. The code is
          for scanning from another screen, so phones (where it would be on the
          screen meant to scan it) get the View Profile button alone. */}
      <section className="bg-canvas relative overflow-hidden">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-14 py-16 md:py-24 lg:grid-cols-12 lg:items-center`}>
          <div className="lg:col-span-7">
            <p className="label-mono mb-6 flex items-center gap-3 text-accent">
              <span aria-hidden="true" className="h-px w-8 bg-accent" />
              Featured
            </p>
            <h2
              id={slugify('AWS Community Builder')}
              className="type-display text-balance text-[clamp(2.75rem,1rem+7vw,7.5rem)] text-ink"
              style={{ lineHeight: 0.84 }}
            >
              AWS Community Builder
            </h2>
            <p className="mt-8 max-w-xl text-muted" style={typography.leadText}>
              Connect with me on AWS Builder to explore my cloud architecture projects, technical insights, and
              contributions to the AWS community.
            </p>
            <a
              href={SOCIAL_LINKS.awsBuilder}
              target="_blank"
              rel="noopener noreferrer"
              className={`${BUTTON_SOLID} mt-8`}
            >
              View Profile
              <Icon name="open_in_new" className="text-base" />
            </a>
          </div>
          <figure className="relative mx-auto hidden w-full max-w-[19rem] md:block lg:col-span-4 lg:col-start-9 lg:max-w-[22rem]">
            <div aria-hidden="true" className="plus-grid absolute -bottom-10 -right-6 left-1/4 top-1/3 lg:-right-12" />
            <div aria-hidden="true" className="absolute -left-3 -top-3 size-24 bg-accent" />
            <div className="relative border border-ink bg-white p-4">
              <img
                src={builderQR}
                alt="AWS Builder Profile QR Code"
                width={512}
                height={512}
                loading="lazy"
                decoding="async"
                className="aspect-square w-full"
              />
            </div>
            <figcaption className="label-mono relative mt-4 flex justify-between bg-canvas text-muted">
              <span>Scan to connect</span>
              <span aria-hidden="true">QR</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Contact CTA */}
      <section className="band-inverse relative overflow-hidden">
        <div className={`${PAGE_CONTAINER} grid gap-10 py-16 md:py-24 lg:grid-cols-12 lg:items-end`}>
          <h2
            id={slugify('Want to Work Together?')}
            className="type-display text-balance text-[clamp(3rem,1rem+8.5vw,9.5rem)] text-ink lg:col-span-8"
            style={{ lineHeight: 0.82 }}
          >
            Want to Work Together?
          </h2>
          <div className="lg:col-span-4">
            <p className="mb-8 max-w-md text-muted" style={typography.leadText}>
              Whether you're interested in cloud services, AI integration, or veteran programs, let's connect.
            </p>
            <div className="flex flex-col gap-2.5 sm:flex-row lg:flex-col xl:flex-row">
              <ViewTransitionLink to={CONTACT_FORM_HREF} className={`${BUTTON_SOLID} justify-between`}>
                Get in Touch
                <Icon name="arrow_forward" className="text-base" />
              </ViewTransitionLink>
              <a href="tel:+16152199425" className={`${BUTTON_OUTLINE} justify-between`}>
                Call (615) 219-9425
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={linksFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004, VAL-SD-007). */}
      <FAQSection faqs={linksFAQs} className="bg-canvas" />
    </div>
  );
};

export default Links;
