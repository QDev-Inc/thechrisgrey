import { NAVIGATION_BADGE_SPOKEN, type NavigationBadge } from '../routes';

interface NavBadgeProps {
  badge: NavigationBadge;
  className?: string;
}

/**
 * The small boxed marker beside a navigation entry ("Soon"). It takes the
 * colour of the text around it (`border-current`), so it flips with a row's
 * hover flood instead of disappearing into it. Screen readers hear the longer
 * phrase from `NAVIGATION_BADGE_SPOKEN` ("coming soon"), not the bare word.
 *
 * The leading space is a sibling of the badge, in the link's own content, so
 * the link's accessible name reads "Blueprint (coming soon)", not
 * "Blueprint(coming soon)": a name computed for the badge alone is trimmed.
 */
const NavBadge = ({ badge, className = '' }: NavBadgeProps) => (
  <>
    {' '}
    <span
      className={`label-mono inline-flex shrink-0 items-center border border-current px-1.5 text-[0.625rem] leading-[1.6] tracking-[0.12em] ${className}`}
    >
      <span aria-hidden="true">{badge}</span>
      <span className="sr-only">({NAVIGATION_BADGE_SPOKEN[badge]})</span>
    </span>
  </>
);

export default NavBadge;
