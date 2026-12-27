import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { BUTTON_OUTLINE } from '../components/page/PagePrimitives';
import { typography } from '../utils/typography';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { buildWebPageSchema } from '../utils/schemas';
import { clearConsent, getConsent, subscribeToConsent } from '../utils/consent';
import { disablePostHog, isPostHogConfigured } from '../utils/posthog';
import { revokeRumCookies } from '../utils/rum';
import { disableSentry } from '../utils/sentry';
import { isPrerender } from '../utils/prerender';
import { slugify } from '../utils/slugify';
import { SOCIAL_LINKS } from '../constants/links';
import { CONTACT_FORM_HREF } from '../data/contactIntents';
import Icon from '../components/icons/Icon';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Privacy Policy', url: 'https://thechrisgrey.com/privacy' },
];

/** Section titles, in order. The sticky index and each heading id derive from these. */
const SECTION_TITLES = [
  'Introduction',
  'Information We Collect',
  'How We Use Your Information',
  'Third-Party Services',
  'Cookies & Tracking',
  'Data Retention',
  'Your Rights',
  'Data Security',
  "Children's Privacy",
  'Changes to This Policy',
  'Contact Us',
] as const;

type SectionTitle = (typeof SECTION_TITLES)[number];

const number = (index: number) => String(index + 1).padStart(2, '0');

const PROSE = 'max-w-[42rem] text-muted';
const INLINE_LINK =
  'text-accent underline decoration-accent/40 underline-offset-4 transition-colors hover:decoration-accent';

/** One numbered section of the policy: mono number in the margin, display heading, prose. */
const PolicySection = ({ title, children }: { title: SectionTitle; children: ReactNode }) => (
  <section className="grid gap-x-6 gap-y-4 border-t border-ink/20 py-10 md:grid-cols-[3.5rem_minmax(0,1fr)] md:py-14">
    <span aria-hidden="true" className="label-mono text-accent md:pt-2">
      {number(SECTION_TITLES.indexOf(title))}
    </span>
    <div className="min-w-0">
      <h2
        id={slugify(title)}
        className="type-display mb-6 text-balance text-[clamp(2.25rem,1.4rem+3vw,4rem)] text-ink md:mb-8"
        style={{ lineHeight: 0.9 }}
      >
        {title}
      </h2>
      {children}
    </div>
  </section>
);

const Paragraph = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <p className={`${PROSE} ${className}`} style={typography.readingText}>
    {children}
  </p>
);

const BulletList = ({ children }: { children: ReactNode }) => (
  <ul className={`${PROSE} border-t border-ink/15`} style={typography.readingText}>
    {children}
  </ul>
);

const Bullet = ({ children }: { children: ReactNode }) => (
  <li className="flex items-start gap-4 border-b border-ink/15 py-3">
    <span aria-hidden="true" className="mt-[0.7em] size-1.5 shrink-0 bg-accent" />
    <span>{children}</span>
  </li>
);

const Term = ({ children }: { children: ReactNode }) => <strong className="font-semibold text-ink">{children}</strong>;

const Subheading = ({ children }: { children: string }) => (
  <h3 id={slugify(children)} className="label-mono mb-3 text-ink">
    {children}
  </h3>
);

/**
 * Highlights the section currently being read in the sticky index. Without
 * IntersectionObserver (old browsers, jsdom) the index is simply a plain list.
 */
const useActiveSection = (): string => {
  const [active, setActive] = useState(() => slugify(SECTION_TITLES[0]));

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const headings = SECTION_TITLES.map((title) => document.getElementById(slugify(title))).filter(
      (heading): heading is HTMLElement => heading !== null,
    );
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting);
        if (visible.length > 0) setActive(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -70% 0px' },
    );
    headings.forEach((heading) => observer.observe(heading));
    return () => observer.disconnect();
  }, []);

  return active;
};

const hasChosenAnalytics = () => !isPrerender() && isPostHogConfigured() && getConsent() !== null;

const Privacy = () => {
  const lastUpdated = 'December 26, 2026';

  // The reset control appears once the visitor has chosen either way, also when
  // they choose on the strip while reading this page, so a decline is as easy to
  // change as an acceptance. Absent on the server render and while hydrating (the
  // prerendered markup has no button); isPrerender() short-circuits before any
  // localStorage access.
  const showResetPreference = useSyncExternalStore(subscribeToConsent, hasChosenAnalytics, () => false);

  const resetAnalyticsPreference = () => {
    clearConsent();
    disablePostHog();
    // Return RUM to cookieless and purge its cookies; tear down Sentry.
    revokeRumCookies();
    disableSentry();
    window.location.reload();
  };

  const activeSection = useActiveSection();

  return (
    <div className="min-h-screen">
      <SEO
        title="Privacy Policy"
        description="Privacy policy for thechrisgrey.com: what is collected, who handles it, what SMEE remembers, how long it is kept, and the choices available to you."
        url="https://thechrisgrey.com/privacy"
        breadcrumbs={breadcrumbs}
        structuredData={[
          buildWebPageSchema({
            name: 'Privacy Policy - Christian Perez',
            description:
              'Privacy policy for thechrisgrey.com - how we collect, use, and protect your personal information.',
            url: 'https://thechrisgrey.com/privacy',
            breadcrumbs,
          }),
        ]}
      />

      {/* Hero. The breadcrumb trail mirrors the BreadcrumbList JSON-LD emitted
          by <SEO> above; the current page carries aria-current="page". */}
      <section
        data-nav-clear
        className="relative overflow-hidden border-b border-ink/15 bg-canvas pt-24 pb-10 md:pt-28 md:pb-16"
      >
        <div className={PAGE_CONTAINER}>
          <Breadcrumbs items={breadcrumbs} className="mb-6 md:mb-10" />
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <h1 className="type-display text-display-2xl text-ink lg:col-span-9" style={{ lineHeight: 0.82 }}>
              Privacy Policy
            </h1>
            <div className="flex items-center gap-4 lg:col-span-3 lg:justify-end lg:pb-3">
              <span aria-hidden="true" className="size-3 shrink-0 bg-accent" />
              <p className="label-mono text-muted">Last updated: {lastUpdated}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Policy Content, set as a reading page on the inverse ground */}
      <div className="band-inverse">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 pb-6 pt-10 md:pt-16 lg:grid-cols-12`}>
          {/* Sticky section index (desktop) */}
          <nav aria-label="Policy sections" className="hidden lg:col-span-3 lg:block">
            <ol className="sticky top-28 border-t border-ink/20">
              {SECTION_TITLES.map((title, index) => {
                const id = slugify(title);
                const isActive = activeSection === id;
                return (
                  <li key={id} className="border-b border-ink/20">
                    <a
                      href={`#${id}`}
                      aria-current={isActive ? 'location' : undefined}
                      className={`label-mono flex min-h-11 items-center gap-4 py-2 transition-colors duration-300 hover:text-accent touch-manipulation ${
                        isActive ? 'text-ink' : 'text-muted'
                      }`}
                    >
                      <span aria-hidden="true" className="text-accent">
                        {number(index)}
                      </span>
                      <span className="flex-1">{title}</span>
                      <span
                        aria-hidden="true"
                        className={`size-1.5 shrink-0 bg-accent transition-opacity duration-300 ${
                          isActive ? 'opacity-100' : 'opacity-0'
                        }`}
                      />
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>

          <div className="min-w-0 lg:col-span-8 lg:col-start-5">
            {/* Introduction */}
            <PolicySection title="Introduction">
              <Paragraph>
                This policy explains what Christian Perez and Altivum Inc. ("we," "us," or "our") collect when you visit
                thechrisgrey.com (the "Site"), why we collect it, which companies handle it, and how long it is kept.
              </Paragraph>
            </PolicySection>

            {/* Information We Collect */}
            <PolicySection title="Information We Collect">
              <div className="space-y-10">
                <div>
                  <Subheading>Information You Provide</Subheading>
                  <BulletList>
                    <Bullet>
                      <Term>Contact form:</Term> Your name, email address, subject, message and reason for writing. For
                      a speaking request, also the organization, date, audience size and format you give.
                    </Bullet>
                    <Bullet>
                      <Term>Newsletter and Blueprint waitlist:</Term> Your email address.
                    </Bullet>
                    <Bullet>
                      <Term>AI chat:</Term> The messages you send to SMEE, the Site's AI agent (formerly Alti), to the
                      question box on the podcast page, and to the demo on the Claude page. Messages to SMEE and the
                      podcast question box also carry the page you are on and a list of up to 20 pages from that tab:
                      the podcast page, the chat page, and any page you viewed with the chat window open.
                    </Bullet>
                  </BulletList>
                </div>
                <div>
                  <Subheading>What SMEE Remembers</Subheading>
                  <Paragraph>
                    When you tell SMEE something about yourself, it may save a short fact so it can recall it on your
                    next visit. The chat tells you when it does. Each fact is kept for 90 days and is linked to a random
                    ID that the Site stores in your browser on your first visit.
                  </Paragraph>
                  <Paragraph className="mt-5">
                    Our server refuses to save a fact that contains an email address or a phone number of 10 or more
                    digits. It cannot recognize every personal detail, so please do not tell SMEE anything sensitive.
                  </Paragraph>
                  <Paragraph className="mt-5">
                    To erase what SMEE saved, press <Term>Forget me</Term> at the top of the chat, in the same browser
                    you used before. In the small chat window and on a phone, that button is a trash can icon. The{' '}
                    <Term>Clear</Term> button only empties the conversation on your screen.{' '}
                  </Paragraph>
                  <Paragraph className="mt-5">
                    Press it before you clear your browser data. Clearing your browser data removes the random ID and
                    leaves the facts, and without the ID neither you nor we can find them. They then stay until their 90
                    days end.
                  </Paragraph>
                </div>
                <div>
                  <Subheading>Information Collected Automatically</Subheading>
                  <BulletList>
                    <Bullet>
                      <Term>Page requests:</Term> Cloudflare, which hosts the Site, receives your IP address, browser
                      type and the address of each page you open.
                    </Bullet>
                    <Bullet>
                      <Term>Speed measurements:</Term> How quickly each page loads and responds. These are sent for
                      every visitor, whatever you choose for analytics, and contain no page address and nothing that
                      identifies you.
                    </Bullet>
                    <Bullet>
                      <Term>Abuse protection:</Term> Our servers use your IP address to limit how many requests one
                      visitor can make. The counter stores it as a hash (a scrambled version). Chat logs also keep its
                      first eight characters, which can be all of a short address. When you send a form or start a chat,
                      Cloudflare Turnstile receives your IP address and checks that you are a person.
                    </Bullet>
                    <Bullet>
                      <Term>Security reports:</Term> If your browser blocks something on a page, it tells us what was
                      blocked and on which page. We keep only what was blocked.
                    </Bullet>
                  </BulletList>
                </div>
                <div>
                  <Subheading>If You Use an AI Agent</Subheading>
                  <Paragraph>
                    AI agents can read the Site and, through our MCP server, search it and ask SMEE questions. Those
                    questions are processed like chat messages, and nothing from them is saved to SMEE's memory.{' '}
                  </Paragraph>
                  <Paragraph className="mt-5">
                    If an agent uses our MCP server to send us a message or sign you up for the newsletter, we hold the
                    request for up to 24 hours and email you to confirm. Nothing is sent or subscribed until you do.
                  </Paragraph>
                </div>
              </div>
            </PolicySection>

            {/* How We Use Your Information */}
            <PolicySection title="How We Use Your Information">
              <BulletList>
                <Bullet>Reply to your messages</Bullet>
                <Bullet>Send the newsletter or waitlist news you signed up for</Bullet>
                <Bullet>Answer your questions in the AI chat</Bullet>
                <Bullet>Check how fast the Site loads and keep it working</Bullet>
                <Bullet>Learn which pages people use, if you accept analytics</Bullet>
                <Bullet>Block spam and abuse</Bullet>
              </BulletList>
            </PolicySection>

            {/* Third-Party Services */}
            <PolicySection title="Third-Party Services">
              <Paragraph className="mb-6">These companies handle data for the Site:</Paragraph>
              <BulletList>
                <Bullet>
                  <Term>Cloudflare:</Term> Hosts the Site, manages its domain, checks for bots, and runs AI models.
                </Bullet>
                <Bullet>
                  <Term>Amazon Web Services (AWS):</Term> Runs our forms, chat and speed measurements, stores what SMEE
                  remembers, and checks chat messages and replies for safety with Amazon Bedrock.
                </Bullet>
                <Bullet>
                  <Term>Resend:</Term> Delivers contact messages and confirmation emails, and holds our newsletter and
                  waitlist addresses.
                </Bullet>
                <Bullet>
                  <Term>Sanity:</Term> Supplies essays, podcast guest profiles and their images straight to your
                  browser. When SMEE or an AI agent searches the blog, the search words go to Sanity.
                </Bullet>
                <Bullet>
                  <Term>YouTube (Google):</Term> Supplies video thumbnails on the podcast page and in some essays. If
                  you play a video, Google can set its own cookies, including for advertising, whatever you chose for
                  analytics.
                </Bullet>
                <Bullet>
                  <Term>Spotify:</Term> Supplies the podcast player, only after you press the button to load it. Spotify
                  can then set its own cookies.
                </Bullet>
                <Bullet>
                  <Term>PostHog:</Term> Provides analytics, only if you accept them.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                Your browser loads essays, images and video thumbnails straight from Sanity and Google. Both receive
                your IP address and browser type when you open those pages, whatever you chose for analytics.
              </Paragraph>
              <Paragraph className="mt-5">
                {' '}
                Chat replies are written by an AI model running on Cloudflare Workers AI or Amazon Bedrock. The model
                receives your recent messages (up to 20), the list of pages described above, and any facts SMEE has
                saved about you.
              </Paragraph>
              <Paragraph className="mt-5">Each company has its own privacy policy for the data it handles.</Paragraph>
            </PolicySection>

            {/* Cookies & Tracking */}
            <PolicySection title="Cookies & Tracking">
              <Paragraph className="mb-6">
                The Site itself sets no cookies unless you accept analytics. YouTube and Spotify can set theirs if you
                play a video or load the podcast player. We run no advertising and do not sell your data. The Site does
                keep a few things in your browser's storage:
              </Paragraph>
              <BulletList>
                <Bullet>
                  <Term>SMEE's random ID:</Term> Until you press Forget me or clear the Site's data in your browser. A
                  new one is created the next time you load a page or message SMEE.
                </Bullet>
                <Bullet>
                  <Term>Your light or dark theme and your analytics choice:</Term> Until you clear the Site's data.
                </Bullet>
                <Bullet>
                  <Term>Chat conversations and the list of pages sent with them:</Term> Until you close the tab.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                If you accept analytics, <Term>PostHog</Term> records the pages you view, how long you stay on each, how
                far you scroll, and four actions: requesting the newsletter, opening the chat, sending a contact
                message, and following the book's Amazon link. It also records your browser, device, language, time
                zone, the full address of the first page you opened, and the link that brought you here, and it receives
                your IP address. It keeps a random ID in your browser's storage and in a cookie that lasts up to a year.
                It does not record what you type or replay your visit.
              </Paragraph>
              <Paragraph className="mt-5">
                If you decline, PostHog never loads. Once you have chosen, a button here lets you change your mind.
                Pressing it stops PostHog and deletes its cookie and stored data from your browser. It does not delete
                what PostHog has already received.
              </Paragraph>
              {showResetPreference && (
                <button
                  type="button"
                  onClick={resetAnalyticsPreference}
                  className={`${BUTTON_OUTLINE} mt-6 focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2`}
                >
                  <Icon name="tune" className="text-base" aria-hidden="true" />
                  Reset analytics preference
                </button>
              )}
            </PolicySection>

            {/* Data Retention */}
            <PolicySection title="Data Retention">
              <BulletList>
                <Bullet>
                  <Term>Contact messages:</Term> Delivered to us by email. Our servers keep no copy after that. Messages
                  stay in our inbox and in Resend's records, with no fixed end date.
                </Bullet>
                <Bullet>
                  <Term>Newsletter and waitlist signups:</Term> The link we email you to confirm expires after 24 hours.
                  That email stays in Resend's records even if you never confirm. Once you confirm, your address stays
                  on the list until you unsubscribe. To have it deleted as well, email us.
                </Bullet>
                <Bullet>
                  <Term>Facts SMEE remembers:</Term> 90 days from when each one is saved, or until you press Forget me.
                </Bullet>
                <Bullet>
                  <Term>Chat conversations:</Term> Not stored on our servers.
                </Bullet>
                <Bullet>
                  <Term>Server logs:</Term> 30 days. They do not contain your messages.
                </Bullet>
                <Bullet>
                  <Term>Hashed IP addresses:</Term> Used for up to about two hours, then deleted as described below.
                </Bullet>
                <Bullet>
                  <Term>Speed measurements:</Term> Up to 15 months.
                </Bullet>
                <Bullet>
                  <Term>Analytics:</Term> Held by PostHog in the United States for the period our PostHog plan sets. The
                  records carry a random ID and no name, so we usually cannot tell which ones are yours.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                Our own copies of expired signups, facts and hashed IP addresses are deleted automatically, usually
                within a few days of expiring. Backups can hold deleted facts and hashed IP addresses for up to 35 more
                days.
              </Paragraph>
            </PolicySection>

            {/* Your Rights */}
            <PolicySection title="Your Rights">
              <Paragraph className="mb-6">
                Depending on your location, you may have the following rights regarding your personal data:
              </Paragraph>
              <BulletList>
                <Bullet>
                  <Term>Access:</Term> Request a copy of the personal data we hold about you.
                </Bullet>
                <Bullet>
                  <Term>Deletion:</Term> Request that we delete your personal data.
                </Bullet>
                <Bullet>
                  <Term>Correction:</Term> Request that we correct inaccurate data.
                </Bullet>
                <Bullet>
                  <Term>Opt-out:</Term> Stop newsletter and waitlist emails at any time by emailing us.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                To use any of these rights, contact us at the address below. We cannot look up what SMEE remembers by
                name or email address, so use Forget me in the chat to erase it.
              </Paragraph>
            </PolicySection>

            {/* Data Security */}
            <PolicySection title="Data Security">
              <Paragraph>
                The Site uses HTTPS for all traffic. Its pages are hosted on Cloudflare, and our server functions and
                databases run on AWS. No way of sending data over the internet is completely secure, so we cannot
                guarantee absolute security.
              </Paragraph>
              <Paragraph className="mt-5">
                We do not sell, rent, or share your personal information with third parties for their marketing
                purposes.
              </Paragraph>
            </PolicySection>

            {/* Children's Privacy */}
            <PolicySection title="Children's Privacy">
              <Paragraph>
                This Site is not intended for children under the age of 13. We do not knowingly collect personal
                information from children under 13. If you believe we have collected information from a child under 13,
                please contact us immediately.
              </Paragraph>
            </PolicySection>

            {/* Changes to This Policy */}
            <PolicySection title="Changes to This Policy">
              <Paragraph>
                We may update this Privacy Policy from time to time. Any changes will be posted on this page with an
                updated "Last updated" date. We encourage you to review this policy periodically.
              </Paragraph>
            </PolicySection>

            {/* Contact */}
            <PolicySection title="Contact Us">
              <Paragraph>
                If you have any questions about this Privacy Policy or our data practices, please contact us at:
              </Paragraph>
              <div className="relative mt-8 max-w-[42rem]">
                <span aria-hidden="true" className="absolute -left-3 -top-3 size-16 bg-accent" />
                <div className="relative border border-ink bg-canvas p-6 sm:p-8">
                  <p className="type-display text-[clamp(2rem,1.5rem+2vw,3rem)] text-ink" style={{ lineHeight: 0.9 }}>
                    Christian Perez
                  </p>
                  <p className="mt-4 text-muted" style={typography.readingText}>
                    Email:{' '}
                    <a href={SOCIAL_LINKS.email} className={INLINE_LINK}>
                      {SOCIAL_LINKS.email.replace('mailto:', '')}
                    </a>
                  </p>
                  <p className="mt-2 text-muted" style={typography.readingText}>
                    Or use our{' '}
                    <ViewTransitionLink to={CONTACT_FORM_HREF} className={INLINE_LINK}>
                      contact form
                    </ViewTransitionLink>
                    .
                  </p>
                </div>
              </div>
            </PolicySection>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Privacy;
