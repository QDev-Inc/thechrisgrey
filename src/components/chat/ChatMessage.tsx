import { typography } from '../../utils/typography';
import { memo, useMemo, useState, useRef, useEffect, ReactNode } from 'react';
import type { DraftAction } from '../../utils/chatEvents';
import type { UiBlock } from '../../utils/uiBlocks';
import ToolDraftCard from './ToolDraftCard';
import GenerativeBlocks from './GenerativeBlocks';
import ErrorBoundary from '../ErrorBoundary';
import Icon from '../icons/Icon';
import ViewTransitionLink from '../ViewTransitionLink';
import { SOCIAL_LINKS } from '../../constants/links';
import VerificationFailedMessage from '../VerificationFailedMessage';
import { VERIFICATION_OUTCOMES } from '../../utils/verificationFallback';

interface MemoryEventRecord {
  action: 'remembered' | 'forgotten';
  content?: string;
}

interface ChatMessageProps {
  role: 'user' | 'assistant';
  content: string;
  isStreaming?: boolean;
  isSystem?: boolean;
  /** A system notice drawn with links (the engine's Message.notice); `content` holds the same words. */
  notice?: 'verification';
  drafts?: DraftAction[];
  uiBlocks?: UiBlock[];
  toolActivity?: { tool: string; status: 'invoked' | 'complete' }[];
  memoryEvents?: MemoryEventRecord[];
  /** 'page' enables generative UI blocks; 'widget' (default) never renders them. */
  surface?: 'page' | 'widget';
  /** A draft card or a linked name has sent the visitor to another page of the site. */
  onDraftNavigate?: () => void;
}

// Every tool registered by lambda/chat-stream/tools/index.mjs needs an entry:
// the fallback below silently ships the raw identifier to screen ("SMEE is
// render ui"), so a missing label is invisible until a visitor sees it.
// ChatMessage.test.tsx pair-checks this map against the Lambda's tool list.
const TOOL_LABELS: Record<string, string> = {
  navigate_to: 'navigating',
  draft_message: 'drafting a message',
  draft_newsletter_subscription: 'preparing a subscription',
  cite_blog_passage: 'looking up a blog post',
  search_blog: 'searching the blog',
  search_podcast: 'searching the podcast',
  render_ui: 'composing a view',
  remember_fact: 'saving that detail',
};

function toolLabel(tool: string): string {
  return TOOL_LABELS[tool] || tool.replace(/_/g, ' ');
}

type CopyState = 'idle' | 'copied' | 'error';

/**
 * Icon-only copy affordance shown beneath a completed assistant message.
 * Copies the raw message text (not the auto-linked markup). Mirrors the
 * site's canonical copy pattern (content_copy → check → error_outline,
 * see McpInstallBadge) but rendered subtly for a dense chat thread.
 */
function CopyMessageButton({ text }: { text: string }) {
  const [state, setState] = useState<CopyState>('idle');
  const timerRef = useRef<number | undefined>(undefined);

  // Messages unmount on clear / navigation — drop any pending revert timer
  // so we never setState on an unmounted component.
  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setState('copied');
    } catch {
      setState('error');
    }
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setState('idle'), 1800);
  };

  const icon = state === 'copied' ? 'check' : state === 'error' ? 'error_outline' : 'content_copy';

  return (
    <div className="flex">
      {/* Hover-revealed (group on the message column): hidden at rest, shown on
          hover OR keyboard focus-within, and always shown on touch (no-hover)
          devices where hover never fires. opacity (not display) keeps it in the a11y
          tree + reserves layout space, so revealing it causes no shift. While showing
          the copied/failed result it stays visible regardless of hover.
          Accessible name stays static; the polite live region below is the single
          channel for the transient copied/failed outcome (avoids double-announce). */}
      <button
        type="button"
        onClick={handleCopy}
        aria-label="Copy message"
        title="Copy message"
        className={`inline-flex items-center justify-center -ml-1 min-h-[32px] min-w-[32px] transition-all duration-200 touch-manipulation active:scale-[0.98] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 ${
          state === 'idle'
            ? 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 text-muted hover:text-accent'
            : 'opacity-100 text-accent'
        }`}
      >
        <Icon name={icon} className="text-base leading-none" aria-hidden="true" />
      </button>
      <span className="sr-only" role="status" aria-live="polite">
        {state === 'copied' ? 'Message copied to clipboard' : state === 'error' ? 'Copy failed' : ''}
      </span>
    </div>
  );
}

// Names an answer links, and where they lead: `to` is a page of this site, `url`
// another site. Longer names come first, so "Altivum Inc" wins over "Altivum".
// `exactCase` is for a name that is also a run of ordinary letters ("Elo").
type NameTarget = { to: string; url?: never } | { url: string; to?: never };
const LINKED_NAMES: ({ name: string; exactCase?: boolean } & NameTarget)[] = [
  { name: 'Beyond the Assessment', to: '/beyond-the-assessment' },
  { name: 'The Vector Podcast', url: 'https://www.youtube.com/@thevectorpodcast' },
  { name: 'Vector Podcast', url: 'https://www.youtube.com/@thevectorpodcast' },
  { name: 'Altivum Inc', to: '/altivum' },
  { name: 'Altivum', to: '/altivum' },
  { name: 'VetROI', url: SOCIAL_LINKS.vetroi },
  { name: 'Elo', url: SOCIAL_LINKS.elo, exactCase: true },
];

// A name counts only as a word of its own, never inside another word or a web or
// email address ("vetroi.example.com", "/company/altivuminc"). The lookahead
// guards what follows it; what comes before is checked by hand, because older
// Safari cannot parse a lookbehind.
const NAME_PATTERN = new RegExp(`(?:${LINKED_NAMES.map(({ name }) => name).join('|')})(?!\\w|[.@/]\\w)`, 'gi');
const JOINED_TO_NAME = /[\w.@/]/;

const NAME_LINK = 'underline decoration-accent underline-offset-4 hover:text-accent transition-colors';

/**
 * Process text content and link the names in it. `onNavigate` runs when one of
 * them takes the visitor to another page of the site in this tab.
 */
function linkNames(content: string, onNavigate?: () => void): ReactNode[] {
  const result: ReactNode[] = [];
  let done = 0;

  for (const match of content.matchAll(NAME_PATTERN)) {
    const [text] = match;
    const target = LINKED_NAMES.find(({ name }) => name.toLowerCase() === text.toLowerCase());
    if (!target || (target.exactCase && text !== target.name)) continue;
    if (match.index > 0 && JOINED_TO_NAME.test(content[match.index - 1])) continue;

    if (match.index > done) result.push(content.slice(done, match.index));
    result.push(
      target.to ? (
        <ViewTransitionLink key={match.index} to={target.to} onClick={onNavigate} className={NAME_LINK}>
          {text}
        </ViewTransitionLink>
      ) : (
        <a key={match.index} href={target.url} target="_blank" rel="noopener noreferrer" className={NAME_LINK}>
          {text}
        </a>
      ),
    );
    done = match.index + text.length;
  }

  if (done < content.length) result.push(content.slice(done));
  return result;
}

const ChatMessage = memo(
  ({
    role,
    content,
    isStreaming,
    isSystem,
    notice,
    drafts,
    uiBlocks,
    toolActivity,
    memoryEvents,
    surface = 'widget',
    onDraftNavigate,
  }: ChatMessageProps) => {
    const isUser = role === 'user';

    // Linkification is skipped while the bubble streams: `content` grows with
    // every decoded token, so the pass would re-scan the whole accumulated answer
    // from scratch on each one. It is also the more correct reading — a keyword
    // straddling a chunk boundary cannot be matched mid-stream anyway — and the
    // links appear the moment isStreaming flips false.
    const displayContent = useMemo(
      () => (isUser || isSystem || isStreaming ? content : linkNames(content, onDraftNavigate)),
      [content, isUser, isSystem, isStreaming, onDraftNavigate],
    );

    if (isSystem) {
      return (
        <div className="flex justify-start animate-fade-in">
          <div className="max-w-[90%] md:max-w-[80%] px-5 py-4 bg-surface border border-ink/20">
            <p className="text-muted flex items-start gap-2" style={typography.bodyText}>
              <Icon name="info" className="text-accent text-lg mt-0.5 shrink-0" />
              {notice === 'verification' ? (
                <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.chat} className="text-ink" />
              ) : (
                <span>{content}</span>
              )}
            </p>
          </div>
        </div>
      );
    }

    const activeTool = toolActivity?.find((t) => t.status === 'invoked');

    return (
      <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} animate-fade-in`}>
        <div className="group flex flex-col gap-3 max-w-full" style={{ maxWidth: '100%' }}>
          {!isUser && activeTool ? (
            <div
              className="max-w-[90%] md:max-w-[80%] px-3 py-2 border border-accent/40"
              role="status"
              aria-live="polite"
            >
              <p className="label-mono text-muted flex items-center gap-2">
                <Icon name="hourglass_empty" className="text-accent text-sm animate-pulse" />
                <span>SMEE is {toolLabel(activeTool.tool)}…</span>
              </p>
            </div>
          ) : null}

          {content || (!isUser && isStreaming) ? (
            /* aria-busy while the answer streams. Both surfaces wrap the thread in
               role="log" aria-live="polite", and the text node under it is mutated
               on every decoded chunk — without this the partially-built answer is
               re-announced continuously instead of once, when it settles. */
            <div
              aria-busy={isStreaming}
              className={`max-w-[90%] md:max-w-[80%] px-5 py-4 ${
                isUser ? 'bg-surface border border-ink/25' : 'bg-surface border-l-2 border-accent'
              }`}
            >
              {/* Both speakers are set in ink: an answer several sentences long in
                  the accent colour is hard to read. The accent rule down the left
                  edge is what marks SMEE's side of the conversation. */}
              <p className="text-ink" style={typography.bodyText}>
                {displayContent}
                {isStreaming && (
                  <span
                    className="inline-block w-[2px] h-[1em] bg-accent ml-0.5 animate-pulse align-middle"
                    aria-hidden="true"
                  />
                )}
              </p>
            </div>
          ) : null}

          {!isUser && !isStreaming && content.trim().length > 0 ? <CopyMessageButton text={content} /> : null}

          {!isUser && surface === 'page' && uiBlocks && uiBlocks.length > 0 ? (
            <GenerativeBlocks blocks={uiBlocks} />
          ) : null}

          {!isUser && memoryEvents && memoryEvents.length > 0
            ? memoryEvents.map((evt, idx) => (
                <div
                  key={`mem-${idx}`}
                  className="max-w-[90%] md:max-w-[80%] px-3 py-2 border border-ink/20"
                  role="status"
                >
                  <p className="label-mono text-muted flex items-center gap-2">
                    <Icon name="bookmark_added" className="text-accent text-sm" />
                    <span>
                      {evt.action === 'remembered' ? 'Saved that for next time.' : 'Cleared what I had saved.'}
                    </span>
                  </p>
                </div>
              ))
            : null}

          {/* Same empty-fragment fallback GenerativeBlocks uses: a draft card is
              built from unvalidated stream output and each variant dereferences
              its own fields, so a malformed one must render nothing rather than
              throw. Without this the throw escapes to the app-level boundary and
              takes down the page the widget is floating on. showHomeButton is
              deliberately not passed: `fallback` short-circuits before that prop
              is read. */}
          {!isUser && drafts && drafts.length > 0 ? (
            <ErrorBoundary fallback={<></>} pageName="Chat draft card">
              {drafts.map((d, idx) => (
                <ToolDraftCard key={`draft-${idx}`} action={d} onNavigate={onDraftNavigate} />
              ))}
            </ErrorBoundary>
          ) : null}
        </div>
      </div>
    );
  },
);

ChatMessage.displayName = 'ChatMessage';

export default ChatMessage;
