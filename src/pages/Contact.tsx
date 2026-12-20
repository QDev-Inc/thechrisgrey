import { SEO } from '../components/SEO';
import { typography } from '../utils/typography';
import { isValidEmail } from '../utils/validators';
import { useState, useEffect, FormEvent } from 'react';
import { useSearchParams, useLocation, useNavigate } from 'react-router-dom';
import { contactFAQs, buildContactPageSchema } from '../utils/schemas';
import { SOCIAL_LINKS } from '../constants/links';
import { useFocusTrap } from '../hooks';
import SocialIcon from '../components/SocialIcon';
import { trackEvent } from '../utils/analytics';
import Testimonials from '../components/Testimonials';
import { createLogger } from '../utils/logger';
import { withTraceId } from '../utils/traceId';
import { getTurnstileToken } from '../utils/turnstile';
import { PageHero, PhotoFrame, BUTTON_OUTLINE, BUTTON_SOLID, EYEBROW_CLASS } from '../components/page/PagePrimitives';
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

const log = createLogger('Contact');

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Contact', url: 'https://thechrisgrey.com/contact' },
];

type FieldName = 'name' | 'email' | 'message';

const CONTACT_INTENTS = [
  { value: 'general', label: 'General inquiry' },
  { value: 'speaking', label: 'Speaking engagement' },
  { value: 'podcast', label: 'Podcast invitation' },
  { value: 'consulting', label: 'Consulting inquiry' },
  { value: 'collaboration', label: 'Collaboration' },
  { value: 'media', label: 'Media / press' },
] as const;

type ContactIntent = (typeof CONTACT_INTENTS)[number]['value'];

const isContactIntent = (value: string): value is ContactIntent =>
  CONTACT_INTENTS.some((intent) => intent.value === value);

const AUDIENCE_SIZES = ['Under 50', '50-200', '200-500', '500+'] as const;
const EVENT_FORMATS = ['Keynote', 'Panel discussion', 'Workshop', 'Podcast recording', 'Other'] as const;

const EMPTY_EVENT_DETAILS = { organization: '', eventDate: '', audienceSize: '', eventFormat: '' };

const LABEL_CLASS = 'label-mono mb-2 block text-muted';
const REQUIRED_LABEL_CLASS = 'label-mono mb-2 block text-accent';
const FIELD_CLASS =
  'w-full min-h-12 rounded-none border-b-2 border-ink/25 bg-transparent px-0 py-3 text-ink placeholder:text-muted transition-colors duration-300 focus:border-accent focus:outline-hidden';
const SELECT_CLASS = `${FIELD_CLASS} cursor-pointer appearance-none`;
const FIELD_ERROR_CLASS = 'label-mono mt-2 normal-case tracking-[0.02em] text-accent';

const ROW_TEXT_FLIP = 'transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent';

const number = (index: number) => String(index + 1).padStart(2, '0');

/** The most recent talk, whose opening slides close the Speaking & Media section. */
const RECENT_TALK = TALKS.at(0);

const SPEAKING_TOPICS = [
  { icon: 'cloud', title: 'Cloud & AI Strategy', desc: 'Enterprise transformation and emerging tech' },
  { icon: 'military_tech', title: 'Veteran Transition', desc: 'Military to civilian career success' },
  { icon: 'rocket_launch', title: 'Entrepreneurship', desc: 'Building veteran-owned businesses' },
  { icon: 'psychology', title: 'Leadership', desc: 'Special Operations lessons for business' },
];

const EVENT_TYPES = [
  'Keynote presentations',
  'Panel discussions',
  'Podcast guest appearances',
  'Corporate workshops',
  'Media interviews',
  'Veteran organization events',
];

const AVAILABILITY = [
  'Virtual consultations available',
  'Speaking engagements',
  'Podcast guest appearances',
  'Strategic consulting',
];

type ContactChannel = {
  href: string;
  external?: boolean;
  title: string;
  detail: string;
} & ({ kind: 'icon'; icon: string } | { kind: 'svg'; platform: string });

const CONTACT_CHANNELS: ContactChannel[] = [
  { kind: 'icon', icon: 'phone', href: SOCIAL_LINKS.phone, title: 'Phone', detail: '(615) 219-9425' },
  {
    kind: 'icon',
    icon: 'email',
    href: SOCIAL_LINKS.altivumEmail,
    title: 'General Inquiries',
    detail: 'info@altivum.ai',
  },
  {
    kind: 'icon',
    icon: 'business_center',
    href: SOCIAL_LINKS.altivumLogicEmail,
    title: 'Altivum Logic Services',
    detail: 'logic@altivum.ai',
  },
  {
    kind: 'icon',
    icon: 'person',
    href: SOCIAL_LINKS.email,
    title: 'Direct Email',
    detail: 'christian.perez@altivum.ai',
  },
  {
    kind: 'svg',
    platform: 'linkedin',
    href: SOCIAL_LINKS.linkedin,
    external: true,
    title: 'LinkedIn',
    detail: 'Connect professionally',
  },
  {
    kind: 'svg',
    platform: 'github',
    href: SOCIAL_LINKS.github,
    external: true,
    title: 'GitHub',
    detail: 'View open-source projects',
  },
];

const Contact = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    subject: '',
    message: '',
    website: '', // honeypot field
  });
  const [intent, setIntent] = useState<ContactIntent>('general');
  const [eventDetails, setEventDetails] = useState(EMPTY_EVENT_DETAILS);
  const [formStatus, setFormStatus] = useState<{
    type: 'idle' | 'loading' | 'error';
    message: string;
  }>({ type: 'idle', message: '' });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const { containerRef: modalRef, handleKeyDown: handleModalKeyDown } = useFocusTrap(showSuccessModal);

  // Prefill from the Alti draft_message handoff (/contact?subject=...&message=...&intent=...).
  // State is adjusted during render (not in an effect) so a repeat handoff while the page
  // is already mounted still prefills. URLSearchParams.get returns decoded values; sliced
  // to the same caps the inputs enforce.
  const draft = location.state?.draft as { subject?: string; message?: string; intent?: string } | undefined;
  const paramsKey = `${location.key}:${searchParams.toString()}`;
  const [appliedParamsKey, setAppliedParamsKey] = useState<string | null>(null);
  if (appliedParamsKey !== paramsKey) {
    setAppliedParamsKey(paramsKey);
    const subjectParam = typeof draft?.subject === 'string' ? draft.subject : searchParams.get('subject');
    const messageParam = typeof draft?.message === 'string' ? draft.message : searchParams.get('message');
    const intentParam = typeof draft?.intent === 'string' ? draft.intent : searchParams.get('intent');
    if (subjectParam || messageParam) {
      setFormData((prev) => ({
        ...prev,
        subject: subjectParam ? subjectParam.slice(0, 200) : prev.subject,
        message: messageParam ? messageParam.slice(0, 5000) : prev.message,
      }));
    }
    if (intentParam && isContactIntent(intentParam)) {
      setIntent(intentParam);
    }
  }

  useEffect(() => {
    if (location.search.includes('subject=') || location.search.includes('message=')) {
      navigate('/contact', { replace: true, state: location.state });
    }
  }, [location.search, location.state, navigate]);

  // Dirty-form detection
  const isDirty = !!(
    formData.name.trim() ||
    formData.email.trim() ||
    formData.subject.trim() ||
    formData.message.trim() ||
    Object.values(eventDetails).some((value) => value.trim())
  );

  // Browser beforeunload guard for tab close/refresh
  useEffect(() => {
    if (!isDirty && formStatus.type !== 'loading') return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty, formStatus.type]);

  // Keyboard escape handler for success modal
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showSuccessModal) {
        setShowSuccessModal(false);
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showSuccessModal]);

  const validateForm = (): Partial<Record<FieldName, string>> => {
    const errors: Partial<Record<FieldName, string>> = {};
    const name = formData.name.trim();
    if (name.length < 2 || name.length > 100) {
      errors.name = 'Name must be between 2 and 100 characters';
    }
    if (!isValidEmail(formData.email)) {
      errors.email = 'Please enter a valid email address';
    }
    const message = formData.message.trim();
    if (message.length < 10 || message.length > 5000) {
      errors.message = 'Message must be between 10 and 5000 characters';
    }
    return errors;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    // Client-side validation — set per-field errors and focus the first invalid field
    const errors = validateForm();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      const order: FieldName[] = ['name', 'email', 'message'];
      const firstInvalid = order.find((f) => errors[f]);
      if (firstInvalid) {
        document.getElementById(firstInvalid)?.focus();
      }
      return;
    }
    setFieldErrors({});

    setFormStatus({ type: 'loading', message: 'Sending...' });

    const intentLabel = CONTACT_INTENTS.find((option) => option.value === intent)?.label ?? intent;
    const detailLines = [
      intent !== 'general' ? `Intent: ${intentLabel}` : '',
      ...(intent === 'speaking'
        ? [
            eventDetails.organization.trim() && `Organization: ${eventDetails.organization.trim()}`,
            eventDetails.eventDate.trim() && `Event date: ${eventDetails.eventDate.trim()}`,
            eventDetails.audienceSize && `Audience size: ${eventDetails.audienceSize}`,
            eventDetails.eventFormat && `Event format: ${eventDetails.eventFormat}`,
          ]
        : []),
    ].filter(Boolean);

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const turnstileToken = await getTurnstileToken('contact');
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 10_000);
      const response = await fetch(
        import.meta.env.VITE_CONTACT_ENDPOINT,
        withTraceId({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            name: formData.name.trim(),
            email: formData.email.trim(),
            message: formData.message.trim(),
            subject: formData.subject.trim(),
            details: detailLines.join('\n'),
            website: formData.website, // honeypot
            turnstileToken,
          }),
          signal: controller.signal,
        }),
      );

      await response.json();

      if (response.ok) {
        setFormData({ name: '', email: '', subject: '', message: '', website: '' });
        setEventDetails(EMPTY_EVENT_DETAILS);
        setFormStatus({ type: 'idle', message: '' });
        setShowSuccessModal(true);
        trackEvent('Contact Submit');
      } else if (response.status === 429) {
        setFormStatus({
          type: 'error',
          message: 'Too many requests. Please try again in a few minutes.',
        });
      } else {
        setFormStatus({
          type: 'error',
          message:
            response.status === 400
              ? 'Please check your contact details and message length.'
              : 'Your message could not be sent. Please try again later or use the email link below.',
        });
      }
    } catch (error) {
      log.error('send_failed', { error: error instanceof Error ? error.message : String(error) });
      if (error instanceof Error && error.name === 'AbortError') {
        setFormStatus({
          type: 'error',
          message: 'Request timed out. Please try again.',
        });
      } else {
        setFormStatus({
          type: 'error',
          message: 'Network error. Please check your connection and try again.',
        });
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };

  const handleEventDetailChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setEventDetails((prev) => ({ ...prev, [name]: value }));
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear this field's validation error as the user corrects it
    if (fieldErrors[name as FieldName]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[name as FieldName];
        return next;
      });
    }
  };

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
          <div className="lg:col-span-7">
            <p aria-hidden="true" className="label-mono mb-5 flex items-center gap-3 text-accent">
              <span className="h-px w-8 bg-accent" />
              01
            </p>
            <h2
              id={slugify('Send a Message')}
              className="type-display mb-10 text-[clamp(2.75rem,1rem+7vw,7rem)] text-ink md:mb-14"
              style={{ lineHeight: 0.84 }}
            >
              Send a Message
            </h2>
            <form className="space-y-8" onSubmit={handleSubmit} noValidate>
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
                      maxLength={200}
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
                    value={formData.name}
                    onChange={handleChange}
                    required
                    minLength={2}
                    maxLength={100}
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
                    value={formData.email}
                    onChange={handleChange}
                    required
                    maxLength={255}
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
                  maxLength={200}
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
                  minLength={10}
                  maxLength={5000}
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
                    formStatus.type === 'error' ? 'text-ink' : 'text-muted'
                  }`}
                  style={typography.bodyText}
                  role="alert"
                >
                  {formStatus.message}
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

            {/* Contact channels: numbered hairline rows */}
            <ol className="border-t border-ink/20">
              {CONTACT_CHANNELS.map((channel, index) => (
                <li key={channel.title} className="border-b border-ink/20">
                  <a
                    href={channel.href}
                    {...(channel.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                    className="group relative grid min-h-[4.5rem] grid-cols-[1.75rem_1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-3.5 touch-manipulation"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
                    />
                    <span aria-hidden="true" className={`label-mono relative text-accent ${ROW_TEXT_FLIP}`}>
                      {number(index)}
                    </span>
                    <span
                      className={`relative flex size-7 items-center justify-center text-ink [&_svg]:size-5 ${ROW_TEXT_FLIP}`}
                    >
                      {channel.kind === 'icon' ? (
                        <Icon name={channel.icon} className="text-xl" />
                      ) : (
                        <SocialIcon platform={channel.platform} />
                      )}
                    </span>
                    <span className="relative min-w-0">
                      <h3
                        id={slugify(channel.title)}
                        className={`type-display text-[1.375rem] text-ink ${ROW_TEXT_FLIP}`}
                        style={{ lineHeight: 1 }}
                      >
                        {channel.title}
                      </h3>
                      <p
                        className={`label-mono mt-1 truncate normal-case tracking-[0.04em] text-muted ${ROW_TEXT_FLIP}`}
                      >
                        {channel.detail}
                      </p>
                    </span>
                    <Icon
                      name="north_east"
                      className="relative text-lg text-ink transition-[color,transform] duration-500 group-hover:rotate-45 group-hover:text-on-accent group-focus-visible:text-on-accent"
                    />
                  </a>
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
          <div className="mb-10 grid gap-6 md:mb-14 lg:grid-cols-12 lg:items-end">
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
              <div className="mb-6 flex flex-wrap items-end justify-between gap-x-8 gap-y-5 md:mb-8">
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

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="absolute inset-0 bg-black/80" onClick={() => setShowSuccessModal(false)}></div>
          <div
            ref={modalRef}
            onKeyDown={handleModalKeyDown}
            role="dialog"
            aria-modal="true"
            aria-labelledby="contact-modal-title"
            className="relative w-full max-w-md border border-ink/25 bg-canvas p-7 sm:p-9"
          >
            <span aria-hidden="true" className="absolute -left-3 -top-3 -z-10 size-20 bg-accent" />
            <button
              onClick={() => setShowSuccessModal(false)}
              className="absolute right-2 top-2 inline-flex size-11 items-center justify-center text-muted transition-colors hover:text-ink touch-manipulation"
              aria-label="Close"
            >
              <Icon name="close" className="text-2xl" />
            </button>

            <p aria-hidden="true" className="label-mono mb-5 flex items-center gap-3 text-accent">
              <Icon name="check_circle" className="text-base" />
              Sent
            </p>

            <h3
              id="contact-modal-title"
              className="type-display mb-5 text-[clamp(3rem,2rem+4vw,4.5rem)] text-ink"
              style={{ lineHeight: 0.86 }}
            >
              Thank You!
            </h3>

            <p className="mb-8 text-muted" style={typography.bodyText} role="status" aria-live="polite">
              Thanks for contacting me. I'll reach back as soon as possible.
            </p>

            <button onClick={() => setShowSuccessModal(false)} className={BUTTON_SOLID}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Leave Page Confirmation Modal */}
    </div>
  );
};

export default Contact;
