import { useCallback, useRef, useState } from 'react';
import { SEO } from '../components/SEO';
import Breadcrumbs from '../components/Breadcrumbs';
import { typography } from '../utils/typography';
import ChatMessage from '../components/chat/ChatMessage';
import ChatInput, { type ChatInputHandle } from '../components/chat/ChatInput';
import ChatSuggestions from '../components/chat/ChatSuggestions';
import ForgetStatusBanner, { type ForgetStatus } from '../components/chat/ForgetStatusBanner';
import CapabilityIntro from '../components/chat/CapabilityIntro';
import ViewTransitionLink from '../components/ViewTransitionLink';
import TypingIndicator from '../components/chat/TypingIndicator';
import ErrorBoundary from '../components/ErrorBoundary';
import { ChatErrorFallback } from '../components/ErrorFallbacks';
import { useChatEngine, usePageContext, CHAT_STORAGE_KEY } from '../hooks';
import { useHydrated } from '../hooks/useHydrated';
// Imported from the hook module rather than the barrel: the confirmation copy
// lives beside the forget implementation so both surfaces prompt with one string.
import { FORGET_CONFIRMATION } from '../hooks/useChatEngine';
import { getSuggestionsForPage } from '../utils/pageContext';
import Icon from '../components/icons/Icon';

const breadcrumbs = [
  { name: 'Home', url: 'https://thechrisgrey.com' },
  { name: 'Alti', url: 'https://thechrisgrey.com/chat' },
];

/** Square mono button for the header's two housekeeping actions. */
const HEADER_ACTION =
  'label-mono inline-flex min-h-11 items-center gap-2 border border-ink/25 px-3 text-muted transition-colors duration-200 hover:border-ink hover:text-ink touch-manipulation sm:px-4';

const ChatContent = () => {
  const pageContext = usePageContext();
  // /chat starter chips are context-specific (tool-powered prompts declared on
  // the /chat route in routes.ts), not the generic DEFAULT_SUGGESTIONS fallback
  // (VAL-ENG-011). getSuggestionsForPage resolves the /chat entry directly.
  const chatSuggestions = getSuggestionsForPage(pageContext.currentPage);
  const {
    messages,
    isTyping,
    isStreaming,
    isForgetting,
    streamingMessageId,
    messagesContainerRef,
    hasUserMessages,
    showSuggestions,
    handleSend,
    handleClearConversation,
    handleSuggestionSelect,
    handleForgetMemory,
  } = useChatEngine(pageContext);

  const chatInputRef = useRef<ChatInputHandle>(null);
  // The hydration render shows the seed transcript; the saved one is restored
  // right after (useSessionStorage). The intro reads `initiallyExpanded` once,
  // so it is mounted again at that point to start collapsed for a visitor with
  // a conversation in progress. Both renders happen before the first paint.
  const hydrated = useHydrated();
  const handleUseExample = useCallback((example: string) => {
    chatInputRef.current?.prefill(example);
  }, []);

  // Outcome goes to the in-page banner, not window.alert: a privacy action gets
  // the same designed, dismissible report on both surfaces (see the widget's
  // header banner), and a thread-blocking browser dialog never sits over the
  // conversation. The confirm prompt stays native — it is the destructive gate.
  const [forgetStatus, setForgetStatus] = useState<ForgetStatus | null>(null);

  const onForget = async () => {
    if (!window.confirm(FORGET_CONFIRMATION)) return;
    setForgetStatus({ ok: true, message: 'Clearing your saved facts…' });
    const result = await handleForgetMemory();
    if (result.ok) {
      setForgetStatus({
        ok: true,
        message: `Done — I've forgotten ${result.deleted ?? 0} saved item(s). Next time we talk, I'll start fresh.`,
      });
    } else {
      setForgetStatus({
        ok: false,
        message: `Unable to clear right now: ${result.error || 'Unknown error.'} Please try again.`,
      });
    }
  };

  return (
    // h-screen gives the app-like layout: header and composer are fixed chrome and
    // the conversation scrolls between them. Only those two are non-shrinkable, so
    // the composer stays on screen at any viewport height — see the note on the
    // scroller below for why the capability rail is not a third fixed child.
    //
    // overflow-y-auto is a deliberate backstop rather than the primary mechanism.
    // This shell was overflow-hidden, and when its children outgrew 100vh the
    // composer was clipped past the edge with no way to scroll to it — the chat
    // input was simply unreachable below ~972px of viewport height. Failing over to
    // a scroll keeps that class of bug from ever making the input unreachable again.
    // data-lenis-prevent lets it take the wheel/touch gesture natively rather than
    // having site-wide Lenis hijack it.
    //
    // --consent-bottom is the height of the analytics consent strip while it is
    // up (ConsentBanner publishes it at every width), so the shell ends above
    // the strip and the composer is never underneath it.
    <div
      className="h-[calc(100dvh-var(--consent-bottom,0px))] pt-16 lg:pt-[4.5rem] flex flex-col bg-canvas overflow-y-auto"
      data-lenis-prevent
    >
      <SEO
        title="Alti - Christian's AI Agent"
        description="Meet Alti, Christian's AI agent. Have a conversation about Christian Perez's journey from Green Beret to tech founder, Altivum Inc, The Vector Podcast, and more."
        keywords="Alti, AI agent, Christian Perez, conversation, Altivum, veteran entrepreneur"
        url="https://thechrisgrey.com/chat"
        breadcrumbs={breadcrumbs}
        noindex={true}
      />

      {/* Header */}
      <div className="shrink-0 border-b border-ink/15">
        <div className="flex items-end justify-between gap-4 px-5 pb-4 pt-4 sm:px-8 md:pb-5 lg:px-12">
          <div className="min-w-0">
            {/* Visible breadcrumb trail — mirrors the BreadcrumbList JSON-LD
                emitted by <SEO> above. Sits above the Alti heading so the
                current-page crumb anchors the visitor within the site. */}
            <Breadcrumbs items={breadcrumbs} className="mb-1" />
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <h1 className="type-display text-[clamp(2.75rem,2rem+3.2vw,4.75rem)] text-ink">
                {/* The trademark sign itself (U+2122), not the letters TM in a
                    <sup>: extraction reads "Alti™", never "AltiTM". */}
                Alti<span className="ml-[0.06em] align-top text-[0.42em] tracking-normal text-accent">™</span>
              </h1>
              <p className="max-w-[26em] text-muted md:pb-1" style={typography.smallText}>
                Ask me anything about Christian, his work, the podcast, or his book.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {hasUserMessages && (
              <button
                type="button"
                onClick={handleClearConversation}
                className={HEADER_ACTION}
                aria-label="Clear conversation"
              >
                <Icon name="refresh" className="text-base" />
                <span className="hidden sm:inline">Clear</span>
              </button>
            )}
            {/* Disabled while the delete is in flight so impatient repeat clicks
                cannot stack concurrent /forget requests against the partition. */}
            <button
              type="button"
              onClick={onForget}
              disabled={isForgetting}
              className={`${HEADER_ACTION} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-ink/25 disabled:hover:text-muted`}
              aria-label="Forget me (erase what Alti remembers)"
            >
              <Icon name="delete_sweep" className="text-base" />
              <span className="hidden sm:inline">Forget me</span>
            </button>
          </div>
        </div>
      </div>

      <ForgetStatusBanner status={forgetStatus} onDismiss={() => setForgetStatus(null)} />

      {/* Messages Container — data-lenis-prevent lets this inner scroller take the
          wheel/touch natively; without it site-wide Lenis hijacks the gesture and the
          conversation can't be scrolled. min-h-0 is required: a flex child defaults to
          min-height:auto, so without it this pane refuses to shrink below its content
          and pushes the composer out of the shell on short viewports. */}
      <div
        ref={messagesContainerRef}
        className="flex-1 min-h-0 overflow-y-auto lg:[container-type:size]"
        data-lenis-prevent
      >
        {/* Two panes on wide screens (what Alti can do, then the conversation), one
            column below that. Both panes live inside the one scroller: the
            conversation is what it scrolls, and the rail stays put beside it at
            the scroller's own height (100cqh), scrolling by itself when it is
            taller than that. */}
        <div className="min-h-full lg:grid lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
          {/* Capability rail — surfaces Alti's tool-driven powers without forcing trial-and-error.
              Initially expanded on cold start (no user messages yet) so first-time visitors
              discover it; collapses to a one-line chip the moment they engage.

              It lives inside the scroller rather than beside it because it is content, not
              chrome: as a fixed sibling its expanded height (~400px) combined with the header
              and composer exceeded 100vh, which pushed the composer out of the shell entirely
              on 1366x768 and 1280x720 laptops. Only the header and composer are chrome now, so
              the composer stays pinned and reachable at any viewport height. */}
          <div
            className="lg:sticky lg:top-0 lg:h-[100cqh] lg:overflow-y-auto lg:border-r lg:border-ink/15"
            data-lenis-prevent
          >
            <CapabilityIntro
              key={hydrated ? 'client' : 'server'}
              onUseExample={handleUseExample}
              initiallyExpanded={showSuggestions}
            />
            {/* For an agent that reads this page (often with no JavaScript, so
                no chat): where Alti answers it directly, and the site's guide.
                Over MCP, tools/call needs the session /claude sets up. */}
            <p
              className="border-b border-ink/15 px-5 py-3 text-muted sm:px-8 lg:border-b-0 lg:pl-12 lg:pr-6"
              style={typography.smallText}
            >
              <span className="label-mono text-ink">For AI agents:</span> Alti also answers over MCP as the{' '}
              <code className="font-mono text-ink">ask_alti</code> tool, with a session from{' '}
              <ViewTransitionLink to="/claude#mcp" className="link-underline text-accent">
                /claude
              </ViewTransitionLink>
              . The guide to this site is{' '}
              <a href="/llms.txt" className="link-underline text-accent">
                /llms.txt
              </a>
              .
            </p>
          </div>

          <div className="flex min-w-0 flex-col lg:min-h-[100cqh]">
            <div className="w-full max-w-[60rem] px-5 py-8 sm:px-8 lg:px-10">
              <div className="space-y-6" role="log" aria-live="polite" aria-label="Chat messages">
                {messages.map((message) => (
                  <ChatMessage
                    key={message.id}
                    role={message.role}
                    content={message.content}
                    isStreaming={message.id === streamingMessageId}
                    isSystem={message.isSystem}
                    notice={message.notice}
                    drafts={message.drafts}
                    uiBlocks={message.uiBlocks}
                    toolActivity={message.toolActivity}
                    memoryEvents={message.memoryEvents}
                    surface="page"
                  />
                ))}
                {isTyping && <TypingIndicator />}
              </div>
            </div>

            {/* Suggestions */}
            {showSuggestions && (
              <div className="mt-auto w-full max-w-[60rem] sm:px-4 lg:px-6">
                <ChatSuggestions onSelect={handleSuggestionSelect} suggestions={chatSuggestions} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Input Area */}
      <ChatInput
        ref={chatInputRef}
        onSend={handleSend}
        disabled={isTyping || isStreaming}
        className="sm:px-8 lg:px-12"
      />
    </div>
  );
};

// Clear chat storage on error reset
const handleChatErrorReset = () => {
  if (typeof window !== 'undefined') {
    window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
  }
};

const Chat = () => {
  return (
    // showHomeButton is deliberately NOT passed: ErrorBoundary returns `fallback`
    // before it ever consults that prop, so passing it reads as configuration
    // that does nothing. ChatErrorFallback owns its own affordances.
    <ErrorBoundary
      fallback={<ChatErrorFallback onRetry={handleChatErrorReset} />}
      onReset={handleChatErrorReset}
      pageName="Chat"
    >
      <ChatContent />
    </ErrorBoundary>
  );
};

export default Chat;
