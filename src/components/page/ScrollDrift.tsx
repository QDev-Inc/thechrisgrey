import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { gsap } from '../../utils/gsap';
import { isMotionDisabled } from '../../utils/motion';
import { MotionScopeContext, useMotionScope } from './scrollReveal';

/**
 * The scroll-driven pieces that run on GSAP. Import this module only from a
 * page that uses them: it puts GSAP on that page's boot path. As in
 * ScrollMotion.tsx, the markup is always the finished page, and with motion
 * disabled nothing moves.
 */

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
