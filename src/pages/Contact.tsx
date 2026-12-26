import { useRef } from 'react';
import { SEO } from '../components/SEO';
import { typography } from '../utils/typography';
import { contactFAQs, buildContactPageSchema } from '../utils/schemas';
import SocialIcon from '../components/SocialIcon';
import Testimonials from '../components/Testimonials';
import { PageHero, PhotoFrame, BUTTON_OUTLINE, EYEBROW_CLASS } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import FAQSection from '../components/aeo/FAQSection';
import { AEO_SUMMARIES } from '../data/aeoSummaries';
import { IMAGERY, PAGE_HERO_MEDIA_SIZES } from '../data/imagery';
import { TALKS } from '../data/talks';
import { TALKS_HEADING } from '../components/aws/Talks';
import ResponsiveImage from '../components/ResponsiveImage';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { slugify } from '../utils/slugify';
import Icon from '../components/icons/Icon';
import { CONTACT_FORM_ANCHOR, CONTACT_INTENTS, type ContactIntent } from '../data/contactIntents';
import {
  AUDIENCE_SIZES,
  AVAILABILITY,
  CONTACT_CHANNELS,
  EVENT_FORMATS,
  EVENT_TYPES,
  SPEAKING_TOPICS,
} from '../data/contact';
import { CONTACT_FIELD_LIMITS, useContactForm } from '../hooks/useContactForm';
import { VERIFICATION_OUTCOMES } from '../utils/verificationFallback';
import VerificationFailedMessage from '../components/VerificationFailedMessage';
import ContactSuccessDialog from '../components/contact/ContactSuccessDialog';
import { useLauncherClearance } from '../components/chat/launcherClearance';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Contact', url: 'https://thechrisgrey.com/contact' },
];

const LABEL_CLASS = 'label-mono mb-2 block text-muted';
const REQUIRED_LABEL_CLASS = 'label-mono mb-2 block text-accent';
const FIELD_CLASS =
  'w-full min-h-12 rounded-none border-b-2 border-ink/25 bg-transparent px-0 py-3 text-ink placeholder:text-muted transition-colors duration-300 focus:border-accent focus:outline-hidden';
const SELECT_CLASS = `${FIELD_CLASS} cursor-pointer appearance-none`;
const FIELD_ERROR_CLASS = 'label-mono mt-2 normal-case tracking-[0.02em] text-accent';

const ROW_TEXT_FLIP =
  'transition-colors duration-300 group-hover:text-on-accent group-has-focus-visible:text-on-accent';

const number = (index: number) => String(index + 1).padStart(2, '0');

/** The most recent talk, whose opening slides close the Speaking & Media section. */
const RECENT_TALK = TALKS.at(0);

const Contact = () => {
  const {
    formData,
    intent,
    setIntent,
    eventDetails,
    formStatus,
    fieldErrors,
    sentFrom,
    closeSuccess,
    handleChange,
    handleEventDetailChange,
    handleSubmit,
  } = useContactForm();
  // Below lg the fields run the width of the screen, so each passes under the
  // chat launcher's corner as the form scrolls; the launcher steps aside for
  // the form (the attribute covers its first measurement, before this effect
  // runs). From lg the form's column ends left of the launcher, which stays.
  const formRef = useRef<HTMLFormElement>(null);
  useLauncherClearance(formRef);

  return (
    <div className="min-h-screen">
      <SEO
        title="Contact & Speaking"
        description="Book Christian Perez for speaking engagements, podcasts, or media interviews. Topics include cloud & AI strategy, veteran entrepreneurship, and leadership."
        keywords="contact Christian Perez, speaking engagements, keynote speaker, veteran speaker, cloud consulting, AI integration services, podcast guest, media appearances"
        url="https://thechrisgrey.com/contact"
        imageAlt="Contact Christian Perez — speaking engagements, media inquiries, and Altivum Logic consulting"
        faq={contactFAQs}
        breadcrumbs={breadcrumbs}
        structuredData={[buildContactPageSchema()]}
      />

      {/* Hero: breadcrumb trail (mirrors the BreadcrumbList JSON-LD), the giant
          title, and the direct-answer summary ahead of the first H2
          (VAL-AEO-001, VAL-AEO-002). */}
      <PageHero
        breadcrumbs={breadcrumbs}
        eyebrow="Contact & Speaking"
        title="Let's Connect"
        summary={AEO_SUMMARIES['/contact']}
        media={
          <PhotoFrame
            src={IMAGERY.contact.src}
            alt={IMAGERY.contact.alt}
            sizes={PAGE_HERO_MEDIA_SIZES}
            className="aspect-[4/3] md:aspect-[4/5]"
            caption="Speaking · Podcasts · Consulting"
            position={IMAGERY.contact.position}
            priority
          />
        }
      />

      {/* Contact form, on the inverse ground, with the direct channels beside it */}
      <section className="band-inverse relative overflow-hidden">
        <div className={`${PAGE_CONTAINER} grid gap-x-10 gap-y-16 py-16 md:py-24 lg:grid-cols-12`}>
          {/* Contact Form */}
          <div data-print="hide" className="lg:col-span-7">
            <p aria-hidden="true" className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span className="h-px w-8 bg-accent" />
              01
            </p>
            {/* contactHref() links land here, on the form, not on the hero. */}
            <h2
              id={CONTACT_FORM_ANCHOR}
              className="type-display mb-10 text-[clamp(2.75rem,1rem+7vw,7rem)] text-ink md:mb-14"
              style={{ lineHeight: 0.84 }}
            >
              Send a Message
            </h2>
            <form ref={formRef} data-launcher-clearance="" className="space-y-8" onSubmit={handleSubmit} noValidate>
              <div>
                <label htmlFor="intent" className={LABEL_CLASS}>
                  I'm Reaching Out About
                </label>
                <div className="relative">
                  <select
                    id="intent"
                    name="intent"
                    value={intent}
                    onChange={(e) => setIntent(e.target.value as ContactIntent)}
                    className={`${SELECT_CLASS} pr-8`}
                  >
                    {CONTACT_INTENTS.map((option) => (
                      <option key={option.value} value={option.value} className="bg-surface">
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <Icon
                    name="expand_more"
                    className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-xl text-ink"
                  />
                </div>
              </div>

              {intent === 'speaking' && (
                <fieldset className="space-y-8 border border-ink/25 p-5 sm:p-7">
                  <legend className="label-mono px-2 text-accent">Event Details</legend>
                  <div>
                    <label htmlFor="organization" className={LABEL_CLASS}>
                      Organization
                    </label>
                    <input
                      type="text"
                      id="organization"
                      name="organization"
                      value={eventDetails.organization}
                      onChange={handleEventDetailChange}
                      maxLength={CONTACT_FIELD_LIMITS.organization.max}
                      className={FIELD_CLASS}
                      placeholder="Who's hosting the event?"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                    <div>
                      <label htmlFor="eventDate" className={LABEL_CLASS}>
                        Event Date
                      </label>
                      <input
                        type="date"
                        id="eventDate"
                        name="eventDate"
                        value={eventDetails.eventDate}
                        onChange={handleEventDetailChange}
                        className={FIELD_CLASS}
                      />
                    </div>
                    <div>
                      <label htmlFor="audienceSize" className={LABEL_CLASS}>
                        Audience Size
                      </label>
                      <div className="relative">
                        <select
                          id="audienceSize"
                          name="audienceSize"
                          value={eventDetails.audienceSize}
                          onChange={handleEventDetailChange}
                          className={SELECT_CLASS}
                        >
                          <option value="" className="bg-surface">
                            Select a range
                          </option>
                          {AUDIENCE_SIZES.map((size) => (
                            <option key={size} value={size} className="bg-surface">
                              {size}
                            </option>
                          ))}
                        </select>
                        <Icon
                          name="expand_more"
                          className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-xl text-ink"
                        />
                      </div>
                    </div>
                  </div>
                  <div>
                    <label htmlFor="eventFormat" className={LABEL_CLASS}>
                      Event Format
                    </label>
                    <div className="relative">
                      <select
                        id="eventFormat"
                        name="eventFormat"
                        value={eventDetails.eventFormat}
                        onChange={handleEventDetailChange}
                        className={SELECT_CLASS}
                      >
                        <option value="" className="bg-surface">
                          Select a format
                        </option>
                        {EVENT_FORMATS.map((format) => (
                          <option key={format} value={format} className="bg-surface">
                            {format}
                          </option>
                        ))}
                      </select>
                      <Icon
                        name="expand_more"
                        className="pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 text-xl text-ink"
                      />
                    </div>
                  </div>
                </fieldset>
              )}

              <div className="grid grid-cols-1 gap-8 sm:grid-cols-2">
                <div>
                  <label htmlFor="name" className={REQUIRED_LABEL_CLASS}>
                    Name *
                  </label>
                  <input
                    type="text"
                    id="name"
                    name="name"
                    autoComplete="name"
                    value={formData.name}
                    onChange={handleChange}
                    required
                    minLength={CONTACT_FIELD_LIMITS.name.min}
                    maxLength={CONTACT_FIELD_LIMITS.name.max}
                    aria-invalid={fieldErrors.name ? true : undefined}
                    aria-describedby={fieldErrors.name ? 'name-error' : undefined}
                    className={FIELD_CLASS}
                    placeholder="Your name"
                  />
                  {fieldErrors.name && (
                    <p id="name-error" className={FIELD_ERROR_CLASS} role="alert">
                      {fieldErrors.name}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="email" className={REQUIRED_LABEL_CLASS}>
                    Email *
                  </label>
                  <input
                    type="email"
                    id="email"
                    name="email"
                    autoComplete="email"
                    value={formData.email}
                    onChange={handleChange}
                    required
                    maxLength={CONTACT_FIELD_LIMITS.email.max}
                    aria-invalid={fieldErrors.email ? true : undefined}
                    aria-describedby={fieldErrors.email ? 'email-error' : undefined}
                    className={FIELD_CLASS}
                    placeholder="your@email.com"
                  />
                  {fieldErrors.email && (
                    <p id="email-error" className={FIELD_ERROR_CLASS} role="alert">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="subject" className={LABEL_CLASS}>
                  Subject
                </label>
                <input
                  type="text"
                  id="subject"
                  name="subject"
                  value={formData.subject}
                  onChange={handleChange}
                  maxLength={CONTACT_FIELD_LIMITS.subject.max}
                  className={FIELD_CLASS}
                  placeholder="What's this about?"
                />
              </div>

              <div>
                <label htmlFor="message" className={REQUIRED_LABEL_CLASS}>
                  Message *
                </label>
                <textarea
                  id="message"
                  name="message"
                  value={formData.message}
                  onChange={handleChange}
                  required
                  minLength={CONTACT_FIELD_LIMITS.message.min}
                  maxLength={CONTACT_FIELD_LIMITS.message.max}
                  rows={6}
                  aria-invalid={fieldErrors.message ? true : undefined}
                  aria-describedby={fieldErrors.message ? 'message-error' : undefined}
                  className={`${FIELD_CLASS} resize-none`}
                  placeholder="Tell me what you're thinking..."
                ></textarea>
                {fieldErrors.message && (
                  <p id="message-error" className={FIELD_ERROR_CLASS} role="alert">
                    {fieldErrors.message}
                  </p>
                )}
              </div>

              {/* Honeypot field - hidden from users */}
              <div
                style={{ position: 'absolute', left: '-9999px', opacity: 0, pointerEvents: 'none' }}
                aria-hidden="true"
              >
                <label htmlFor="website">Website (leave blank)</label>
                <input
                  type="text"
                  id="website"
                  name="website"
                  value={formData.website}
                  onChange={handleChange}
                  tabIndex={-1}
                  autoComplete="off"
                />
              </div>

              {/* Status Message */}
              {formStatus.message && (
                <div
                  className={`border-l-4 border-accent bg-surface p-5 ${
                    formStatus.type === 'error' || formStatus.type === 'verification' ? 'text-ink' : 'text-muted'
                  }`}
                  style={typography.bodyText}
                  role="alert"
                >
                  {formStatus.type === 'verification' ? (
                    <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.contact} />
                  ) : (
                    formStatus.message
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={formStatus.type === 'loading'}
                className={`group label-mono inline-flex min-h-14 w-full items-center justify-between gap-6 border px-6 transition-colors duration-300 touch-manipulation sm:w-auto sm:min-w-[18rem] ${
                  formStatus.type === 'loading'
                    ? 'cursor-not-allowed border-ink/25 bg-raised text-muted'
                    : 'border-accent bg-accent text-on-accent hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98]'
                }`}
              >
                <span>{formStatus.type === 'loading' ? 'Sending...' : 'Send Message'}</span>
                <Icon
                  name="arrow_forward"
                  className="text-lg transition-transform duration-300 group-hover:translate-x-1"
                />
              </button>
            </form>
          </div>

          {/* Contact Information */}
          <div className="lg:col-span-4 lg:col-start-9">
            <p aria-hidden="true" className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span className="h-px w-8 bg-accent" />
              02
            </p>
            <h2
              id={slugify('Other Ways to Connect')}
              className="type-display mb-5 text-[clamp(2rem,1.4rem+2vw,3.25rem)] text-ink"
              style={{ lineHeight: 0.9 }}
            >
              Other Ways to Connect
            </h2>
            <p className="mb-8 text-muted" style={typography.bodyText}>
              Prefer a different communication method? I'm available through various channels and typically respond
              within 24-48 hours.
            </p>

            {/* Contact channels: numbered hairline rows. Each row's link is the
                channel's name, inside the h3 and stretched over the row, so the
                link is named by the channel and the heading is not inside it.
                The flood sits under the content (-z-10 in the row's isolated
                stacking context), so nothing between the link and the row is
                positioned. */}
            <ol className="border-t border-ink/20">
              {CONTACT_CHANNELS.map((channel, index) => (
                <li key={channel.title} className="border-b border-ink/20">
                  <div className="group relative isolate grid min-h-[4.5rem] grid-cols-[1.75rem_1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-3.5">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-has-focus-visible:scale-y-100"
                    />
                    <span aria-hidden="true" className={`label-mono text-accent ${ROW_TEXT_FLIP}`}>
                      {number(index)}
                    </span>
                    <span
                      className={`flex size-7 items-center justify-center text-ink [&_svg]:size-5 ${ROW_TEXT_FLIP}`}
                    >
                      {channel.kind === 'icon' ? (
                        <Icon name={channel.icon} className="text-xl" />
                      ) : (
                        <SocialIcon platform={channel.platform} />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h3
                        id={slugify(channel.title)}
                        className={`type-display text-[1.375rem] text-ink ${ROW_TEXT_FLIP}`}
                        style={{ lineHeight: 1 }}
                      >
                        <a
                          href={channel.href}
                          {...(channel.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                          className="stretched-link touch-manipulation"
                        >
                          {channel.title}
                        </a>
                      </h3>
                      <p
                        className={`label-mono mt-1 truncate normal-case tracking-[0.04em] text-muted ${ROW_TEXT_FLIP}`}
                      >
                        {channel.detail}
                      </p>
                    </div>
                    <Icon
                      name="north_east"
                      className="text-lg text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-has-focus-visible:text-on-accent"
                    />
                  </div>
                </li>
              ))}
            </ol>

            {/* Location & Availability */}
            <div className="mt-12">
              <h3 id={slugify('Availability')} className="label-mono mb-4 text-accent">
                Availability
              </h3>
              <ul className="border-t border-ink/20">
                {AVAILABILITY.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-3 border-b border-ink/20 py-3 text-ink"
                    style={typography.bodyText}
                  >
                    <span aria-hidden="true" className="size-1.5 shrink-0 bg-accent" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* Speaking & Media Section */}
      <section className="relative overflow-hidden bg-canvas">
        <div className={`${PAGE_CONTAINER} py-16 md:py-24`}>
          <div data-print="keep-next" className="mb-10 grid gap-6 md:mb-14 lg:grid-cols-12 lg:items-end">
            <h2
              id={slugify('Speaking & Media')}
              className="type-display text-[clamp(3rem,1rem+9.5vw,10rem)] text-ink lg:col-span-8"
              style={{ lineHeight: 0.82 }}
            >
              Speaking <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em>{' '}
              Media
            </h2>
            <p className="max-w-md text-muted lg:col-span-4 lg:justify-self-end" style={typography.leadText}>
              Available for keynotes, panels, podcasts, and media appearances on topics including:
            </p>
          </div>

          <div className="grid gap-x-10 gap-y-14 lg:grid-cols-12">
            {/* Speaking Topics */}
            <ol className="border-t border-ink/20 lg:col-span-7">
              {SPEAKING_TOPICS.map((topic, index) => (
                <li
                  key={topic.title}
                  className="grid grid-cols-[2.25rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b border-ink/20 py-5 md:grid-cols-[3.5rem_minmax(0,1fr)_auto] md:py-9"
                >
                  <span aria-hidden="true" className="label-mono self-start pt-[0.5em] text-accent">
                    {number(index)}
                  </span>
                  <div className="min-w-0">
                    <h3
                      id={slugify(topic.title)}
                      className="type-display text-[clamp(1.75rem,1rem+3vw,3.5rem)] text-ink"
                      style={{ lineHeight: 0.92 }}
                    >
                      {topic.title}
                    </h3>
                    <p className="label-mono mt-2 text-muted">{topic.desc}</p>
                  </div>
                  <Icon name={topic.icon} className="text-2xl text-accent md:text-3xl" />
                </li>
              ))}
            </ol>

            {/* Event Types & Press Kit */}
            <div className="lg:col-span-4 lg:col-start-9">
              <h3 id={slugify('Event Types')} className="label-mono mb-4 text-accent">
                Event Types
              </h3>
              <ul className="mb-10 border-t border-ink/20">
                {EVENT_TYPES.map((item) => (
                  <li
                    key={item}
                    className="flex items-center gap-3 border-b border-ink/20 py-3 text-ink"
                    style={typography.bodyText}
                  >
                    <span aria-hidden="true" className="size-1.5 shrink-0 bg-accent" />
                    {item}
                  </li>
                ))}
              </ul>

              {/* Press Kit Download: the page's one red block */}
              <div className="relative">
                <div
                  aria-hidden="true"
                  className="plus-grid absolute -bottom-8 -right-8 left-1/3 top-1/2 hidden md:block"
                />
                <div className="band-signal relative p-6 sm:p-8">
                  <h4
                    className="type-display mb-3 text-[clamp(2rem,1.5rem+1.5vw,2.75rem)] text-ink"
                    style={{ lineHeight: 0.9 }}
                  >
                    For Event Organizers
                  </h4>
                  <p className="mb-6 text-ink" style={typography.bodyText}>
                    Download press materials including bio and headshots for promotional use.
                  </p>
                  <a
                    href="/press-kit.zip"
                    download
                    className="group label-mono inline-flex min-h-12 w-full items-center justify-between gap-4 bg-accent px-5 text-on-accent transition-colors duration-300 hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation"
                  >
                    Download Press Kit
                    <Icon
                      name="download"
                      className="text-lg transition-transform duration-300 group-hover:translate-y-0.5"
                    />
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* On the record: the latest talk's opening slides, in their own colours. */}
          {RECENT_TALK && (
            <div className="mt-14 border-t border-ink/20 pt-8 md:mt-20 md:pt-10">
              <div
                data-print="keep-next"
                className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 md:mb-8"
              >
                <div className="min-w-0">
                  <p className={`${EYEBROW_CLASS} mb-3`}>
                    Recent talk · {RECENT_TALK.audience} · {RECENT_TALK.year}
                  </p>
                  <h3
                    id={slugify(RECENT_TALK.title)}
                    className="type-display text-[clamp(1.75rem,1rem+3vw,3.5rem)] text-ink"
                    style={{ lineHeight: 0.92 }}
                  >
                    {RECENT_TALK.title}
                  </h3>
                </div>
                <ViewTransitionLink to={`/aws#${slugify(TALKS_HEADING)}`} className={BUTTON_OUTLINE}>
                  See the deck
                  <Icon name="arrow_forward" />
                </ViewTransitionLink>
              </div>
              <ul className="grid list-none grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
                {[RECENT_TALK.cover, ...RECENT_TALK.slides].slice(0, 4).map((slide) => (
                  <li key={slide.src.fallback.src} className="overflow-hidden border border-ink/20 bg-black">
                    <ResponsiveImage
                      src={slide.src}
                      alt={slide.alt}
                      sizes="(min-width: 90rem) 327px, (min-width: 48rem) calc(25vw - 25px), calc(50vw - 24px)"
                      className="block h-auto w-full"
                    />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Social proof for speaking/consulting (renders only once real testimonials exist) */}
      <Testimonials eyebrow="Trusted by" heading="What clients and partners say" />

      {/* Visible FAQ — mirrors the FAQPage JSON-LD emitted by <SEO faq={contactFAQs}>
          so the DOM text and structured data agree (VAL-AEO-004). */}
      <FAQSection faqs={contactFAQs} className="bg-canvas" />

      {sentFrom !== null && <ContactSuccessDialog sentFrom={sentFrom} onClose={closeSuccess} />}

      {/* Leave Page Confirmation Modal */}
    </div>
  );
};

export default Contact;
