import { useState, useEffect, useId, useRef, FormEvent } from 'react';
import { typography } from '../utils/typography';
import { isValidEmail } from '../utils/validators';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { trackEvent } from '../utils/analytics';
import { createLogger } from '../utils/logger';
import { withTraceId } from '../utils/traceId';
import { getTurnstileToken, isVerificationError } from '../utils/turnstile';
import { VERIFICATION_OUTCOMES, verificationFailedText } from '../utils/verificationFallback';
import { slugify } from '../utils/slugify';
import Icon from './icons/Icon';
import VerificationFailedMessage from './VerificationFailedMessage';
import { LAUNCHER_CLEARANCE_ATTRIBUTE, useLauncherClearance } from './chat/launcherClearance';

const log = createLogger('NewsletterForm');

/**
 * The address field, in role tokens so it holds AA in every band the form is
 * mounted on (the red ending bands, the ink chat card, the paper or ink
 * /contact dialog). A tint of `ink` lightened the red band's field until white
 * text measured 4.39:1; the band's own `surface` darkens it instead (5.79:1
 * for the text, 5.48:1 for the placeholder in `muted`). The border carries the
 * field's edge at 3:1 or more against the band, since the fill barely differs
 * from it. Keyboard focus is the site-wide focus-visible outline (index.css).
 */
const EMAIL_FIELD =
  'w-full border border-ink/75 bg-surface text-ink placeholder:text-muted transition-colors duration-300 focus:border-ink disabled:cursor-not-allowed disabled:opacity-50';

interface NewsletterFormProps {
  variant?: 'full' | 'compact';
  /**
   * Which surface the form is mounted on (e.g. 'home', 'about', 'podcast').
   * Sent as a Plausible prop on the "Newsletter Subscribe" goal so signups can
   * be attributed to the page that drove them.
   */
  source?: string;
  /** Prefills the address field, e.g. with the email a visitor just used on the contact form. Nothing is sent until they press Subscribe. */
  initialEmail?: string;
  /**
   * How a successful request is confirmed. 'modal' (default) opens the "Check
   * your inbox" dialog. 'inline' replaces the compact form with that message in
   * place and moves focus to it, for a form that already sits inside a dialog,
   * where a second modal would stack over the first.
   */
  confirmation?: 'modal' | 'inline';
}

const NewsletterForm = ({
  variant = 'full',
  source,
  initialEmail = '',
  confirmation = 'modal',
}: NewsletterFormProps) => {
  // Unique per instance: a page can hold two compact forms (a chapter ending and
  // Alti's newsletter draft card), and each label must name its own field.
  const inputId = `newsletter-email-${variant}-${useId()}`;
  const [subscribeEmail, setSubscribeEmail] = useState(initialEmail);
  const [confirmedInline, setConfirmedInline] = useState(false);
  const inlineConfirmationRef = useRef<HTMLParagraphElement>(null);
  const [subscribeStatus, setSubscribeStatus] = useState<{
    // 'verification': Turnstile could not verify this browser; the alert shows
    // the email and /llms.txt as links (message holds the same words as text).
    type: 'idle' | 'loading' | 'success' | 'error' | 'verification';
    message: string;
  }>({ type: 'idle', message: '' });
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const { containerRef: modalRef, handleKeyDown: handleModalKeyDown } = useFocusTrap(showSuccessModal);
  // On a phone the field and Subscribe span the screen, so they pass under the
  // chat launcher's corner as the page scrolls (on wide screens the button
  // alone, where the row runs to the right edge): the launcher steps aside for
  // the form, and only the form. The attribute covers the launcher's first
  // measurement, before the effect runs. Not with inline confirmation, which
  // means the form sits in a dialog that already covers the launcher.
  const formRef = useRef<HTMLFormElement>(null);
  useLauncherClearance(formRef);
  const launcherClearance =
    confirmation === 'inline' ? undefined : { ref: formRef, [LAUNCHER_CLEARANCE_ATTRIBUTE]: '' };

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && showSuccessModal) {
        setShowSuccessModal(false);
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [showSuccessModal]);

  // The form (and the focused Subscribe button) is gone once the inline
  // confirmation replaces it; put focus on the message so it is read out and
  // stays inside whatever dialog holds the form.
  useEffect(() => {
    if (confirmedInline) inlineConfirmationRef.current?.focus();
  }, [confirmedInline]);

  const handleSubscribe = async (e: FormEvent) => {
    e.preventDefault();

    if (!isValidEmail(subscribeEmail)) {
      setSubscribeStatus({ type: 'error', message: 'Please enter a valid email address' });
      return;
    }

    setSubscribeStatus({ type: 'loading', message: 'Subscribing...' });

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    try {
      const turnstileToken = await getTurnstileToken('newsletter');
      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 10_000);
      const response = await fetch(
        import.meta.env.VITE_NEWSLETTER_ENDPOINT,
        withTraceId({
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            email: subscribeEmail.trim(),
            turnstileToken,
          }),
          signal: controller.signal,
        }),
      );

      await response.json();

      if (response.ok) {
        setSubscribeEmail('');
        setSubscribeStatus({ type: 'idle', message: '' });
        if (confirmation === 'inline') setConfirmedInline(true);
        else setShowSuccessModal(true);
        trackEvent('Newsletter Confirmation Requested', source ? { source } : undefined);
      } else if (response.status === 429) {
        setSubscribeStatus({
          type: 'error',
          message: 'Too many subscription attempts. Please try again later.',
        });
      } else {
        setSubscribeStatus({
          type: 'error',
          message: 'We could not send your confirmation. Please try again later.',
        });
      }
    } catch (error) {
      log.error('subscribe_failed', { error: error instanceof Error ? error.message : String(error) });
      if (isVerificationError(error)) {
        setSubscribeStatus({ type: 'verification', message: verificationFailedText(VERIFICATION_OUTCOMES.newsletter) });
      } else if (error instanceof Error && error.name === 'AbortError') {
        setSubscribeStatus({
          type: 'error',
          message: 'Request timed out. Please try again.',
        });
      } else {
        setSubscribeStatus({
          type: 'error',
          message: 'Network error. Please check your connection and try again.',
        });
      }
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  };

  return (
    <>
      {variant === 'full' ? (
        <section data-print="hide" className="band-signal">
          <div className="grid gap-10 px-5 py-16 sm:px-8 md:py-24 lg:grid-cols-12 lg:items-end lg:px-12">
            <div className="lg:col-span-7">
              <p className="label-mono mb-6 flex items-center gap-3 text-ink">
                <span aria-hidden="true" className="h-px w-8 bg-ink" />
                Newsletter
              </p>
              <h2
                id={slugify('Stay Informed')}
                className="type-display text-[clamp(3.5rem,11.5vw,11rem)] text-ink"
                style={{ lineHeight: 0.8 }}
              >
                Stay <span className="block">Informed</span>
              </h2>
            </div>
            <div className="lg:col-span-5">
              <p className="mb-8 max-w-xl text-ink" style={typography.leadText}>
                Subscribe to receive new articles directly to your inbox. No spam, just valuable insights on leadership,
                technology, and growth.
              </p>

              <form {...launcherClearance} className="mb-6 flex flex-col gap-3 sm:flex-row" onSubmit={handleSubscribe}>
                <div className="flex-1 relative group">
                  <label htmlFor={inputId} className="sr-only">
                    Email address
                  </label>
                  <input
                    id={inputId}
                    type="email"
                    name="email"
                    autoComplete="email"
                    placeholder="Enter your email address"
                    value={subscribeEmail}
                    onChange={(e) => {
                      setSubscribeEmail(e.target.value);
                      if (subscribeStatus.type === 'error' || subscribeStatus.type === 'verification') {
                        setSubscribeStatus({ type: 'idle', message: '' });
                      }
                    }}
                    required
                    disabled={subscribeStatus.type === 'loading'}
                    className={`min-h-14 px-5 ${EMAIL_FIELD}`}
                  />
                </div>
                <button
                  type="submit"
                  disabled={subscribeStatus.type === 'loading'}
                  className={`label-mono group relative min-h-14 px-8 overflow-hidden transition-colors duration-300 whitespace-nowrap ${
                    subscribeStatus.type === 'loading'
                      ? 'bg-edge/50 text-muted cursor-not-allowed'
                      : 'bg-accent text-on-accent hover:text-canvas'
                  }`}
                >
                  <span className="relative z-10">
                    {subscribeStatus.type === 'loading' ? 'Subscribing...' : 'Subscribe'}
                  </span>
                  {subscribeStatus.type !== 'loading' && (
                    <span className="absolute inset-0 bg-ink transform scale-x-0 group-hover:scale-x-100 transition-transform duration-300 origin-left"></span>
                  )}
                </button>
              </form>

              {subscribeStatus.message && (
                <div
                  className={`mb-6 p-4 transition-all duration-300 ${
                    subscribeStatus.type === 'success'
                      ? 'bg-black/25 border-l-4 border-ink text-ink'
                      : subscribeStatus.type === 'error'
                        ? 'bg-black/25 border-l-4 border-ink text-ink'
                        : 'bg-black/25 border-l-4 border-ink text-ink'
                  }`}
                  role="alert"
                >
                  {subscribeStatus.type === 'verification' ? (
                    <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.newsletter} />
                  ) : (
                    subscribeStatus.message
                  )}
                </div>
              )}

              <p className="label-mono text-muted">We respect your privacy. Unsubscribe at any time.</p>
            </div>
          </div>
        </section>
      ) : confirmedInline ? (
        <p
          ref={inlineConfirmationRef}
          tabIndex={-1}
          role="status"
          className="flex items-start gap-2.5 border-l-4 border-accent bg-surface p-4 text-ink focus:outline-hidden"
          style={typography.bodyText}
        >
          <Icon name="mark_email_read" className="mt-0.5 shrink-0 text-xl text-accent" />
          <span>Check your inbox. Open the confirmation email to finish subscribing.</span>
        </p>
      ) : (
        <div data-print="hide">
          <form
            {...launcherClearance}
            className="flex flex-col sm:flex-row gap-3 max-w-lg mx-auto"
            onSubmit={handleSubscribe}
          >
            <div className="flex-1">
              <label htmlFor={inputId} className="sr-only">
                Email address
              </label>
              <input
                id={inputId}
                type="email"
                name="email"
                autoComplete="email"
                placeholder="Enter your email address"
                value={subscribeEmail}
                onChange={(e) => {
                  setSubscribeEmail(e.target.value);
                  if (subscribeStatus.type === 'error' || subscribeStatus.type === 'verification') {
                    setSubscribeStatus({ type: 'idle', message: '' });
                  }
                }}
                required
                disabled={subscribeStatus.type === 'loading'}
                className={`min-h-12 px-4 text-base ${EMAIL_FIELD}`}
              />
            </div>
            <button
              type="submit"
              disabled={subscribeStatus.type === 'loading'}
              className={`label-mono min-h-12 px-7 transition-colors duration-300 whitespace-nowrap ${
                subscribeStatus.type === 'loading'
                  ? 'bg-edge/50 text-muted cursor-not-allowed'
                  : 'bg-accent text-on-accent hover:bg-ink hover:text-canvas'
              }`}
            >
              {subscribeStatus.type === 'loading' ? 'Subscribing...' : 'Subscribe'}
            </button>
          </form>

          {subscribeStatus.message && (
            <div
              className={`mt-4 p-3 rounded-xs text-sm max-w-lg mx-auto transition-all duration-300 ${
                subscribeStatus.type === 'error'
                  ? 'bg-black/25 border-l-4 border-ink text-ink'
                  : 'bg-black/25 border-l-4 border-ink text-ink'
              }`}
              role="alert"
            >
              {subscribeStatus.type === 'verification' ? (
                <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.newsletter} />
              ) : (
                subscribeStatus.message
              )}
            </div>
          )}
        </div>
      )}

      {/* Success Modal */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
          <div
            className="absolute inset-0 bg-black/80 backdrop-blur-xs"
            onClick={() => setShowSuccessModal(false)}
          ></div>
          <div
            ref={modalRef}
            onKeyDown={handleModalKeyDown}
            role="dialog"
            aria-modal="true"
            aria-labelledby="newsletter-modal-title"
            className="relative bg-linear-to-br from-surface to-raised max-w-md w-full p-8 border-2 border-accent/30 shadow-[0_0_60px_color-mix(in_oklab,var(--color-accent)_20%,transparent)]"
          >
            <button
              onClick={() => setShowSuccessModal(false)}
              className="absolute top-4 right-4 text-muted hover:text-ink transition-colors"
              aria-label="Close"
            >
              <Icon name="close" className="text-2xl" />
            </button>

            <div className="text-center">
              <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-accent/10 border-2 border-accent mb-6">
                <Icon name="mark_email_read" className="text-accent text-4xl" />
              </div>

              <h3 id="newsletter-modal-title" className="text-ink mb-4" style={typography.cardTitleLarge}>
                Check your inbox
              </h3>

              <p className="text-muted mb-8" style={typography.bodyText}>
                Open the confirmation email and confirm your subscription. You will only receive updates after you
                confirm. Check your spam folder if it has not arrived.
              </p>

              <button
                onClick={() => setShowSuccessModal(false)}
                className="px-8 py-3 bg-accent text-canvas font-medium uppercase tracking-wider text-sm hover:bg-ink transition-colors duration-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default NewsletterForm;
