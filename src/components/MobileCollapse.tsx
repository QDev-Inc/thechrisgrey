import { useId, useState, type ReactNode } from 'react';
import Icon from './icons/Icon';

interface MobileCollapseProps {
  children: ReactNode;
  /** Label for the expand button, e.g. "Show full timeline". */
  label: string;
  /**
   * Height the content is clipped to on phones until expanded. Pick one of the
   * presets so the class names stay static for Tailwind.
   */
  size?: 'short' | 'medium' | 'tall';
  /** Fade colour at the clipped edge; match the section background. */
  fade?: 'dark' | 'panel';
  className?: string;
}

const HEIGHTS = {
  short: 'max-md:max-h-40',
  medium: 'max-md:max-h-[30rem]',
  tall: 'max-md:max-h-[38rem]',
} as const;

const FADES = {
  dark: 'from-altivum-dark',
  panel: 'from-[#161b27]',
} as const;

/**
 * Clips long secondary content on phones behind a "show more" button.
 *
 * Below the `md` breakpoint the children are clipped to a preset height with a
 * fade and an expand button; from `md` up they always render in full and the
 * button is not shown. The clipping is CSS only, so the full content stays in the
 * DOM for search engines, the prerendered HTML and in-page anchors.
 *
 * Tabbing into clipped content expands it: an `overflow: hidden` box would
 * otherwise scroll itself to reveal the focused element and leave the fade
 * covering it.
 */
const MobileCollapse = ({ children, label, size = 'medium', fade = 'dark', className = '' }: MobileCollapseProps) => {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();

  return (
    <div className={className}>
      <div
        id={contentId}
        className={expanded ? '' : `relative max-md:overflow-hidden ${HEIGHTS[size]}`}
        onFocus={expanded ? undefined : () => setExpanded(true)}
      >
        {children}
        {!expanded && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-linear-to-t ${FADES[fade]} to-transparent md:hidden`}
          />
        )}
      </div>
      {!expanded && (
        <div className="mt-3 text-center md:hidden">
          <button
            type="button"
            aria-expanded={false}
            aria-controls={contentId}
            onClick={() => setExpanded(true)}
            className="inline-flex min-h-[48px] items-center gap-1.5 px-5 text-sm font-medium text-altivum-gold touch-manipulation active:scale-[0.98] focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-altivum-gold focus-visible:outline-offset-2"
          >
            {label}
            <Icon name="expand_more" className="text-lg" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
};

export default MobileCollapse;
