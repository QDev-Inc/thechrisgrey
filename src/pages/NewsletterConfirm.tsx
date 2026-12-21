import { useLayoutEffect, useState } from 'react';
import { SEO } from '../components/SEO';
import ViewTransitionLink from '../components/ViewTransitionLink';
import { typography } from '../utils/typography';
import { withTraceId } from '../utils/traceId';
import Icon from '../components/icons/Icon';
import { BUTTON_OUTLINE, BUTTON_SOLID } from '../components/page/PagePrimitives';
import { PAGE_CONTAINER } from '../components/page/pageContainer';
import { SOCIAL_LINKS } from '../constants/links';
import { VERIFICATION_FALLBACK_EMAIL } from '../utils/verificationFallback';

export default function NewsletterConfirm() {
  // Empty for the first render: the prerendered page has no token, and the
  // visitor's hydration render has to match it. The layout effect reads the
  // token before the browser paints, then strips it from the address bar.
  const [token, setToken] = useState('');
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('Confirm that you want to receive the updates you requested.');

  useLayoutEffect(() => {
    const fromHash = window.location.hash.slice(1);
    window.history.replaceState(window.history.state, '', window.location.pathname);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the hash is browser-only input that the prerendered markup cannot contain; read once on mount.
    if (fromHash) setToken(fromHash);
  }, []);

  const confirm = async () => {
    setStatus('loading');
    try {
      const response = await fetch(
        import.meta.env.VITE_NEWSLETTER_ENDPOINT,
        withTraceId({
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ confirmationToken: token }),
          signal: AbortSignal.timeout(10000),
        }),
      );
      if (!response.ok) throw new Error('Confirmation failed');
      const result = await response.json();
      setStatus('success');
      setMessage(
        result.source === 'blueprint'
          ? "You're on the Blueprint waitlist. We'll email you when there's news."
          : 'Your subscription is confirmed. Look out for new articles in your inbox.',
      );
    } catch {
      setStatus('error');
      setMessage(
        'This link may have expired or already been used. Please request a new confirmation from the signup form.',
      );
    }
  };

  const confirmed = status === 'success';

  return (
    <section className="relative overflow-hidden border-b border-ink/15 bg-canvas pt-28 pb-16 md:pt-36 md:pb-24">
      <SEO
        title="Confirm your subscription"
        description="Confirm your newsletter or Blueprint waitlist subscription."
        url="https://thechrisgrey.com/newsletter/confirm"
        noindex
      />
      <div className={`${PAGE_CONTAINER} grid min-h-[52svh] gap-x-10 gap-y-14 lg:grid-cols-12 lg:items-end`}>
        <div className="lg:col-span-8">
          <p className="label-mono mb-6 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Newsletter
          </p>
          <h1
            className="type-display text-balance text-[clamp(3.25rem,1rem+9.5vw,10.5rem)] text-ink"
            style={{ lineHeight: 0.82 }}
          >
            {confirmed ? 'You’re confirmed' : 'Confirm your subscription'}
          </h1>
          <p className="mt-8 max-w-xl text-muted" style={typography.leadText} role="status">
            {token ? message : 'Open the confirmation link from your email to finish subscribing.'}
          </p>
          {/* Read only where scripts do not run (a fetch-based agent, a mail
              client's preview). Confirming is a POST of the token in the link's
              fragment, made by this page's script on a press, so that mail
              scanners which follow every link cannot subscribe anyone. */}
          <noscript>
            <p className="mt-6 max-w-xl text-ink" style={typography.bodyText}>
              Confirming needs a web browser with JavaScript turned on: open the link from your email there and press
              Confirm subscription. Following the link alone does not confirm, so mail scanners cannot subscribe you. If
              you cannot use a browser, email{' '}
              <a href={SOCIAL_LINKS.email} className="underline underline-offset-4">
                {VERIFICATION_FALLBACK_EMAIL}
              </a>{' '}
              and ask to be added.
            </p>
          </noscript>
          <div className="mt-8 flex flex-wrap items-center gap-2.5">
            {token && (status === 'idle' || status === 'loading') && (
              <button
                type="button"
                onClick={confirm}
                disabled={status === 'loading'}
                className={`${BUTTON_SOLID} min-h-14 justify-between gap-8 px-6 disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {status === 'loading' ? 'Confirming…' : 'Confirm subscription'}
                <Icon name="arrow_forward" className="text-base" />
              </button>
            )}
            {(status === 'success' || status === 'error' || !token) && (
              <ViewTransitionLink to="/" className={BUTTON_OUTLINE}>
                Return home
                <Icon name="arrow_forward" className="text-base" />
              </ViewTransitionLink>
            )}
          </div>
        </div>

        {/* The state of the request, as the page's graphic: a red block that
            turns to a tick once the subscription is confirmed. */}
        <div aria-hidden="true" className="relative hidden lg:col-span-3 lg:col-start-10 lg:block">
          <div className="plus-grid absolute -bottom-10 -right-10 left-1/4 top-1/3" />
          <div className="band-signal relative flex aspect-square flex-col justify-between p-6">
            <span className="label-mono text-ink">{confirmed ? 'Confirmed' : 'Pending'}</span>
            <Icon name={confirmed ? 'check' : 'mail'} className="self-end text-[7rem] text-ink" />
          </div>
        </div>
      </div>
    </section>
  );
}
