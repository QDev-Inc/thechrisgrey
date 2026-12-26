import { useMemo, useRef, useState } from 'react';
import { typography } from '../../utils/typography';
import { useChatEngine, usePageContext } from '../../hooks';
import type { Message } from '../../hooks';
import type { DraftActionPodcastCitation } from '../../utils/chatEvents';
import ToolDraftCard from '../chat/ToolDraftCard';
import { slugify } from '../../utils/slugify';
import Icon from '../icons/Icon';
import { PAGE_CONTAINER } from '../page/pageContainer';
import VerificationFailedMessage from '../VerificationFailedMessage';
import { VERIFICATION_OUTCOMES } from '../../utils/verificationFallback';
import { useLauncherClearance } from '../chat/launcherClearance';

const PODCAST_ASK_STORAGE_KEY = 'podcast-ask-messages';

// Mirrors MAX_MESSAGE_LENGTH in lambda/chat-stream/validation.mjs. The Lambda
// increments the atomic rate-limit counter BEFORE it validates the payload, so
// an over-length question would spend one of the visitor's 20 hourly requests
// only to earn a "your message is too long" notice. Cap it at the source.
const MAX_QUESTION_LENGTH = 4000;

const EXAMPLE_PROMPTS = [
  'What do guests say about leaving the military?',
  'Which episodes talk about AI in defense?',
  'What is discussed about veteran mental health?',
];

interface AskTurn {
  /** The most recent question. */
  question?: Message;
  /** The answer to THAT question, not merely the newest answer in the session. */
  answer?: Message;
  /** A rate-limit / guardrail notice raised by that same question. */
  notice?: Message;
}

/**
 * Everything this panel shows has to describe ONE turn.
 *
 * The engine appends the user message immediately but only creates the assistant
 * bubble when the first chunk arrives, appends system notices as separate entries,
 * drops the assistant bubble entirely when a turn produced only a notice, and never
 * prunes any of it. Picking the "last of each kind" out of the whole history
 * therefore mixed turns: a follow-up rendered the PREVIOUS answer and its "Play at
 * MM:SS" cards under the new question for the length of the search, and a single
 * rate-limit hit stayed pinned under every later answer for the rest of the tab
 * session. Anchoring on the last question and reading only forward from it keeps
 * the question, the answer, its citations and any notice in step.
 */
function deriveTurn(messages: Message[]): AskTurn {
  let questionIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user') {
      questionIndex = i;
      break;
    }
  }
  if (questionIndex === -1) return {};

  let answer: Message | undefined;
  let notice: Message | undefined;
  for (let i = messages.length - 1; i > questionIndex; i -= 1) {
    const message = messages[i];
    if (message.isSystem) {
      if (!notice) notice = message;
    } else if (message.role === 'assistant') {
      if (!answer) answer = message;
    }
    if (answer && notice) break;
  }

  return { question: messages[questionIndex], answer, notice };
}

/**
 * An example question. On a phone each one runs the width of the screen, so it
 * passes under the chat launcher's corner; the launcher steps aside for it (the
 * attribute covers the launcher's first measurement, before the effect runs).
 * Each registers its own box, not the row: on a wide screen the row reaches
 * the corner where no button does.
 */
const ExamplePrompt = ({ prompt, onPick }: { prompt: string; onPick: (prompt: string) => void }) => {
  const ref = useRef<HTMLButtonElement>(null);
  useLauncherClearance(ref);
  return (
    <button
      ref={ref}
      data-launcher-clearance=""
      type="button"
      onClick={() => onPick(prompt)}
      className="min-h-11 text-left px-3 py-2 border border-ink/20 text-muted hover:border-accent hover:text-ink transition-colors duration-200 touch-manipulation"
      style={typography.smallText}
    >
      {prompt}
    </button>
  );
};

/**
 * "Ask The Vector" — a focused, semantic search surface for the podcast. It reuses
 * the Strands-backed streaming chat engine (useChatEngine) with its own session
 * store, so the transcript here never mixes into the main Alti conversation. The
 * agent's search_podcast tool answers from episode transcripts and emits
 * podcast_citation cards that deep-link to the exact YouTube timestamp.
 *
 * The transcript is the only thing isolated. useChatEngine attaches the visitor's
 * device id to every request whatever the surface, and that field alone is what
 * makes the Lambda load stored facts into the prompt and register remember_fact —
 * so this box can read from and write to the 90-day memory store like any other.
 * Until ChatEngineOptions can be told to omit the device id, it at least renders
 * the memory_update events the widget renders, so the write is visible where it
 * happens rather than silent on the surface documented as isolated.
 */
const AskTheVector = () => {
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  // The Ask button sits at the row's right end, where the chat launcher is
  // fixed; the launcher steps aside while the form is under it.
  const formRef = useRef<HTMLFormElement>(null);
  useLauncherClearance(formRef);
  const pageContext = usePageContext();

  const { messages, isTyping, isStreaming, streamingMessageId, handleSend } = useChatEngine(pageContext, {
    storageKey: PODCAST_ASK_STORAGE_KEY,
    initialMessages: [],
    // This box answers questions about episodes, not about the visitor. The
    // distinct storageKey only isolates the transcript in this tab; the 90-day
    // server-side memory is partitioned by device id, so it takes this flag to
    // keep an episode question out of the visitor's remembered facts.
    omitDeviceId: true,
  });

  const busy = isTyping || isStreaming;

  const { question, answer, notice } = useMemo(() => deriveTurn(messages), [messages]);

  const citations = useMemo(
    () => (answer?.drafts ?? []).filter((d): d is DraftActionPodcastCitation => d.action === 'podcast_citation'),
    [answer],
  );

  // The engine attaches the visitor's device id to every surface, so the agent can
  // write a fact to the 90-day memory store from here just as it can from the
  // widget. The widget discloses that write; this box did not, which made it
  // invisible on the one surface documented as isolated.
  const memoryEvents = answer?.memoryEvents ?? [];

  const hasConversation = Boolean(question);
  // Gated on the CURRENT turn's answer text, so it fires on every question rather
  // than only the first, and stays up through the whole KB retrieval + agent turn.
  const searching = busy && !answer?.content;

  const submit = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed || busy) return;
    setInput('');
    handleSend(trimmed);
    // Sending disables the Ask button and unmounts the example prompts — whichever
    // of the two the user activated, the browser would drop focus to <body> and
    // strand a keyboard user at the top of the page. Park focus on the input,
    // which stays mounted and focusable throughout the search.
    inputRef.current?.focus();
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    submit(input);
  };

  return (
    <section data-print="hide" className="band-ink py-16 md:py-24">
      <div className={`${PAGE_CONTAINER} grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12`}>
        <div className="lg:col-span-5">
          {/* Heading */}
          <p className="label-mono mb-5 flex items-center gap-2 text-accent">
            <Icon name="graphic_eq" className="text-base" aria-hidden="true" />
            Search the show
          </p>
          <h2
            id={slugify('Ask The Vector')}
            className="type-display mb-6 text-[clamp(2.75rem,7vw,6.5rem)] leading-[0.86] text-ink"
          >
            Ask The Vector
          </h2>
          <p className="max-w-[26em] text-muted" style={typography.bodyText}>
            Search every episode by meaning. Ask a question and jump straight to the moment it was discussed.
          </p>
        </div>
        <div className="lg:col-span-7 lg:pt-10">
          {/* Input */}
          <form ref={formRef} data-launcher-clearance="" onSubmit={onSubmit} className="flex items-stretch gap-2">
            <label htmlFor="ask-the-vector-input" className="sr-only">
              Ask a question about The Vector Podcast
            </label>
            <input
              ref={inputRef}
              id="ask-the-vector-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about a topic, guest, or idea..."
              // readOnly, not disabled: browsers move focus to <body> the moment the
              // focused element is disabled. submit() already refuses to send while
              // busy, so this only has to stop typing, not stop the send.
              readOnly={busy}
              aria-disabled={busy}
              maxLength={MAX_QUESTION_LENGTH}
              autoComplete="off"
              className={`min-w-0 flex-1 min-h-14 px-4 bg-transparent border border-ink/30 text-ink placeholder:text-muted focus:outline-hidden focus-visible:border-accent/60 focus-visible:ring-1 focus-visible:ring-accent/40 transition-colors duration-200 ${busy ? 'opacity-50' : ''}`}
              style={typography.bodyText}
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              // Starts with the visible "Ask" (WCAG 2.5.3: voice control can say
              // what it sees); on phones the button shows only the icon.
              aria-label="Ask the podcast"
              className="label-mono min-h-14 px-6 inline-flex items-center justify-center gap-2 bg-accent text-on-accent border border-accent hover:bg-ink hover:border-ink hover:text-canvas active:scale-[0.98] transition-all duration-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:shadow-none touch-manipulation"
            >
              <Icon name={busy ? 'hourglass_empty' : 'search'} className="text-xl leading-none" />
              <span className="hidden sm:inline">Ask</span>
            </button>
          </form>

          {/* Example prompts — shown until the first question */}
          {!hasConversation && (
            <div className="mt-5">
              <p className="label-mono mb-3 text-muted">Try asking</p>
              <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
                {EXAMPLE_PROMPTS.map((prompt) => (
                  <ExamplePrompt key={prompt} prompt={prompt} onPick={submit} />
                ))}
              </div>
            </div>
          )}

          {/* Conversation: the current question, its answer, and its timestamp citations.
              The wrapper stays mounted even when empty: a live region that enters the DOM
              together with its first content is never announced, so the first answer was
              silent. `off` while the reply streams stops every chunk re-announcing the
              whole paragraph — the same contract TraceResponseBubble documents. */}
          <div
            className={hasConversation ? 'mt-6 pt-6 border-t border-ink/15 space-y-4' : undefined}
            aria-live={busy ? 'off' : 'polite'}
            aria-busy={busy}
          >
            {question && (
              <p className="text-muted flex items-start gap-2" style={typography.smallText}>
                <Icon name="help_outline" className="text-muted text-base mt-0.5 shrink-0" aria-hidden="true" />
                <span>{question.content}</span>
              </p>
            )}

            {searching && (
              <p className="text-muted flex items-center gap-2" style={typography.smallText}>
                <Icon name="graphic_eq" className="text-accent/70 text-base animate-pulse" aria-hidden="true" />
                <span>Searching the episodes…</span>
              </p>
            )}

            {answer?.content && (
              <p className="text-ink" style={typography.leadText}>
                {answer.content}
                {answer.id === streamingMessageId && (
                  <span
                    className="inline-block w-[2px] h-[1em] bg-accent ml-0.5 animate-pulse align-middle"
                    aria-hidden="true"
                  />
                )}
              </p>
            )}

            {citations.length > 0 && (
              <div className="space-y-3">
                {citations.map((citation, idx) => (
                  <ToolDraftCard key={`${citation.videoId}-${citation.startSeconds}-${idx}`} action={citation} />
                ))}
              </div>
            )}

            {memoryEvents.map((event, idx) => (
              <p key={`memory-${idx}`} className="text-muted flex items-center gap-2" style={typography.smallText}>
                <Icon name="bookmark_added" className="text-accent/70 text-base shrink-0" aria-hidden="true" />
                <span>{event.action === 'remembered' ? 'Saved that for next time.' : 'Cleared what I had saved.'}</span>
              </p>
            ))}

            {notice && (
              <p className="text-muted flex items-start gap-2" style={typography.smallText}>
                <Icon name="info" className="text-muted/60 text-base mt-0.5 shrink-0" aria-hidden="true" />
                {notice.notice === 'verification' ? (
                  <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.chat} className="text-ink" />
                ) : (
                  <span>{notice.content}</span>
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};

export default AskTheVector;
