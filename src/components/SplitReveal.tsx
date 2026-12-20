import { Fragment, useEffect, useRef, type CSSProperties } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useMotionDisabled } from '../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface SplitRevealProps {
  children: string;
  /** Seconds between one word's rise and the next. */
  stagger?: number;
  /**
   * Seconds this line keeps behind another SplitReveal that started less than
   * this long before it, so two lines one scroll brings in together play in
   * reading order. A line that triggers on its own plays at once.
   */
  follow?: number;
  className?: string;
  style?: CSSProperties;
  as?: 'h2' | 'h3' | 'p' | 'span';
  /** Stable id for the rendered heading (fragment linking, VAL-AEO-005). */
  id?: string;
  /** ScrollTrigger start for the reveal: when the element's top crosses this line. */
  triggerStart?: string;
}

/** How far below its mask a word starts, in percent of its own height (clears the mask's padding). */
const HIDDEN_Y_PERCENT = 120;

/** When the most recent line started to play, in seconds (`follow` measures from it). */
let lastStartedAt = -Infinity;

/**
 * A line of type that rises into place word by word, once, the first time it
 * scrolls into view. Each word slides up inside its own clipping mask.
 *
 * The word markup is the same in every render (server, prerender, hydration,
 * reduced motion and the animated client), and its resting state is the
 * finished line, so hydration adopts the prerendered nodes without a re-layout
 * and nothing is hidden by markup. Only the effect differs: it hides the words
 * and plays them in, and it does nothing when motion is disabled or when the
 * line is already on screen, or above it, as the effect runs, so text a
 * visitor can see or has passed never disappears.
 *
 * Assistive technology reads the sentence once, from a visually hidden copy;
 * the word-split artwork is `aria-hidden` (the same pattern as the home hero's
 * `<h1>`).
 */
const SplitReveal = ({
  children,
  stagger = 0.03,
  follow = 0,
  className = '',
  style,
  as: Tag = 'span',
  id,
  triggerStart = 'top 80%',
}: SplitRevealProps) => {
  const containerRef = useRef<HTMLElement>(null);

  // True on the prerender and while hydrating, so the effect only runs once
  // the page is interactive and the visitor's real setting is known.
  const motionDisabled = useMotionDisabled();

  useEffect(() => {
    const container = containerRef.current;
    if (motionDisabled || !container) return;
    // On screen already (above the fold at load), or above it (a restored
    // scroll, a fragment landing): leave it.
    if (ScrollTrigger.isInViewport(container) || container.getBoundingClientRect().bottom < 0) return;

    const context = gsap.context(() => {
      const words = gsap.from('.split-word-inner', {
        yPercent: HIDDEN_Y_PERCENT,
        duration: 0.9,
        ease: 'power3.out',
        stagger,
        paused: true,
      });
      ScrollTrigger.create({
        trigger: container,
        start: triggerStart,
        // onEnter fires once, also when one scroll carries the line past both
        // ends of its trigger (ScrollTrigger then fires onEnter first).
        once: true,
        onEnter: () => {
          const now = performance.now() / 1000;
          const wait = Math.max(0, follow - (now - lastStartedAt));
          lastStartedAt = now + wait;
          words.delay(wait).restart(true);
        },
      });
    }, container);

    return () => context.revert();
  }, [motionDisabled, children, stagger, follow, triggerStart]);

  const words = children.trim().split(/\s+/);

  return (
    <Tag id={id} ref={containerRef as never} className={className} style={style}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <Fragment key={i}>
            {i > 0 && ' '}
            {/* The mask: top-aligned so each line keeps the parent's line box
                exactly (an overflow-hidden inline-block otherwise sits on the
                baseline and adds height), and padded with a matching negative
                margin so glyphs that overhang a tight line-height or negative
                tracking are not clipped. */}
            <span className="-mx-[0.08em] -my-[0.14em] inline-block overflow-hidden px-[0.08em] py-[0.14em] align-top">
              <span className="split-word-inner inline-block">{word}</span>
            </span>
          </Fragment>
        ))}
      </span>
    </Tag>
  );
};

export default SplitReveal;
