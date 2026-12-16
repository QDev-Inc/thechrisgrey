import Icon from '../icons/Icon';
interface TraceResponseBubbleProps {
  content: string;
  isStreaming: boolean;
  isSystemMessage: boolean;
}

export function TraceResponseBubble({ content, isStreaming, isSystemMessage }: TraceResponseBubbleProps) {
  return (
    <div
      className="mt-4 bg-surface/30 border border-edge/30 rounded-lg p-4"
      // Only announce once the response has settled. A live region that updates on
      // every streamed chunk re-announces partial text repeatedly, which is noise
      // for screen-reader users; `off` while streaming, `polite` when complete
      // announces the final content a single time.
      aria-live={isStreaming ? 'off' : 'polite'}
    >
      {isSystemMessage && (
        <span className="inline-flex items-center gap-1.5 text-amber-400 text-xs font-light mb-2">
          <Icon name="warning" className="text-sm" />
          Off-topic
        </span>
      )}
      <p className={`text-sm leading-relaxed ${isSystemMessage ? 'text-amber-400' : 'text-muted'}`}>
        {content}
        {isStreaming && (
          <span className="inline-block w-0.5 h-4 bg-accent ml-0.5 align-middle animate-pulse" aria-hidden="true" />
        )}
      </p>
    </div>
  );
}
