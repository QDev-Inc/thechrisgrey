import { useRef, useState, type FormEvent } from 'react';
import { typography } from '../../utils/typography';
import { isValidEmail } from '../../utils/validators';
import { withTraceId } from '../../utils/traceId';
import { getTurnstileToken, isVerificationError } from '../../utils/turnstile';
import Icon from '../icons/Icon';
import VerificationFailedMessage from '../VerificationFailedMessage';
import { VERIFICATION_OUTCOMES } from '../../utils/verificationFallback';
import { useLauncherClearance } from '../chat/launcherClearance';

interface WaitlistProps {
  heading?: string;
  subheading?: string;
  compact?: boolean;
}

type Status =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'success' }
  | { kind: 'error'; message: string }
  // Turnstile could not verify this browser: the alert offers the email and /llms.txt instead.
  | { kind: 'verification' };

const NEWSLETTER_ENDPOINT = import.meta.env.VITE_NEWSLETTER_ENDPOINT || '';

export function Waitlist({
  heading = 'Join the Blueprint waitlist',
  subheading = 'Get early access to Pro tier: higher limits, private blueprints, and priority generation.',
  compact = false,
}: WaitlistProps) {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  // On a phone the field and the button span the screen, under the chat
  // launcher's corner as the page scrolls: the launcher steps aside for them.
  const formRef = useRef<HTMLFormElement>(null);
  useLauncherClearance(formRef);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    if (!isValidEmail(email)) {
      setStatus({ kind: 'error', message: 'Please enter a valid email address.' });
      return;
    }

    if (!NEWSLETTER_ENDPOINT) {
      setStatus({
        kind: 'error',
        message: 'Waitlist is not configured yet. Please try again later.',
      });
      return;
    }

    setStatus({ kind: 'loading' });

    let timeoutId: number | undefined;

    try {
      const turnstileToken = await getTurnstileToken('newsletter');
      const controller = new AbortController();
      timeoutId = window.setTimeout(() => controller.abort(), 10_000);
      const response = await fetch(
        NEWSLETTER_ENDPOINT,
        withTraceId({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), source: 'blueprint', turnstileToken }),
          signal: controller.signal,
        }),
      );

      if (response.ok) {
        setEmail('');
        setStatus({ kind: 'success' });
        return;
      }

      if (response.status === 429) {
        setStatus({
          kind: 'error',
          message: 'Too many attempts. Please try again in a few minutes.',
        });
        return;
      }

      let message = 'Something went wrong. Please try again.';
      try {
        const body = (await response.json()) as { error?: string; message?: string };
        if (body?.error) message = body.error;
        else if (body?.message) message = body.message;
      } catch {
        // swallow JSON parse failure
      }
      setStatus({ kind: 'error', message });
    } catch (error) {
      if (isVerificationError(error)) {
        setStatus({ kind: 'verification' });
      } else if ((error as Error)?.name === 'AbortError') {
        setStatus({ kind: 'error', message: 'Request timed out. Please try again.' });
      } else {
        setStatus({
          kind: 'error',
          message: 'Network error. Please check your connection and try again.',
        });
      }
    } finally {
      if (timeoutId) window.clearTimeout(timeoutId);
    }
  };

  const isLoading = status.kind === 'loading';

  // No box of its own: the block takes the colours of whatever band it sits on
  // (the red call-to-action field on /blueprint, the page canvas elsewhere).
  return (
    <div className={`grid items-end gap-8 lg:grid-cols-12 ${compact ? 'lg:gap-8' : 'lg:gap-14'}`}>
      <div className="min-w-0 lg:col-span-7">
        {heading && (
          <h3
            className={`type-display text-balance text-ink ${
              compact ? 'text-[clamp(1.75rem,3vw,2.5rem)]' : 'text-[clamp(2.5rem,1rem+5.4vw,6rem)]'
            }`}
            style={{ lineHeight: 0.9 }}
          >
            {heading}
          </h3>
        )}
        {subheading && (
          <p className={`max-w-[34em] text-ink ${heading ? 'mt-5' : ''}`} style={typography.bodyText}>
            {subheading}
          </p>
        )}
      </div>

      <div className="min-w-0 lg:col-span-5">
        {status.kind === 'success' ? (
          <div
            className="flex items-start gap-3 border-t border-ink/40 pt-5 text-ink"
            style={typography.bodyText}
            role="status"
          >
            <Icon name="mark_email_read" className="mt-0.5 text-xl" aria-hidden="true" />
            <span>Check your inbox and confirm your email to join the Blueprint waitlist.</span>
          </div>
        ) : (
          <form
            ref={formRef}
            data-launcher-clearance=""
            onSubmit={handleSubmit}
            className="flex flex-col gap-2.5 sm:flex-row"
          >
            <label htmlFor="blueprint-waitlist-email" className="sr-only">
              Email address
            </label>
            <input
              id="blueprint-waitlist-email"
              type="email"
              name="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (status.kind === 'error' || status.kind === 'verification') setStatus({ kind: 'idle' });
              }}
              placeholder="you@example.com"
              disabled={isLoading}
              required
              className="min-h-12 min-w-0 flex-1 border border-ink/50 bg-transparent px-4 text-base text-ink placeholder:text-muted transition-colors focus:border-ink disabled:opacity-60"
              aria-invalid={status.kind === 'error'}
              aria-describedby={
                status.kind === 'error' || status.kind === 'verification' ? 'blueprint-waitlist-error' : undefined
              }
            />
            <button
              type="submit"
              disabled={isLoading}
              className={`label-mono inline-flex min-h-12 items-center justify-center border px-6 transition-colors touch-manipulation ${
                isLoading
                  ? 'cursor-not-allowed border-ink/40 text-ink'
                  : 'border-accent bg-accent text-on-accent hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98]'
              }`}
            >
              {isLoading && (
                <span
                  className="mr-2 size-4 animate-spin rounded-full border-2 border-ink/40 border-t-ink"
                  aria-hidden="true"
                />
              )}
              {isLoading ? 'Joining…' : 'Join waitlist'}
            </button>
          </form>
        )}

        {(status.kind === 'error' || status.kind === 'verification') && (
          <p
            id="blueprint-waitlist-error"
            className="mt-3 border-l-2 border-ink pl-3 text-ink"
            style={typography.smallText}
            role="alert"
          >
            {status.kind === 'verification' ? (
              <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.waitlist} />
            ) : (
              status.message
            )}
          </p>
        )}
      </div>
    </div>
  );
}

export default Waitlist;
