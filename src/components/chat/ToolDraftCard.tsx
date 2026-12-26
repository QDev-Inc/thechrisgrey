import { memo, useState } from 'react';
import type { NavigateOptions } from 'react-router-dom';
import { typography } from '../../utils/typography';
import { useViewTransitionNavigate } from '../../hooks/useViewTransitionNavigate';
import { isInternalPath, isSafeBlogSlug, isTrustedVideoUrl } from '../../utils/chatLinks';
import type { DraftAction } from '../../utils/chatEvents';
import { CONTACT_FORM_HREF, contactIntentLabel } from '../../data/contactIntents';
import NewsletterForm from '../NewsletterForm';
import Icon from '../icons/Icon';

interface ToolDraftCardProps {
  action: DraftAction;
  onDismiss?: () => void;
  onAccept?: () => void;
  /**
   * Called once the card has sent the visitor to another page of the site, so
   * the surface it is drawn in can get out of that page's way (the widget
   * panel, on a phone). Not called for a link that opens in a new tab.
   */
  onNavigate?: () => void;
}

function IconButton({
  icon,
  label,
  onClick,
  variant = 'primary',
  disabled,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  variant?: 'primary' | 'ghost';
  disabled?: boolean;
}) {
  const base =
    'label-mono inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] transition-colors active:scale-[0.98] touch-manipulation focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2';
  const styles =
    variant === 'primary'
      ? 'bg-accent text-on-accent border border-accent hover:bg-ink hover:border-ink hover:text-canvas'
      : 'text-muted border border-ink/25 hover:border-ink hover:text-ink';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${styles} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
    >
      <Icon name={icon} className="text-base leading-none" />
      <span>{label}</span>
    </button>
  );
}

const ToolDraftCard = memo(function ToolDraftCard({ action, onDismiss, onAccept, onNavigate }: ToolDraftCardProps) {
  // useViewTransitionNavigate, not raw useNavigate: agent-driven navigations
  // crossfade like every ViewTransitionLink on the site, and the hook already
  // handles reduced-motion and browsers without startViewTransition.
  const navigate = useViewTransitionNavigate();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    onDismiss?.();
  };

  const accepted = () => {
    setDismissed(true);
    onAccept?.();
  };

  /** Every in-site destination a card offers goes through here. */
  const goTo = (to: string, options?: NavigateOptions) => {
    navigate(to, options);
    accepted();
    onNavigate?.();
  };

  if (action.action === 'navigate') {
    // Targets arrive over the stream as unchecked model output. When one fails
    // the guard the card still explains itself, minus the control that would
    // act on it — see src/utils/chatLinks.ts.
    const canOpen = isInternalPath(action.path);
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Navigation suggestion"
      >
        <p className="text-muted flex items-start gap-2 mb-1" style={typography.smallText}>
          <Icon name="open_in_new" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>Suggested navigation</span>
        </p>
        <p className="text-ink mb-1" style={typography.bodyText}>
          Open <span className="font-medium">{action.path}</span>
        </p>
        <p className="text-muted mb-3" style={typography.smallText}>
          {action.reason}
        </p>
        <div className="flex gap-2">
          {canOpen ? <IconButton icon="arrow_forward" label="Take me there" onClick={() => goTo(action.path)} /> : null}
          <IconButton icon="close" label="Dismiss" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  if (action.action === 'contact') {
    const openContact = () =>
      goTo(CONTACT_FORM_HREF, {
        state: { draft: { subject: action.subject, message: action.body, intent: action.intent } },
      });
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Message draft"
      >
        <p className="text-muted flex items-start gap-2 mb-2" style={typography.smallText}>
          <Icon name="draft" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>{contactIntentLabel(action.intent) ?? 'Draft message'}</span>
        </p>
        <p className="text-ink mb-1" style={typography.bodyText}>
          {action.subject}
        </p>
        <p className="text-muted mb-3 whitespace-pre-wrap" style={typography.smallText}>
          {action.body}
        </p>
        <p className="text-muted mb-3" style={typography.smallText}>
          You'll be sent to the contact form to review and send.
        </p>
        <div className="flex gap-2">
          <IconButton icon="edit" label="Review & send" onClick={openContact} />
          <IconButton icon="close" label="Dismiss" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  if (action.action === 'newsletter') {
    // Render the capture form INLINE so the visitor can subscribe without leaving
    // the conversation. (Previously this navigated to /contact#newsletter — a page
    // with no newsletter form — so the agent's primary capture action did nothing.)
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Newsletter suggestion"
      >
        <p className="text-muted flex items-start gap-2 mb-1" style={typography.smallText}>
          <Icon name="mail" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>Subscribe to Christian's updates</span>
        </p>
        <p className="text-muted mb-4" style={typography.smallText}>
          {action.pitch}
        </p>
        <NewsletterForm variant="compact" source="chat" />
        <div className="flex gap-2 mt-3">
          <IconButton icon="close" label="Not now" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  if (action.action === 'citation') {
    const canOpen = isSafeBlogSlug(action.slug);
    const openPost = () => goTo(`/blog/${action.slug}`);
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Blog citation"
      >
        <p className="text-muted flex items-start gap-2 mb-1" style={typography.smallText}>
          <Icon name="article" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>From the blog</span>
        </p>
        <p className="text-ink mb-1" style={typography.bodyText}>
          {action.title}
        </p>
        {action.excerpt ? (
          <p className="text-muted mb-3 italic" style={typography.smallText}>
            "{action.excerpt}"
          </p>
        ) : null}
        <div className="flex gap-2">
          {canOpen ? <IconButton icon="open_in_new" label="Read the post" onClick={openPost} /> : null}
          <IconButton icon="close" label="Dismiss" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  if (action.action === 'podcast_citation') {
    // searchPodcast.mjs builds this URL from a hardcoded youtube.com prefix; the
    // parse keeps that a server DETAIL rather than the only thing standing
    // between a model-authored string and window.open().
    const canPlay = isTrustedVideoUrl(action.url);
    const playAtTimestamp = () => {
      window.open(action.url, '_blank', 'noopener,noreferrer');
      accepted();
    };
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Podcast citation"
      >
        <p className="text-muted flex items-start gap-2 mb-1" style={typography.smallText}>
          <Icon name="podcasts" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>From The Vector Podcast</span>
        </p>
        <p className="text-ink mb-2" style={typography.bodyText}>
          {action.episodeTitle}
        </p>
        {action.quote ? (
          <p className="text-muted mb-3 italic" style={typography.smallText}>
            "{action.quote}"
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-2">
          {canPlay ? (
            <button
              type="button"
              onClick={playAtTimestamp}
              className="label-mono inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] transition-colors active:scale-[0.98] touch-manipulation bg-accent text-on-accent border border-accent hover:bg-ink hover:border-ink hover:text-canvas focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
            >
              <Icon name="play_circle" className="text-base leading-none" />
              <span>Play at {action.timestampLabel}</span>
            </button>
          ) : null}
          <IconButton icon="close" label="Dismiss" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  if (action.action === 'blog_search_results') {
    const results = action.results.filter((r) => isSafeBlogSlug(r.slug));
    if (results.length === 0) return null;
    const openPost = (slug: string) => goTo(`/blog/${slug}`);
    return (
      <div
        className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20 border-t-2 border-t-accent animate-fade-in"
        role="group"
        aria-label="Blog search results"
      >
        <p className="text-muted flex items-start gap-2 mb-2" style={typography.smallText}>
          <Icon name="menu_book" className="text-accent text-lg mt-0.5 shrink-0" />
          <span>
            Posts matching <span className="text-accent">"{action.query}"</span>
          </span>
        </p>
        <ul className="space-y-3 mb-3">
          {results.map((result) => (
            <li key={result.slug} className="border-l-2 border-accent pl-3">
              <p className="text-ink" style={typography.bodyText}>
                {result.title}
              </p>
              {result.excerpt ? (
                <p className="text-muted mb-2 italic" style={typography.smallText}>
                  "{result.excerpt}"
                </p>
              ) : null}
              <button
                type="button"
                onClick={() => openPost(result.slug)}
                className="inline-flex items-center gap-1 text-sm text-accent hover:underline focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2"
              >
                <Icon name="open_in_new" className="text-base leading-none" />
                <span>Read this post</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <IconButton icon="close" label="Dismiss all" variant="ghost" onClick={dismiss} />
        </div>
      </div>
    );
  }

  return null;
});

export default ToolDraftCard;
