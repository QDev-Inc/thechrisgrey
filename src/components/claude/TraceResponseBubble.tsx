import Icon from '../icons/Icon';
import VerificationFailedMessage from '../VerificationFailedMessage';
import { VERIFICATION_OUTCOMES } from '../../utils/verificationFallback';

interface TraceResponseBubbleProps {
  content: string;
  isStreaming: boolean;
  isSystemMessage: boolean;
  /** The question this answers. The input clears on submit, so the bubble keeps it on screen. */
  question?: string;
  /** Turnstile could not verify the browser: say so, with the email and /llms.txt, in place of an answer. */
  verificationFailed?: boolean;
}

export function TraceResponseBubble({
  content,
  isStreaming,
  isSystemMessage,
  question,
  verificationFailed = false,
}: TraceResponseBubbleProps) {
  const waiting = isStreaming && content.length === 0;
  const status = verificationFailed
    ? 'Not sent'
    : waiting
      ? 'Waiting for Alti'
      : isStreaming
        ? 'Alti is answering'
        : 'Answer received';

  return (
    <div
      className="mt-4 border border-ink/20 border-l-2 border-l-accent bg-surface p-5"
      // Only announce once the response has settled. A live region that updates on
      // every streamed chunk re-announces partial text repeatedly, which is noise
      // for screen-reader users; `off` while streaming, `polite` when complete
      // announces the final content a single time.
      aria-live={isStreaming ? 'off' : 'polite'}
    >
      {question && (
        <p className="mb-4 border-b border-ink/15 pb-4">
          <span className="label-mono mb-1.5 block text-muted">You asked</span>
          <span className="text-base text-ink">{question}</span>
        </p>
      )}
      <p className="label-mono mb-2 flex items-center gap-2 text-accent">
        <span aria-hidden="true" className={`size-1.5 rounded-full bg-accent ${isStreaming ? 'animate-pulse' : ''}`} />
        {status}
      </p>
      {isSystemMessage && (
        <span className="label-mono mb-2 inline-flex items-center gap-1.5 text-accent">
          <Icon name="warning" className="text-sm" />
          Off-topic
        </span>
      )}
      <p className="text-base leading-relaxed text-ink">
        {verificationFailed ? <VerificationFailedMessage outcome={VERIFICATION_OUTCOMES.trace} /> : content}
        {isStreaming && (
          <span className="inline-block w-0.5 h-4 bg-accent ml-0.5 align-middle animate-pulse" aria-hidden="true" />
        )}
      </p>
    </div>
  );
}
