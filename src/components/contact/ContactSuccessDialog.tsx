import { useEffect } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { typography } from '../../utils/typography';
import { BUTTON_OUTLINE, EYEBROW_CLASS } from '../page/PagePrimitives';
import ViewTransitionLink from '../ViewTransitionLink';
import NewsletterForm from '../NewsletterForm';
import Icon from '../icons/Icon';
import { LATEST_EPISODE, LATEST_ESSAY } from '../../data/latestContent';

const ROW_TEXT_FLIP = 'transition-colors duration-300 group-hover:text-on-accent group-focus-visible:text-on-accent';

interface NextStepProps {
  to: string;
  kicker: string;
  title: string;
  icon: string;
}

/** One "while you wait" row: a hairline link row, like /contact's channel list. */
const NextStep = ({ to, kicker, title, icon }: NextStepProps) => (
  <li className="border-b border-ink/20">
    <ViewTransitionLink
      to={to}
      className="group relative grid min-h-16 grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-3 touch-manipulation"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 origin-bottom scale-y-0 bg-accent transition-transform duration-500 ease-[cubic-bezier(0.19,1,0.22,1)] group-hover:scale-y-100 group-focus-visible:scale-y-100"
      />
      <Icon name={icon} className={`relative text-xl text-accent ${ROW_TEXT_FLIP}`} />
      <span className="relative min-w-0">
        <span className={`label-mono block text-muted ${ROW_TEXT_FLIP}`}>{kicker}</span>
        <span className={`mt-1 line-clamp-2 text-ink ${ROW_TEXT_FLIP}`} style={typography.bodyText}>
          {title}
        </span>
      </span>
      <Icon
        name="arrow_forward"
        className="relative text-lg text-ink transition-[color,transform] duration-300 group-hover:translate-x-1 group-hover:text-on-accent group-focus-visible:text-on-accent"
      />
    </ViewTransitionLink>
  </li>
);

interface ContactSuccessDialogProps {
  /** The address the message was sent from: where the reply goes, and the newsletter prefill. */
  sentFrom: string;
  onClose: () => void;
}

/**
 * Shown after the contact form sends. It says when and where the reply will
 * arrive, then offers what to do meanwhile: the latest episode and essay (from
 * the data the build bundles) and the newsletter, prefilled with the sender's
 * address but subscribed only on an explicit press of Subscribe. Mounted only
 * while open, so the focus trap returns focus to the page when it unmounts.
 */
const ContactSuccessDialog = ({ sentFrom, onClose }: ContactSuccessDialogProps) => {
  const { containerRef, handleKeyDown } = useFocusTrap(true);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [onClose]);

  return (
    // Ends above the consent strip while it is up (--consent-bottom), so the
    // strip never covers the dialog's last action.
    <div className="fixed inset-x-0 top-0 bottom-[var(--consent-bottom,0px)] z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/80" onClick={onClose}></div>
      <div
        ref={containerRef}
        onKeyDown={handleKeyDown}
        role="dialog"
        aria-modal="true"
        aria-labelledby="contact-modal-title"
        className="relative w-full max-w-md"
      >
        <span aria-hidden="true" className="absolute -left-3 -top-3 size-20 bg-accent" />
        {/* Scrolls on its own when the next steps outgrow a short screen; the red
            block sits outside it so the scroller does not clip it. */}
        <div
          data-lenis-prevent
          className="relative max-h-[calc(100dvh-2rem-var(--consent-bottom,0px))] overflow-y-auto border border-ink/25 bg-canvas p-7 sm:p-9"
        >
          <button
            onClick={onClose}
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
            Your message is on its way. Expect a reply within 24-48 hours at{' '}
            <span className="break-all text-ink">{sentFrom}</span>.
          </p>

          {(LATEST_EPISODE || LATEST_ESSAY) && (
            <div className="mb-8">
              <p className={`${EYEBROW_CLASS} mb-3`}>While you wait</p>
              <ul className="border-t border-ink/20">
                {LATEST_EPISODE && (
                  <NextStep
                    to={LATEST_EPISODE.href}
                    kicker="Listen to the latest episode"
                    title={LATEST_EPISODE.title}
                    icon="podcasts"
                  />
                )}
                {LATEST_ESSAY && (
                  <NextStep
                    to={`/blog/${LATEST_ESSAY.slug}`}
                    kicker="Read the latest essay"
                    title={LATEST_ESSAY.title}
                    icon="article"
                  />
                )}
              </ul>
            </div>
          )}

          <div className="mb-8">
            <p className={`${EYEBROW_CLASS} mb-3`}>New essays by email · Optional</p>
            <NewsletterForm variant="compact" source="contact" initialEmail={sentFrom} confirmation="inline" />
          </div>

          <button onClick={onClose} className={BUTTON_OUTLINE}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default ContactSuccessDialog;
