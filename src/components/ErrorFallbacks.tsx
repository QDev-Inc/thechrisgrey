import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { typography } from '../utils/typography';
import Icon from './icons/Icon';

interface ErrorFallbackProps {
  onRetry?: () => void;
}

const RETRY_BUTTON =
  'label-mono inline-flex min-h-12 items-center justify-between gap-6 border border-accent bg-accent px-5 text-on-accent transition-colors duration-300 hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation';
const HOME_LINK =
  'label-mono inline-flex min-h-12 items-center justify-between gap-6 border border-ink px-5 text-ink transition-colors duration-300 hover:bg-ink hover:text-canvas active:scale-[0.98] touch-manipulation';

interface ErrorPosterProps {
  /** Icon set large in the red block beside the message. */
  icon: string;
  title: string;
  message: string;
  children: ReactNode;
  /** Outer wrapper classes: the chat fallback fills a fixed-height viewport. */
  className?: string;
}

/**
 * Shared layout for every error state: a left-aligned display headline with a
 * mono "Error" caption, the message, the recovery actions, and a red block
 * carrying the icon. Error boundaries keep plain `<Link>` (no view transition).
 */
function ErrorPoster({ icon, title, message, children, className = 'min-h-screen' }: ErrorPosterProps) {
  return (
    <div className={`flex items-center bg-canvas px-5 py-24 sm:px-8 lg:px-12 ${className}`}>
      <div className="mx-auto grid w-full max-w-[90rem] gap-x-10 gap-y-12 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <p className="label-mono mb-6 flex items-center gap-3 text-accent">
            <span aria-hidden="true" className="h-px w-8 bg-accent" />
            Error
          </p>
          <h1
            className="type-display text-balance text-[clamp(3rem,1rem+8.5vw,9rem)] text-ink"
            style={{ lineHeight: 0.84 }}
          >
            {title}
          </h1>
          <p className="mt-8 max-w-xl text-muted" style={typography.leadText}>
            {message}
          </p>
          <div className="mt-8 flex flex-col gap-2.5 sm:flex-row">{children}</div>
        </div>
        <div aria-hidden="true" className="relative hidden lg:col-span-3 lg:col-start-10 lg:block">
          <div className="plus-grid absolute -bottom-10 -right-10 left-1/4 top-1/3" />
          <div className="band-signal relative flex aspect-square flex-col justify-between p-6">
            <span className="label-mono text-ink">Something broke</span>
            <Icon name={icon} className="self-end text-[7rem] text-ink" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Error fallback for Blog listing page.
 * Shows retry option for CMS fetch failures.
 */
export function BlogErrorFallback({ onRetry }: ErrorFallbackProps) {
  return (
    <ErrorPoster
      icon="article"
      title="Unable to load blog"
      message="We couldn't load the blog posts right now. This might be a temporary issue."
    >
      <button type="button" onClick={onRetry || (() => window.location.reload())} className={RETRY_BUTTON}>
        Try Again
        <Icon name="refresh" className="text-base" />
      </button>
      <Link to="/" className={HOME_LINK}>
        Go Home
      </Link>
    </ErrorPoster>
  );
}

/**
 * Error fallback for Chat page.
 * Full-viewport design without Home button (matches Chat layout).
 */
export function ChatErrorFallback({ onRetry }: ErrorFallbackProps) {
  return (
    <ErrorPoster
      icon="chat"
      title="Chat unavailable"
      message="Something went wrong with the chat. Let's start fresh."
      className="h-screen overflow-hidden"
    >
      <button type="button" onClick={onRetry || (() => window.location.reload())} className={RETRY_BUTTON}>
        Restart Chat
        <Icon name="refresh" className="text-base" />
      </button>
    </ErrorPoster>
  );
}

/**
 * Generic error fallback for any page.
 * Accepts pageName for contextual messaging.
 */
export function GenericPageErrorFallback({
  pageName,
  onRetry,
  showHomeButton = true,
}: ErrorFallbackProps & { pageName?: string; showHomeButton?: boolean }) {
  const title = pageName ? `Unable to load ${pageName}` : 'Something went wrong';

  return (
    <ErrorPoster icon="error_outline" title={title} message="We encountered an unexpected error. Please try again.">
      <button type="button" onClick={onRetry || (() => window.location.reload())} className={RETRY_BUTTON}>
        Try Again
        <Icon name="refresh" className="text-base" />
      </button>
      {showHomeButton && (
        <Link to="/" className={HOME_LINK}>
          Go Home
        </Link>
      )}
    </ErrorPoster>
  );
}
