import { useRef, useState } from 'react';
import { PAGE_SUGGESTIONS } from '../../utils/pageContext';
import { useLauncherClearance } from '../chat/launcherClearance';

interface TraceInputProps {
  onTrace: (message: string) => void;
  disabled: boolean;
}

const suggestions = PAGE_SUGGESTIONS['/claude'];

/**
 * A question to trace. On a phone the chips reach the right edge, under the
 * chat launcher's corner; each registers its own box (not the wrapping row,
 * which spans the page where no chip does) and the launcher steps aside.
 */
function Suggestion({ text, onPick }: { text: string; onPick: (text: string) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useLauncherClearance(ref);
  return (
    <button
      ref={ref}
      data-launcher-clearance=""
      onClick={() => onPick(text)}
      className="label-mono min-h-11 border border-ink/20 px-3.5 text-left text-muted transition-colors duration-200 hover:border-accent hover:bg-accent hover:text-on-accent touch-manipulation"
    >
      {text}
    </button>
  );
}

export function TraceInput({ onTrace, disabled }: TraceInputProps) {
  const [input, setInput] = useState('');
  // The field and "Trace It" pass under the chat launcher as the page scrolls.
  const rowRef = useRef<HTMLDivElement>(null);
  useLauncherClearance(rowRef);

  function handleSubmit() {
    const trimmed = input.trim();
    if (!trimmed || disabled) return;
    onTrace(trimmed);
    setInput('');
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    }
  }

  function handleSuggestionClick(suggestion: string) {
    setInput('');
    onTrace(suggestion);
  }

  const isEmpty = input.trim().length === 0;

  return (
    <div data-print="hide" className="mt-6">
      <div ref={rowRef} data-launcher-clearance="" className="flex flex-col gap-2.5 sm:flex-row">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask Alti something..."
          disabled={disabled}
          className="min-h-12 min-w-0 flex-1 border border-ink/25 bg-transparent px-4 text-base text-ink placeholder:text-muted transition-colors focus:border-ink disabled:opacity-50"
        />
        <button
          onClick={handleSubmit}
          disabled={isEmpty || disabled}
          className="label-mono inline-flex min-h-12 items-center justify-center border border-accent bg-accent px-7 text-on-accent transition-colors hover:border-ink hover:bg-ink hover:text-canvas active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-accent disabled:hover:bg-accent disabled:hover:text-on-accent touch-manipulation"
        >
          Trace It
        </button>
      </div>

      {isEmpty && !disabled && suggestions && (
        <div className="mt-4 flex flex-wrap gap-2">
          {suggestions.map((suggestion) => (
            <Suggestion key={suggestion} text={suggestion} onPick={handleSuggestionClick} />
          ))}
        </div>
      )}
    </div>
  );
}
