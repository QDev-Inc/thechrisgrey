import { memo } from 'react';

const TypingIndicator = memo(() => {
  return (
    <div className="flex items-start mr-auto max-w-[80%] md:max-w-[80%]" role="status" aria-label="AI is typing">
      <div className="bg-ink/5 border border-ink/10 rounded-2xl rounded-bl-sm px-5 py-4">
        <div className="flex items-center gap-1.5">
          <span
            className="w-2 h-2 bg-muted/60 rounded-full animate-bounce"
            style={{ animationDelay: '0ms', animationDuration: '0.6s' }}
          />
          <span
            className="w-2 h-2 bg-muted/60 rounded-full animate-bounce"
            style={{ animationDelay: '150ms', animationDuration: '0.6s' }}
          />
          <span
            className="w-2 h-2 bg-muted/60 rounded-full animate-bounce"
            style={{ animationDelay: '300ms', animationDuration: '0.6s' }}
          />
        </div>
      </div>
    </div>
  );
});

TypingIndicator.displayName = 'TypingIndicator';

export default TypingIndicator;
