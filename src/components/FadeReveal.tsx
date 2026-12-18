import { useRef, useEffect, type ReactNode, type CSSProperties, type RefObject } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useMotionDisabled } from '../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

interface FadeRevealProps {
  children: ReactNode;
  direction?: 'left' | 'right';
  delay?: number;
  className?: string;
  style?: CSSProperties;
  triggerRef?: RefObject<HTMLElement | null>;
  triggerStart?: string;
  triggerEnd?: string;
}

const FadeReveal = ({
  children,
  direction = 'left',
  delay = 0,
  className = '',
  style,
  triggerRef,
  triggerStart = 'top 82%',
  triggerEnd = 'top 50%',
}: FadeRevealProps) => {
  const ref = useRef<HTMLDivElement>(null);

  // Still on the prerender and while hydrating, so the static markup is adopted.
  const motionDisabled = useMotionDisabled();

  useEffect(() => {
    if (motionDisabled) return;

    const el = ref.current;
    if (!el) return;

    const xOffset = direction === 'right' ? 15 : -15;
    const trigger = triggerRef?.current || el;

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger,
        start: triggerStart,
        end: triggerEnd,
        scrub: true,
      },
    });

    tl.fromTo(el, { opacity: 0, x: xOffset, y: 8 }, { opacity: 1, x: 0, y: 0, delay, ease: 'power2.out' });

    return () => {
      tl.scrollTrigger?.kill();
      tl.kill();
    };
  }, [motionDisabled, direction, delay, triggerRef, triggerStart, triggerEnd]);

  // Render the final post-animation state when motion is disabled — either the
  // visitor prefers reduced motion, OR the build-time prerender crawl is running
  // (rendering `opacity: 0` here would put hidden content in the static HTML
  // AI/SEO crawlers consume, which is exactly what PR #104 was trying to prevent).
  if (motionDisabled) {
    return (
      <div className={className} style={style}>
        {children}
      </div>
    );
  }

  return (
    <div ref={ref} className={className} style={{ opacity: 0, ...style }}>
      {children}
    </div>
  );
};

export default FadeReveal;
