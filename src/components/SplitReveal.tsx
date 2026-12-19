import { Fragment, useEffect, useRef, type CSSProperties } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useMotionDisabled } from '../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface SplitRevealProps {
  children: string;
  /** Seconds between one word's rise and the next. */
  stagger?: number;
  /** Seconds to wait after the trigger before the first word moves. */
  delay?: number;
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

/**
 * A line of type that rises into place word by word, once, the first time it
 * scrolls into view. Each word slides up inside its own clipping mask.
 *
 * The word markup is the same in every render (server, prerender, hydration,
 * reduced motion and the animated client), and its resting state is the
 * finished line, so hydration adopts the prerendered nodes without a re-layout
 * and nothing is hidden by markup. Only the effect differs: it hides the words
 * and plays them in, and it does nothing when motion is disabled or when the
 * line is already on screen as the effect runs, so text a visitor can see
 * never disappears.
 *
 * Assistive technology reads the sentence once, from a visually hidden copy;
 * the word-split artwork is `aria-hidden` (the same pattern as the home hero's
 * `<h1>`).
 */
const SplitReveal = ({
  children,
  stagger = 0.03,
  delay = 0,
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
    // On screen already (above the fold at load, or restored scroll): leave it.
    if (ScrollTrigger.isInViewport(container)) return;

    const context = gsap.context(() => {
      gsap.from('.split-word-inner', {
        yPercent: HIDDEN_Y_PERCENT,
        duration: 0.9,
        ease: 'power3.out',
        stagger,
        delay,
        scrollTrigger: { trigger: container, start: triggerStart, once: true },
      });
    }, container);

    return () => context.revert();
  }, [motionDisabled, children, stagger, delay, triggerStart]);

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
