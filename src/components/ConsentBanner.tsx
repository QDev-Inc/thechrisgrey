import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { getConsent, setConsent } from '../utils/consent';
import { isPostHogConfigured, enablePostHog, disablePostHog } from '../utils/posthog';
import { grantRumCookies, revokeRumCookies } from '../utils/rum';
import { enableSentry } from '../utils/sentry';
import { isPrerender } from '../utils/prerender';
import ViewTransitionLink from './ViewTransitionLink';
import { PAGE_CONTAINER } from './page/pageContainer';
import { isFullscreenPath } from '../routes';
import { focusRingBox, keyboardFocusedControl } from '../utils/keyboardFocus';

// Square label-mono buttons, equal in weight so declining is as easy as accepting.
const CONSENT_BUTTON =
  'label-mono min-h-11 border px-4 transition-colors duration-200 active:scale-[0.98] touch-manipulation focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2';

/**
 * Opt-in consent banner for cookie-based analytics (PostHog).
 *
 * Shows only when PostHog is configured AND the visitor hasn't chosen yet. It is
 * client-only: absent from the prerendered HTML and from the hydration render.
 * Accept initializes PostHog; Decline keeps the site cookie-free.
 *
 * Layout: a square strip flush with the bottom edge at every width, a single row
 * of copy plus two buttons (about 60px tall on a phone). While it is up it
 * publishes its height as `--consent-bottom` on <html>, which every fixed layer
 * that shares the bottom edge reads: the chat launcher and panel sit above it,
 * and /chat shortens its app shell so the composer stays clear. It also sets the
 * page's scroll-padding to that height, so a focused control is never scrolled
 * behind the strip (WCAG 2.4.11), and pads the body by it so the end of the page
 * can scroll out from under it. App-shell pages (`fullscreen` routes) get no
 * body padding: they already fit the viewport, and padding would only make the
 * whole shell scroll. The padding only guides the browser's next scroll, so a
 * control that already has the keyboard's focus where the strip comes up is
 * scrolled clear of it then (`clearFocusedControl`).
 *
 * Timing: it waits for the visitor's first scroll, or CONSENT_REVEAL_DELAY_MS,
 * whichever comes first. On a phone the hero's calls to action sit at the
 * bottom of the first screen, exactly where the strip goes, and padding cannot
 * clear something already on screen; asking once the visitor has started to
 * move (or has had several seconds with the hero) is the least intrusive time.
 * The scroll listener captures, so an inner scroller (the /chat transcript)
 * counts too. Nothing is recorded before consent either way.
 */
export const CONSENT_REVEAL_DELAY_MS = 6000;

/**
 * Scrolls the control the keyboard is on clear of the strip, when the strip
 * has come up, or grown, over it. The browser keeps a control out of the
 * scroll padding only as it focuses it, and the strip arrives after that: it
 * waits for the first scroll, which for a keyboard visitor is Tab bringing a
 * control up to the bottom edge, exactly where the strip then lands and hid
 * the control whole (WCAG 2.4.11). `nearest` moves the page by no more than
 * the padding asks, and not at all for a control the strip does not touch.
 */
function clearFocusedControl(strip: HTMLElement) {
  const control = keyboardFocusedControl();
  if (!control || strip.contains(control)) return;
  const ring = focusRingBox(control);
  const box = ring.getBoundingClientRect();
  const cover = strip.getBoundingClientRect();
  if (box.width === 0 || box.height === 0 || box.bottom <= cover.top || box.top >= cover.bottom) return;
  ring.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

const subscribeNever = () => () => {};
const isUndecided = () => !isPrerender() && isPostHogConfigured() && getConsent() === null;

const ConsentBanner = () => {
  // Hidden on the server render and while hydrating (the prerendered markup has
  // no banner), then the visitor's stored choice. isPrerender() short-circuits
  // before any localStorage access during the build crawl.
  const undecided = useSyncExternalStore(subscribeNever, isUndecided, () => false);
  const [revealed, setRevealed] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const visible = undecided && revealed && !dismissed;
  const { pathname } = useLocation();
  const padPage = !isFullscreenPath(pathname);

  useEffect(() => {
    if (!undecided || revealed) return;
    const reveal = () => setRevealed(true);
    const timer = window.setTimeout(reveal, CONSENT_REVEAL_DELAY_MS);
    const listener = { capture: true, passive: true } as const;
    document.addEventListener('scroll', reveal, listener);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('scroll', reveal, listener);
    };
  }, [undecided, revealed]);

  // Ahead of the effect that measures the strip: a focused control at the very
  // end of the page can be scrolled clear only once the body has this padding.
  useEffect(() => {
    if (!visible || !padPage) return;
    const { body } = document;
    body.style.paddingBottom = 'var(--consent-bottom)';
    return () => {
      body.style.removeProperty('padding-bottom');
    };
  }, [visible, padPage]);

  const bannerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!visible) return;
    const root = document.documentElement;
    let height = 0;
    const update = () => {
      const strip = bannerRef.current;
      const measured = strip?.getBoundingClientRect().height || 0;
      root.style.setProperty('--consent-bottom', `${measured}px`);
      // Up, or taller than it was: it may now stand over the focused control.
      if (strip && measured > height) clearFocusedControl(strip);
      height = measured;
    };
    root.style.scrollPaddingBottom = 'var(--consent-bottom)';
    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    if (bannerRef.current) observer?.observe(bannerRef.current);
    window.addEventListener('resize', update);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', update);
      root.style.removeProperty('--consent-bottom');
      root.style.removeProperty('scroll-padding-bottom');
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
    // Deletes any PostHog cookie an earlier acceptance left behind.
    disablePostHog();
    // Ensure RUM stays cookieless and purge any cookies set this session.
    revokeRumCookies();
    setDismissed(true);
  };

  return (
    <div
      ref={bannerRef}
      role="region"
      aria-label="Analytics consent"
      data-print="hide"
      className="fixed inset-x-0 bottom-0 z-[60] border-t border-ink/15 bg-surface"
    >
      <div className={`${PAGE_CONTAINER} flex items-center gap-3 py-2 sm:gap-6`}>
        <p className="min-w-0 flex-1 text-muted text-[13px] leading-[1.35]">
          Allow optional analytics?{' '}
          <span className="hidden sm:inline">Messages and form fields are never recorded. </span>
          <ViewTransitionLink to="/privacy" className="text-accent underline hover:text-ink">
            Privacy policy
          </ViewTransitionLink>
        </p>
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={accept}
            className={`${CONSENT_BUTTON} border-accent bg-accent text-on-accent hover:border-ink hover:bg-ink hover:text-canvas`}
          >
            Accept
          </button>
          <button
            type="button"
            onClick={decline}
            className={`${CONSENT_BUTTON} border-ink/25 text-ink hover:border-ink`}
          >
            Decline
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConsentBanner;
