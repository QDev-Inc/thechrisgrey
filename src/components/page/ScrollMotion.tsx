import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { isMotionDisabled } from '../../utils/motion';
import { MotionScopeContext, useMotionScope, useScrollReveal, useScrollRevealTargets } from './scrollReveal';

gsap.registerPlugin(ScrollTrigger);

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

interface ParallaxProps {
  children: ReactNode;
  className?: string;
  /** How far the picture travels inside its frame, in percent of its height. */
  amount?: number;
}

/**
 * Scroll-linked drift for a photograph: the `<img>` inside is slightly
 * oversized and slides within its (overflow-hidden) frame as the block crosses
 * the viewport. A PhotoFrame inside keeps its wipe but leaves the image's
 * scale to this.
 */
export const Parallax = ({ children, className, amount = 6 }: ParallaxProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const parentScope = useMotionScope();
  const scope = useMemo(() => ({ ...parentScope, parallax: true }), [parentScope]);

  useEffect(() => {
    const root = ref.current;
    if (!root || isMotionDisabled()) return;

    const context = gsap.context(() => {
      gsap.fromTo(
        'img',
        { yPercent: -amount, scale: 1 + amount / 40 },
        {
          yPercent: amount,
          scale: 1 + amount / 40,
          ease: 'none',
          scrollTrigger: { trigger: root, start: 'top bottom', end: 'bottom top', scrub: 0.5 },
        },
      );
    }, root);

    return () => context.revert();
  }, [amount]);

  return (
    <div ref={ref} className={className}>
      <MotionScopeContext.Provider value={scope}>{children}</MotionScopeContext.Provider>
    </div>
  );
};

const formatCount = (n: number, decimals: number, pad: number, prefix: string, suffix: string) => {
  const [whole, fraction] = n.toFixed(decimals).split('.');
  return `${prefix}${whole.padStart(pad, '0')}${fraction ? `.${fraction}` : ''}${suffix}`;
};

interface CountUpProps {
  /** The number to land on. */
  value: number;
  decimals?: number;
  /** Left-pad the integer part with zeros to this many digits. */
  pad?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

/**
 * A statistic that counts up from zero the first time it is seen. The markup
 * always carries the final figure; a zero target is left alone.
 */
export const CountUp = ({ value, decimals = 0, pad = 0, prefix = '', suffix = '', className = '' }: CountUpProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const final = formatCount(value, decimals, pad, prefix, suffix);

  useEffect(() => {
    const el = ref.current;
    if (!el || value === 0 || isMotionDisabled()) return;

    const counter = { n: 0 };
    const write = () => {
      el.textContent = formatCount(counter.n, decimals, pad, prefix, suffix);
    };
    const context = gsap.context(() => {
      gsap.to(counter, {
        n: value,
        duration: 1.8,
        ease: 'power2.out',
        onStart: write,
        onUpdate: write,
        scrollTrigger: { trigger: el, start: 'top 90%', once: true },
      });
    });

    return () => {
      context.revert();
      el.textContent = formatCount(value, decimals, pad, prefix, suffix);
    };
  }, [value, decimals, pad, prefix, suffix]);

  return (
    <span ref={ref} className={`tabular-nums ${className}`}>
      {final}
    </span>
  );
};

interface ScrubDriftProps {
  children: ReactNode;
  /** Horizontal offset, in percent of the element's own width, at the start and end of the pass. */
  from?: number;
  to?: number;
  className?: string;
}

/**
 * Slides its content sideways as the section crosses the viewport: the
 * oversized line of display type that reads as the section's graphic.
 * Decorative movement only; the text is always present and in place without it.
 */
export const ScrubDrift = ({ children, from = 6, to = -10, className = '' }: ScrubDriftProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isMotionDisabled()) return;
    const el = ref.current;
    if (!el) return;

    const tl = gsap.timeline({
      scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: 0.6 },
    });
    tl.fromTo(el, { xPercent: from }, { xPercent: to, ease: 'none' });

    return () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, [from, to]);

  return (
    <div ref={ref} className={`will-change-transform ${className}`}>
      {children}
    </div>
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
