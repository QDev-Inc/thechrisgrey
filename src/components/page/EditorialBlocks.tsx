import type { ReactNode } from 'react';
import { slugify } from '../../utils/slugify';

/**
 * Small typographic pieces shared by the Altivum, Foundation and book pages.
 * They only set type and spacing; colour comes from whichever band they sit in.
 */

const DISPLAY_SIZES = {
  /** Section titles: the loudest thing in a band. */
  xl: 'text-[clamp(2.5rem,1rem+6.4vw,7rem)]',
  lg: 'text-[clamp(2.25rem,1.2rem+4.4vw,5.25rem)]',
  /** Titles of numbered rows. */
  md: 'text-[clamp(1.75rem,1.1rem+2.6vw,3.5rem)]',
  sm: 'text-[clamp(1.5rem,1.1rem+1.5vw,2.5rem)]',
} as const;

interface DisplayHeadingProps {
  /** Heading text. The fragment id is its slug, so in-page links stay stable (VAL-AEO-005). */
  children: string;
  as?: 'h2' | 'h3' | 'h4';
  size?: keyof typeof DISPLAY_SIZES;
  /** Explicit id, for headings whose id is not the slug of their text. */
  id?: string;
  className?: string;
}

/** Question or section heading in the condensed display voice. */
export const DisplayHeading = ({ children, as: Tag = 'h2', size = 'xl', id, className = '' }: DisplayHeadingProps) => (
  <Tag
    id={id ?? slugify(children)}
    className={`type-display text-balance text-ink ${DISPLAY_SIZES[size]} ${className}`}
  >
    {children}
  </Tag>
);

interface EyebrowProps {
  children: ReactNode;
  className?: string;
}

/** Mono caption with a short rule in front, as on the homepage. */
export const Eyebrow = ({ children, className = '' }: EyebrowProps) => (
  <p className={`label-mono flex items-center gap-3 text-accent ${className}`}>
    <span aria-hidden="true" className="h-px w-8 shrink-0 bg-accent" />
    {children}
  </p>
);

/**
 * Class string for one numbered row of a hairline list. The row carries a
 * `bg-raised` wipe on hover; it is not a link, so it does not flood with red.
 */
export const ROW =
  'group relative border-b border-ink/20 before:absolute before:inset-0 before:origin-bottom before:scale-y-0 before:bg-raised before:transition-transform before:duration-500 before:ease-[cubic-bezier(0.19,1,0.22,1)] hover:before:scale-y-100';

/** Large statement paragraph: the profile voice from the homepage. */
export const STATEMENT =
  'text-balance font-medium leading-[1.14] tracking-[-0.03em] text-ink text-[clamp(1.375rem,1rem+1.7vw,2.5rem)]';
