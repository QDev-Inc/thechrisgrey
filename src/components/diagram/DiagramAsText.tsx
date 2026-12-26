import type { ReactNode } from 'react';
import Icon from '../icons/Icon';

interface DiagramAsTextProps {
  /** What the text version holds, shown on its toggle. */
  summary?: string;
  children: ReactNode;
  className?: string;
}

/**
 * The text version of an interactive diagram (the /aws topology, the /claude
 * pipeline), placed under it. The diagram shows one part's details at a time,
 * after a click; this holds every part's in one static list, built from the
 * same data, so a fetch-based agent reads it in the HTML, a crawler indexes it,
 * and a reader or an accessibility-tree agent opens it with one toggle.
 *
 * A native <details>: the content is in the server render and the prerendered
 * HTML whether it is open or not, works without JavaScript, and find-in-page
 * opens it. Its first render is always closed, so hydration matches. Keep
 * headings out of the content: the list is part of the section the diagram
 * belongs to, not new sections in the page outline.
 *
 * Paper cannot open it, so src/print.css prints the content and leaves the
 * toggle out, through `data-diagram-text` and the summary being the element's
 * own child.
 */
export function DiagramAsText({ summary = 'Read this diagram as text', children, className = '' }: DiagramAsTextProps) {
  return (
    <details data-diagram-text className={`group border-y border-ink/20 ${className}`}>
      <summary className="label-mono flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-3 text-ink touch-manipulation focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-accent focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
        {summary}
        <Icon
          name="add"
          className="shrink-0 text-xl transition-transform duration-300 group-open:rotate-45 motion-reduce:transition-none"
        />
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  );
}
