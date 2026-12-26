import { useEffect, useRef, useState } from 'react';
import { gsap, ScrollTrigger } from '../../utils/gsap';
import { useMotionDisabled } from '../../hooks/useReducedMotion';

const CREDENTIALS = [
  'Green Beret · 18D',
  'Bronze Star',
  '12× AWS Certified',
  'AWS Community Builder',
  'Author',
  'Host · The Vector Podcast',
] as const;

/** Seconds after the last scroll update before the line eases back to its own pace. */
const SETTLE_DELAY = 0.2;

const Run = ({ hidden = false }: { hidden?: boolean }) => (
  <ul aria-hidden={hidden || undefined} className="flex shrink-0 items-center">
    {CREDENTIALS.map((item, index) => (
      <li key={item} className="flex items-center">
        <span className={index % 2 === 1 ? 'type-outline' : undefined}>{item}</span>
        <span aria-hidden="true" className="mx-[0.45em] inline-block size-[0.22em] rotate-45 bg-accent" />
      </li>
    ))}
  </ul>
);

/** Whether focus on `element` is keyboard focus, as the browser's :focus-visible heuristic decides. */
function isFocusVisible(element: Element): boolean {
  try {
    return element.matches(':focus-visible');
  } catch {
    // No :focus-visible (Safari before 15.4), where a click does not focus a button either.
    return true;
  }
}

/** Why the line is held still. It runs only while none of these is true. */
type Holds = { offscreen: boolean; hover: boolean; focus: boolean; chosen: boolean };

/**
 * The credentials as a running line of display type under the hero. The line
 * travels on its own and takes its speed and direction from the scroll: scroll
 * down and it runs left, scroll up and it turns around, and it eases back to
 * its own pace shortly after the scrolling stops.
 *
 * It stops while it is off screen, while a mouse rests on it, while keyboard
 * focus is on its Pause toggle (the keyboard's way of resting on it, so the
 * line holds still to be read), and whenever the visitor presses that toggle
 * (WCAG 2.2.2: motion that lasts more than five seconds must be possible to
 * pause). Pressing the toggle is an explicit choice, so it supersedes the
 * focus hold: the line then runs or stops as the toggle says, even while the
 * toggle keeps focus. Still (and wrapped, with no toggle)
 * when motion is disabled; the repeated runs are hidden from assistive
 * technology. Every other credential is drawn in outline (type-outline), in
 * the band's ink.
 */
export default function CredentialMarquee() {
  const trackRef = useRef<HTMLDivElement>(null);
  // Still on the prerender and while hydrating (see useMotionDisabled).
  const still = useMotionDisabled();
  const [paused, setPaused] = useState(false);
  const holds = useRef<Holds>({ offscreen: false, hover: false, focus: false, chosen: false });
  const apply = useRef<() => void>(() => {});

  useEffect(() => {
    const track = trackRef.current;
    if (!track || still) return;
    const hold = holds.current;

    let rest: gsap.core.Tween | undefined;
    const context = gsap.context(() => {
      const loop = gsap.to(track, { xPercent: -50, duration: 32, ease: 'none', repeat: -1 });
      // Start deep into the repeats so the line has room to run backwards.
      loop.totalTime(loop.duration() * 200);
      apply.current = () => {
        const { offscreen, hover, focus, chosen } = hold;
        loop.paused(offscreen || hover || focus || chosen);
      };

      const settle = gsap.quickTo(loop, 'timeScale', { duration: 0.6, ease: 'power2.out' });
      let direction = 1;
      ScrollTrigger.create({
        trigger: track,
        start: 'top bottom',
        end: 'bottom top',
        // Runs only while some of it is on screen.
        onRefresh: (self) => {
          hold.offscreen = !self.isActive;
          apply.current();
        },
        onToggle: (self) => {
          hold.offscreen = !self.isActive;
          apply.current();
        },
        onUpdate: (self) => {
          const velocity = self.getVelocity();
          if (velocity !== 0) direction = velocity < 0 ? -1 : 1;
          settle(direction * Math.min(1 + Math.abs(velocity) / 350, 6));
          // onUpdate stops with the scroll, so the last (fast) speed would stick.
          rest?.kill();
          rest = gsap.delayedCall(SETTLE_DELAY, () => settle(direction));
        },
      });
    }, track);

    const hoverHold = (hover: boolean) => (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      hold.hover = hover;
      apply.current();
    };
    const onEnter = hoverHold(true);
    const onLeave = hoverHold(false);
    track.addEventListener('pointerenter', onEnter);
    track.addEventListener('pointerleave', onLeave);

    return () => {
      track.removeEventListener('pointerenter', onEnter);
      track.removeEventListener('pointerleave', onLeave);
      rest?.kill();
      context.revert();
      hold.hover = false;
      hold.focus = false;
      apply.current = () => {};
    };
  }, [still]);

  useEffect(() => {
    holds.current.chosen = paused;
    apply.current();
  }, [paused]);

  return (
    <div
      aria-label="Credentials"
      role="group"
      className="band-ink type-display relative overflow-hidden border-y border-ink/15 py-4 text-[clamp(2.25rem,6.5vw,5.25rem)] md:py-5"
      style={{ lineHeight: 1 }}
    >
      {still ? (
        // text-ink sits on the children: on the band element itself the
        // (unlayered) band-ink rule's muted colour would win over the utility.
        // Until hydration, motion visitors get it on one line, the height of the
        // running one (data-still-run in index.css), so the page below stays put.
        <div data-still-run className="px-5 text-ink sm:px-8 lg:px-12 [&>ul]:flex-wrap [&>ul]:gap-y-2">
          <Run />
        </div>
      ) : (
        <>
          {/* On paper the line stands still and wraps once (data-credential-track
              and data-print in src/print.css). */}
          <div
            ref={trackRef}
            data-credential-track
            className="flex w-max whitespace-nowrap text-ink will-change-transform"
          >
            <Run />
            <Run hidden />
            <Run hidden />
            <Run hidden />
          </div>
          {/* The toggle keeps one label and reports its state through
              aria-pressed (a toggle whose label flips between Pause and Play
              would announce a contradiction); the glyph shows what a press
              does next. It sits over the line, not inside it, so resting the
              mouse on it does not count as hovering the line. Docked on its
              own panel, so the running type stops at a straight hairline
              instead of showing through beside the button. */}
          <div
            data-print="hide"
            className="absolute inset-y-0 right-0 flex items-center border-l border-ink/15 bg-canvas px-3 sm:px-5"
          >
            <button
              type="button"
              aria-label="Pause the credential line"
              aria-pressed={paused}
              onFocus={(event) => {
                // Keyboard focus only: the focus a click gives the button
                // (Chromium, Firefox) is not :focus-visible, and Safari gives
                // none, so neither holds the line.
                if (isFocusVisible(event.currentTarget)) {
                  holds.current.focus = true;
                  apply.current();
                }
              }}
              onBlur={() => {
                holds.current.focus = false;
                apply.current();
              }}
              onClick={() => {
                // The visitor's choice supersedes the focus hold; the paused
                // effect below applies the result.
                holds.current.focus = false;
                setPaused((value) => !value);
              }}
              className="label-mono flex min-h-12 items-center gap-2.5 border border-ink/30 bg-canvas px-4 text-ink transition-colors hover:border-accent hover:text-accent aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-canvas touch-manipulation"
            >
              {paused ? (
                <span aria-hidden="true" className="size-2.5 bg-current [clip-path:polygon(0_0,100%_50%,0_100%)]" />
              ) : (
                <span aria-hidden="true" className="flex h-2.5 gap-[3px]">
                  <span className="w-[3px] bg-current" />
                  <span className="w-[3px] bg-current" />
                </span>
              )}
              Pause
            </button>
          </div>
        </>
      )}
    </div>
  );
}
