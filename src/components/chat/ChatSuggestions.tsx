import { memo } from 'react';

/**
 * Starter chips. `suggestions` is required on purpose: pageContext.ts (fed by the
 * canonical ROUTES table) is the single source of this copy, and every call site
 * resolves it through getSuggestionsForPage, which always returns a non-empty
 * list. A component-level default would be unreachable and would quietly become
 * a second, divergent source of user-facing copy.
 */
interface ChatSuggestionsProps {
  onSelect: (suggestion: string) => void;
  suggestions: string[];
}

const ChatSuggestions = memo(({ onSelect, suggestions }: ChatSuggestionsProps) => {
  return (
    <div className="flex flex-wrap gap-2 px-4 py-5">
      {suggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          onClick={() => onSelect(suggestion)}
          className="min-h-11 px-4 py-2 border border-ink/25 text-left text-sm text-muted transition-colors duration-200 hover:border-ink hover:bg-ink hover:text-canvas touch-manipulation"
        >
          {suggestion}
        </button>
      ))}
    </div>
  );
});

ChatSuggestions.displayName = 'ChatSuggestions';

export default ChatSuggestions;
