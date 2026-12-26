import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { BUTTON_OUTLINE } from '../components/page/PagePrimitives';
import { typography } from '../utils/typography';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { buildWebPageSchema } from '../utils/schemas';
import { clearConsent, getConsent } from '../utils/consent';
import { disablePostHog, isPostHogConfigured } from '../utils/posthog';
import { revokeRumCookies } from '../utils/rum';
import { disableSentry } from '../utils/sentry';
import { isPrerender } from '../utils/prerender';
import { slugify } from '../utils/slugify';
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

const subscribeNever = () => () => {};
const hasGrantedAnalytics = () => !isPrerender() && isPostHogConfigured() && getConsent() === 'granted';

const Privacy = () => {
  const lastUpdated = 'December 17, 2026';

  // The reset control is only meaningful once the visitor has actually opted in
  // to PostHog. Absent on the server render and while hydrating (the prerendered
  // markup has no button), then the visitor's stored choice; isPrerender()
  // short-circuits before any localStorage access. Same pattern as ConsentBanner.
  const showResetPreference = useSyncExternalStore(subscribeNever, hasGrantedAnalytics, () => false);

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
        description="Privacy policy for thechrisgrey.com: what data is collected, how it is used and protected, the cookie-free analytics in use, and the choices available to you."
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
                This Privacy Policy explains how Christian Perez and Altivum Inc. ("we," "us," or "our") collect, use,
                and protect your personal information when you visit thechrisgrey.com (the "Site"). We are committed to
                protecting your privacy and being transparent about our data practices.
              </Paragraph>
            </PolicySection>

            {/* Information We Collect */}
            <PolicySection title="Information We Collect">
              <div className="space-y-10">
                <div>
                  <Subheading>Information You Provide</Subheading>
                  <BulletList>
                    <Bullet>
                      <Term>Contact Form:</Term> Name, email address, subject, and message content when you reach out to
                      us.
                    </Bullet>
                    <Bullet>
                      <Term>Newsletter:</Term> Email address if you subscribe to updates.
                    </Bullet>
                    <Bullet>
                      <Term>AI Chat:</Term> Messages you send when using the chat feature. These are processed to
                      generate responses but are not permanently stored.
                    </Bullet>
                  </BulletList>
                </div>
                <div>
                  <Subheading>Information Collected Automatically</Subheading>
                  <Paragraph>
                    When you visit the Site, we may automatically collect standard web server log information, including
                    your IP address, browser type, device information, and pages visited. This information helps us
                    understand how visitors use the Site and improve its functionality.
                  </Paragraph>
                </div>
              </div>
            </PolicySection>

            {/* How We Use Your Information */}
            <PolicySection title="How We Use Your Information">
              <BulletList>
                <Bullet>Respond to your inquiries and messages</Bullet>
                <Bullet>Send newsletter updates if you have subscribed</Bullet>
                <Bullet>Provide AI-powered chat responses about my background and work</Bullet>
                <Bullet>Improve the Site's functionality and user experience</Bullet>
                <Bullet>Protect against spam and abuse</Bullet>
              </BulletList>
            </PolicySection>

            {/* Third-Party Services */}
            <PolicySection title="Third-Party Services">
              <Paragraph className="mb-6">We use the following third-party services to operate the Site:</Paragraph>
              <BulletList>
                <Bullet>
                  <Term>Amazon Web Services (AWS):</Term> Serverless functions and AI safety checks via Amazon Bedrock.
                </Bullet>
                <Bullet>
                  <Term>Sanity.io:</Term> Content management system for blog content.
                </Bullet>
                <Bullet>
                  <Term>Cloudflare:</Term> Website hosting, DNS, bot protection, and AI processing through Workers AI.
                  Chat messages and relevant conversation context may be sent to Cloudflare to generate responses using
                  the configured model.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                These services have their own privacy policies governing how they handle data. We encourage you to
                review their policies for more information.
              </Paragraph>
            </PolicySection>

            {/* Cookies & Tracking */}
            <PolicySection title="Cookies & Tracking">
              <Paragraph className="mb-5">
                This Site uses minimal cookies necessary for basic functionality. We do not use third-party advertising
                trackers or sell your data to advertisers.
              </Paragraph>
              <Paragraph>
                Performance measurements are sent to our AWS monitoring service. They contain timing data and page
                paths, not message content. Optional error reports are sent to Sentry only with analytics consent.
                Session recording is disabled.
              </Paragraph>
              <Paragraph className="mt-5">
                With your consent, we use <Term>PostHog</Term> for product analytics that help us improve the Site.
                PostHog uses cookies and is enabled <em>only</em> if you accept it on the consent banner &mdash;
                declining disables optional analytics cookies. Form fields you enter (such as your email) are never
                recorded. You can withdraw your consent at any time.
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
                  Pending newsletter confirmations expire after 24 hours and are queued for automatic deletion.
                  Newsletter and Blueprint waitlist consent are stored separately. A confirmation link is required
                  before either subscription becomes active.
                </Bullet>
                <Bullet>
                  <Term>Contact submissions:</Term> Retained for business communication purposes.
                </Bullet>
                <Bullet>
                  <Term>Newsletter subscriptions:</Term> Retained until you unsubscribe.
                </Bullet>
                <Bullet>
                  <Term>AI chat messages:</Term> Processed in real-time and not permanently stored.
                </Bullet>
                <Bullet>
                  <Term>Server logs:</Term> Retained according to standard AWS practices.
                </Bullet>
              </BulletList>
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
                  <Term>Opt-out:</Term> Unsubscribe from marketing communications at any time.
                </Bullet>
              </BulletList>
              <Paragraph className="mt-6">
                To exercise any of these rights, please contact us using the information below.
              </Paragraph>
            </PolicySection>

            {/* Data Security */}
            <PolicySection title="Data Security">
              <Paragraph>
                We take reasonable measures to protect your personal information. The Site uses HTTPS encryption for all
                data transmission. Our infrastructure is hosted on AWS, which maintains robust security certifications
                and practices. However, no method of transmission over the internet is 100% secure, and we cannot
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
                    <a href="mailto:admin@altivum.ai" className={INLINE_LINK}>
                      admin@altivum.ai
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
