import type Lenis from 'lenis';
import { onScrollKit } from './scrollKit';

const FRAME_MS = 1000 / 60;

/**
 * Steps a Lenis instance. Returns the teardown.
 *
 * Without GSAP on the page, Lenis runs on its own requestAnimationFrame clock,
 * which sleeps whenever no smooth scroll is in progress: a clock that never
 * stops cost about 4% of a phone's main thread on a page nobody was touching.
 * Every smooth scroll starts in `lenis.scrollTo` (Lenis's own wheel handler
 * calls it too), so wrapping that one method is enough to wake the clock.
 *
 * When a page brings GSAP in, the instance moves to GSAP's ticker for good, so
 * scrubbed animations and the scroll position advance on the same tick. It
 * does not sleep there: ScrollTrigger keeps a frame loop of its own running.
 */
export function runLenisClock(lenis: Lenis): () => void {
  let frame = 0;
  let sleeping = true;
  let detachTicker: (() => void) | undefined;

  const step = (time: number) => {
    lenis.raf(time);
    // The step may have ended this clock (teardown, or GSAP arriving).
    if (sleeping) return;
    if (lenis.isScrolling === 'smooth') frame = requestAnimationFrame(step);
    else sleeping = true;
  };
  const sleep = () => {
    cancelAnimationFrame(frame);
    sleeping = true;
  };

  const wake = () => {
    if (!sleeping || detachTicker) return;
    // Lenis measures each step from the time of the last one. Dating that one a
    // frame ago makes the first step after a sleep an ordinary one: not a jump
    // across the whole sleep, and not a step backwards when the frame's
    // timestamp is earlier than the input event that woke the clock.
    lenis.raf(performance.now() - FRAME_MS);
    sleeping = false;
    frame = requestAnimationFrame(step);
  };

  const scrollTo = lenis.scrollTo.bind(lenis);
  lenis.scrollTo = (...args) => {
    wake();
    scrollTo(...args);
  };

  const unsubscribe = onScrollKit(({ gsap, ScrollTrigger }) => {
    sleep();
    // GSAP's ticker counts from its own start, not the page's. A zero time
    // makes Lenis measure from the ticker's next tick.
    lenis.time = 0;
    // Scrub-linked reveals read Lenis's animated scroll position (not native
    // scroll), and both run off GSAP's single ticker clock, which removes the
    // scrub lag on the homepage.
    lenis.on('scroll', ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    detachTicker = () => {
      gsap.ticker.remove(tick);
      lenis.off('scroll', ScrollTrigger.update);
    };
    ScrollTrigger.refresh();
  });

  return () => {
    unsubscribe();
    sleep();
    detachTicker?.();
    lenis.scrollTo = scrollTo;
  };
}
