import { useEffect, useRef, type ReactNode } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { isMotionDisabled } from '../../utils/motion';

gsap.registerPlugin(ScrollTrigger);

/**
 * Motion for the editorial inner pages (Altivum, Foundation, the book).
 *
 * Every piece here renders its final state as plain markup and lets GSAP move
 * it afterwards, so the prerendered HTML, reduced-motion visitors and jsdom all
 * get the finished page. Nothing is hidden by a class or an inline style that
 * JavaScript then has to undo.
 */

interface HeroIntroProps {
  children: ReactNode;
  className?: string;
}

/**
 * Page-load entrance for a hero: the `<h1>` wipes up from its baseline, then
 * anything marked `data-intro` (and the direct-answer summary) rises in.
 */
export const HeroIntro = ({ children, className }: HeroIntroProps) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || isMotionDisabled()) return;

    const context = gsap.context(() => {
      const intro = gsap.timeline({ defaults: { ease: 'power4.out' } });
      intro.from('h1', { yPercent: 22, clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1 });
      const followers = gsap.utils.toArray<HTMLElement>('[data-aio-summary], [data-intro]');
      if (followers.length) {
        intro.from(followers, { y: 24, autoAlpha: 0, duration: 0.8, stagger: 0.09, ease: 'power3.out' }, 0.35);
      }
    }, root);

    return () => context.revert();
  }, []);

  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
};

interface RevealProps {
  children: ReactNode;
  className?: string;
  as?: 'div' | 'ul' | 'ol';
  /** Seconds between each `data-reveal` child. */
  stagger?: number;
}

/**
 * Plays once when the block scrolls into view: each descendant marked
 * `data-reveal` rises into place in order (the block itself when none is
 * marked). Used for numbered rows, so a list assembles line by line.
 */
export const Reveal = ({ children, className, as: Tag = 'div', stagger = 0.09 }: RevealProps) => {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const root = ref.current;
    if (!root || isMotionDisabled()) return;

    const context = gsap.context(() => {
      const marked = gsap.utils.toArray<HTMLElement>('[data-reveal]');
      gsap.from(marked.length ? marked : root, {
        y: 36,
        autoAlpha: 0,
        duration: 0.9,
        ease: 'power3.out',
        stagger,
        scrollTrigger: { trigger: root, start: 'top 86%', once: true },
      });
    }, root);

    return () => context.revert();
  }, [stagger]);

  return (
    <Tag ref={ref as never} className={className}>
      {children}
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
 * the viewport.
 */
export const Parallax = ({ children, className, amount = 6 }: ParallaxProps) => {
  const ref = useRef<HTMLDivElement>(null);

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
      {children}
    </div>
  );
};

interface CountUpProps {
  /** The number to land on. */
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
}

/**
 * A statistic that counts up from zero the first time it is seen. The markup
 * always carries the final figure; a zero target is left alone.
 */
export const CountUp = ({ value, decimals = 0, prefix = '', suffix = '' }: CountUpProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const format = (n: number) => `${prefix}${n.toFixed(decimals)}${suffix}`;
  const final = format(value);

  useEffect(() => {
    const el = ref.current;
    if (!el || value === 0 || isMotionDisabled()) return;

    const counter = { n: 0 };
    const write = () => {
      el.textContent = `${prefix}${counter.n.toFixed(decimals)}${suffix}`;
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
      el.textContent = `${prefix}${value.toFixed(decimals)}${suffix}`;
    };
  }, [value, decimals, prefix, suffix]);

  return (
    <span ref={ref} className="tabular-nums">
      {final}
    </span>
  );
};
