import { Link } from 'react-router-dom';
import { typography } from '../utils/typography';
import Icon from './icons/Icon';

interface ErrorFallbackProps {
  onRetry?: () => void;
}

/**
 * Error fallback for Blog listing page.
 * Shows retry option for CMS fetch failures.
 */
export function BlogErrorFallback({ onRetry }: ErrorFallbackProps) {
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-accent/10 border-2 border-accent mb-8">
          <Icon name="article" className="text-accent text-4xl" />
        </div>

        <h1 className="text-ink mb-4" style={typography.sectionHeader}>
          Unable to load blog
        </h1>

        <p className="text-muted mb-8" style={typography.bodyText}>
          We couldn't load the blog posts right now. This might be a temporary issue.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={onRetry || (() => window.location.reload())}
            className="px-6 py-3 bg-accent text-canvas font-medium uppercase tracking-wider text-sm hover:bg-ink transition-colors duration-300"
          >
            Try Again
          </button>
          <Link
            to="/"
            className="px-6 py-3 border border-accent text-accent font-medium uppercase tracking-wider text-sm hover:bg-accent hover:text-canvas transition-colors duration-300"
          >
            Go Home
          </Link>
        </div>
      </div>
    </div>
  );
}

/**
 * Error fallback for Chat page.
 * Full-viewport design without Home button (matches Chat layout).
 */
export function ChatErrorFallback({ onRetry }: ErrorFallbackProps) {
  return (
    <div className="h-screen pt-20 flex flex-col bg-canvas overflow-hidden">
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-accent/10 border-2 border-accent mb-8">
            <Icon name="chat" className="text-accent text-4xl" />
          </div>

          <h1 className="text-ink mb-4" style={typography.sectionHeader}>
            Chat unavailable
          </h1>

          <p className="text-muted mb-8" style={typography.bodyText}>
            Something went wrong with the chat. Let's start fresh.
          </p>

          <button
            onClick={onRetry || (() => window.location.reload())}
            className="px-6 py-3 bg-accent text-canvas font-medium uppercase tracking-wider text-sm hover:bg-ink transition-colors duration-300"
          >
            Restart Chat
          </button>
        </div>
      </div>
    </div>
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
    <div className="min-h-screen bg-canvas flex items-center justify-center px-6">
      <div className="max-w-md w-full text-center">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-accent/10 border-2 border-accent mb-8">
          <Icon name="error_outline" className="text-accent text-4xl" />
        </div>

        <h1 className="text-ink mb-4" style={typography.sectionHeader}>
          {title}
        </h1>

        <p className="text-muted mb-8" style={typography.bodyText}>
          We encountered an unexpected error. Please try again.
        </p>

        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <button
            onClick={onRetry || (() => window.location.reload())}
            className="px-6 py-3 bg-accent text-canvas font-medium uppercase tracking-wider text-sm hover:bg-ink transition-colors duration-300"
          >
            Try Again
          </button>
          {showHomeButton && (
            <Link
              to="/"
              className="px-6 py-3 border border-accent text-accent font-medium uppercase tracking-wider text-sm hover:bg-accent hover:text-canvas transition-colors duration-300"
            >
              Go Home
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
