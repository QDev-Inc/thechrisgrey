import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useMotionDisabled } from '../../hooks/useReducedMotion';

gsap.registerPlugin(ScrollTrigger);

const CREDENTIALS = [
  'Green Beret · 18D',
  'Bronze Star',
  '12× AWS Certified',
  'AWS Community Builder',
  'Author',
  'Host · The Vector Podcast',
] as const;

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

/**
 * The credentials as a running line of display type under the hero. The line
 * travels on its own and takes its speed and direction from the scroll: scroll
 * down and it runs left, scroll up and it turns around. Still (and wrapped) when
 * motion is disabled; the repeated runs are hidden from assistive technology.
 */
export default function CredentialMarquee() {
  const trackRef = useRef<HTMLDivElement>(null);
  // Still on the prerender and while hydrating (see useMotionDisabled).
  const still = useMotionDisabled();

  useEffect(() => {
    const track = trackRef.current;
    if (!track || still) return;

    const context = gsap.context(() => {
      const loop = gsap.to(track, { xPercent: -50, duration: 32, ease: 'none', repeat: -1 });
      // Start deep into the repeats so the line has room to run backwards.
      loop.totalTime(loop.duration() * 200);
      const settle = gsap.quickTo(loop, 'timeScale', { duration: 0.6, ease: 'power2.out' });
      ScrollTrigger.create({
        trigger: track,
        start: 'top bottom',
        end: 'bottom top',
        onUpdate: (self) => {
          const velocity = self.getVelocity();
          const direction = velocity < 0 ? -1 : 1;
          settle(direction * Math.min(1 + Math.abs(velocity) / 350, 6));
        },
      });
    }, track);

    return () => context.revert();
  }, [still]);

  return (
    <div
      aria-label="Credentials"
      role="group"
      className="band-ink type-display overflow-hidden border-y border-ink/15 py-4 text-[clamp(2.25rem,6.5vw,5.25rem)] text-ink md:py-5"
      style={{ lineHeight: 1 }}
    >
      {still ? (
        <div className="px-5 sm:px-8 lg:px-12 [&>ul]:flex-wrap [&>ul]:gap-y-2">
          <Run />
        </div>
      ) : (
        <div ref={trackRef} className="flex w-max whitespace-nowrap will-change-transform">
          <Run />
          <Run hidden />
          <Run hidden />
          <Run hidden />
        </div>
      )}
    </div>
  );
}
