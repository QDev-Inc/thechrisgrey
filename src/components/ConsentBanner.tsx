import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { getConsent, setConsent } from '../utils/consent';
import { isPostHogConfigured, enablePostHog } from '../utils/posthog';
import { grantRumCookies, revokeRumCookies } from '../utils/rum';
import { enableSentry } from '../utils/sentry';
import { isPrerender } from '../utils/prerender';
import ViewTransitionLink from './ViewTransitionLink';

/**
 * Opt-in consent banner for cookie-based analytics (PostHog).
 *
 * Shows only when PostHog is configured AND the visitor hasn't chosen yet. It is
 * client-only: absent from the prerendered HTML and from the hydration render,
 * then shown in the render right after. Accept initializes PostHog; Decline keeps the site cookie-free.
 * Non-modal and positioned bottom-left so it doesn't cover the chat widget. Kept to
 * a slim bar (two lines of copy plus one button row on phones, a single row from
 * `sm` up): the earlier card was 213px tall and covered a quarter of a phone screen.
 */
const subscribeNever = () => () => {};
const isUndecided = () => !isPrerender() && isPostHogConfigured() && getConsent() === null;

const ConsentBanner = () => {
  // Hidden on the server render and while hydrating (the prerendered markup has
  // no banner), then the visitor's stored choice. isPrerender() short-circuits
  // before any localStorage access during the build crawl.
  const undecided = useSyncExternalStore(subscribeNever, isUndecided, () => false);
  const [dismissed, setDismissed] = useState(false);
  const visible = undecided && !dismissed;

  const bannerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible) return;
    const update = () => {
      const offset = window.innerWidth < 640 ? (bannerRef.current?.getBoundingClientRect().height || 0) + 24 : 0;
      document.documentElement.style.setProperty('--consent-bottom', `${offset}px`);
    };
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    if (bannerRef.current) observer?.observe(bannerRef.current);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      document.documentElement.style.removeProperty('--consent-bottom');
    };
  }, [visible]);

  if (!visible) return null;

  const accept = () => {
    setConsent('granted');
    void enablePostHog();
    // RUM is already running cookieless; upgrade it to cookie-backed sessions.
    grantRumCookies();
    enableSentry();
    setDismissed(true);
  };

  const decline = () => {
    setConsent('denied');
    // Ensure RUM stays cookieless and purge any cookies set this session.
    revokeRumCookies();
    setDismissed(true);
  };

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label="Analytics consent"
      className="fixed bottom-3 left-3 right-3 sm:right-auto sm:max-w-2xl z-[60] flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-5 rounded-lg border border-accent/20 bg-surface px-4 py-3 shadow-[0_8px_40px_rgba(0,0,0,0.45)]"
    >
      <p className="text-muted text-[13px] leading-[1.45] sm:flex-1">
        Allow optional analytics? Messages and form fields are never recorded.{' '}
        <ViewTransitionLink to="/privacy" className="text-accent underline hover:text-ink">
          Privacy policy
        </ViewTransitionLink>
      </p>
      <div className="flex gap-2.5 sm:shrink-0">
        <button
          type="button"
          onClick={accept}
          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-5 py-2 bg-accent text-on-accent text-sm font-medium rounded-md hover:shadow-[0_0_20px_color-mix(in_oklab,var(--color-accent)_30%,transparent)] active:scale-[0.98] transition-all duration-200 touch-manipulation focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          Accept
        </button>
        <button
          type="button"
          onClick={decline}
          className="flex-1 sm:flex-none min-h-[44px] sm:min-h-[40px] px-5 py-2 border border-ink/15 text-muted text-sm rounded-md hover:bg-ink/5 active:scale-[0.98] transition-all duration-200 touch-manipulation focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
        >
          Decline
        </button>
      </div>
    </div>
  );
};

export default ConsentBanner;
