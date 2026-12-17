import Icon from '../icons/Icon';
interface TraceResponseBubbleProps {
  content: string;
  isStreaming: boolean;
  isSystemMessage: boolean;
}

export function TraceResponseBubble({ content, isStreaming, isSystemMessage }: TraceResponseBubbleProps) {
  return (
    <div
      className="mt-4 border border-ink/20 border-l-2 border-l-accent bg-surface p-5"
      // Only announce once the response has settled. A live region that updates on
      // every streamed chunk re-announces partial text repeatedly, which is noise
      // for screen-reader users; `off` while streaming, `polite` when complete
      // announces the final content a single time.
      aria-live={isStreaming ? 'off' : 'polite'}
    >
      {isSystemMessage && (
        <span className="label-mono mb-2 inline-flex items-center gap-1.5 text-accent">
          <Icon name="warning" className="text-sm" />
          Off-topic
        </span>
      )}
      <p className={`text-base leading-relaxed ${isSystemMessage ? 'text-ink' : 'text-muted'}`}>
        {content}
        {isStreaming && (
          <span className="inline-block w-0.5 h-4 bg-accent ml-0.5 align-middle animate-pulse" aria-hidden="true" />
        )}
      </p>
    </div>
  );
}
