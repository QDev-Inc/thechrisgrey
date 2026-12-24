import { useMemo, useRef, type ReactNode } from 'react';
import { MotionScopeContext, useMotionScope, useScrollReveal, useScrollRevealTargets } from './scrollReveal';

/**
 * Motion for the editorial inner pages.
 *
 * Every piece here renders its final state as plain markup and only moves it
 * afterwards, so the prerendered HTML, reduced-motion visitors and jsdom all
 * get the finished page. Nothing is hidden by a class or an inline style in
 * the markup; the only start state script applies is useScrollReveal's, and
 * only to an element that is still below the viewport (Reveal, RuleDraw).
 * Nothing here ever sets `visibility`: a hidden element leaves the
 * accessibility tree, the Tab order and an automated agent's reach.
 *
 * All of it is CSS. Every inner page loads this module, so the pieces that need
 * GSAP (Parallax, CountUp, ScrubDrift) are in ScrollDrift.tsx.
 */

interface HeroIntroProps {
  children: ReactNode;
  className?: string;
}

/**
 * Page-load entrance for a hero: the `<h1>` wipes up from its baseline, then
 * the direct-answer summary and anything marked `data-intro` rise in, ordered
 * by their `--i` (`staggerStyle`; the summary is 0, so give the others 1, 2...).
 *
 * The motion is CSS (the `[data-hero-intro]` rules in src/index.css), not
 * GSAP, so it starts with the first paint of the prerendered HTML instead of
 * waiting for hydration, and hydration keeps the same nodes, so it never
 * replays on markup the visitor has already seen. A client-side navigation
 * mounts new nodes, so it plays there too.
 */
export const HeroIntro = ({ children, className }: HeroIntroProps) => (
  <div data-hero-intro className={className}>
    {children}
  </div>
);

interface RevealProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'ul' | 'ol';
}

/**
 * The elements a Reveal plays: its own `data-reveal` descendants (not those of
 * a Reveal nested inside it), or the block itself when none is marked.
 */
const revealTargets = (root: HTMLElement): HTMLElement[] => {
  const marked = Array.from(root.querySelectorAll<HTMLElement>('[data-reveal]')).filter(
    (element) => element.closest('[data-reveal-scope]') === root,
  );
  return marked.length ? marked : [root];
};

/**
 * Plays once as the block is scrolled to: each descendant marked `data-reveal`
 * rises into place (the block itself when none is marked). Used for numbered
 * rows, so a list assembles line by line. The primitives inside (PhotoFrame,
 * RuleDraw) leave their own reveal out.
 *
 * A CSS reveal on the page primitives' contract (useScrollRevealTargets, the
 * `[data-reveal-scope]` rules in src/index.css): only opacity and translate
 * move, so every row stays in the accessibility tree, in the Tab order and
 * clickable before it has played (an automated agent or a screen reader finds
 * it where it is), and a row the keyboard reaches early shows at once. A row
 * on screen at load is never hidden.
 */
export const Reveal = ({ children, className, as: Tag = 'div' }: RevealProps) => {
  const ref = useRef<HTMLElement>(null);
  const parentScope = useMotionScope();
  const scope = useMemo(() => ({ ...parentScope, entrance: true }), [parentScope]);
  useScrollRevealTargets(ref, revealTargets);

  return (
    <Tag ref={ref as never} data-reveal-scope className={className}>
      <MotionScopeContext.Provider value={scope}>{children}</MotionScopeContext.Provider>
    </Tag>
  );
};

interface RuleDrawProps {
  className?: string;
}

/**
 * A hairline that draws itself from the left as it enters the viewport. Used
 * above numbered rows so a list assembles as you reach it, and beside every
 * SectionHeading eyebrow. A CSS reveal (useScrollReveal, `[data-rule-draw]` in
 * src/index.css): a rule already on screen at load stays drawn, and rules that
 * arrive together draw one after another.
 */
export const RuleDraw = ({ className = '' }: RuleDrawProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  useScrollReveal(ref, !useMotionScope().entrance);

  return (
    <span ref={ref} aria-hidden="true" data-rule-draw className={`block h-px origin-left bg-ink/20 ${className}`} />
  );
};
