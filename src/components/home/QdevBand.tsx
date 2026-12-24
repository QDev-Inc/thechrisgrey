import { lazy, useEffect, useRef, useState } from 'react';
import Icon from '../icons/Icon';
import SafeCanvas from '../SafeCanvas';
import { SOCIAL_LINKS } from '../../constants/links';
import { typography } from '../../utils/typography';
import { isMotionDisabled } from '../../utils/motion';
import { checkWebGLSupport } from '../../utils/checkWebGL';

// three.js stays out of the homepage's initial transfer: the field is fetched
// only once the band is near the viewport.
const InterferenceField = lazy(() => import('./InterferenceField'));

const INK = '#f4f3ef';
const ACCENT = '#ff3120';

/** Still version of the same idea: two sets of rings crossing. Shown until (or instead of) the WebGL field. */
const StaticRings = ({ hidden }: { hidden: boolean }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 1200 600"
    preserveAspectRatio="xMidYMid slice"
    className={`pointer-events-none absolute inset-0 h-full w-full text-ink transition-opacity duration-700 ${hidden ? 'opacity-0' : 'opacity-20'}`}
    fill="none"
    stroke="currentColor"
  >
    {[60, 130, 200, 270, 340, 410, 480].map((radius) => (
      <circle key={`a${radius}`} cx="420" cy="330" r={radius} strokeWidth="1" />
    ))}
    {[60, 130, 200, 270, 340, 410].map((radius) => (
      <circle key={`b${radius}`} cx="820" cy="300" r={radius} strokeWidth="1" />
    ))}
  </svg>
);

/**
 * QDEV INC: the primary company, on its own black band. The whole band is one
 * link: the heading's text, stretched over the band. Behind the type, an interference pattern (WebGL when available and
 * motion is allowed, static rings otherwise).
 */
export function QdevBand() {
  const bandRef = useRef<HTMLElement>(null);
  const [mountField, setMountField] = useState(false);
  const [fieldReady, setFieldReady] = useState(false);

  useEffect(() => {
    const band = bandRef.current;
    if (!band || typeof IntersectionObserver === 'undefined') return;
    if (isMotionDisabled()) return;
    const mountObserver = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        mountObserver.disconnect();
        // Probed here, not on mount: the probe creates a WebGL context, which a
        // visitor who never comes near the band should not pay for at boot.
        if (checkWebGLSupport()) setMountField(true);
      },
      { rootMargin: '400px 0px' },
    );
    // An off-screen animation still restyles the page every frame, so the dot's
    // ping pauses while the band is away. Set on the node, not rendered: the
    // markup, and a page without JavaScript, keep it running.
    const pingObserver = new IntersectionObserver(([entry]) => {
      band.toggleAttribute('data-offscreen', !entry.isIntersecting);
    });
    mountObserver.observe(band);
    pingObserver.observe(band);
    return () => {
      mountObserver.disconnect();
      pingObserver.disconnect();
    };
  }, []);

  return (
    <section ref={bandRef} aria-labelledby="qdev-inc" className="band-ink relative isolate overflow-hidden">
      <StaticRings hidden={fieldReady} />
      {mountField && (
        <SafeCanvas pageName="home-interference-field">
          <InterferenceField ink={INK} accent={ACCENT} onReady={() => setFieldReady(true)} />
        </SafeCanvas>
      )}
      {/* Keeps the type legible over the brightest part of the field. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-linear-to-b from-canvas via-transparent to-canvas/70"
      />

      {/* The band's one link is its heading's text, stretched over the band
          (stretched-link): it is named "QDEV INC", and the heading is not
          inside a link. */}
      <div className="group relative px-5 pb-10 pt-14 sm:px-8 md:pb-14 md:pt-20 lg:px-12">
        <div className="flex items-center justify-between gap-6">
          <p className="label-mono flex items-center gap-3 text-ink">
            <span aria-hidden="true" className="relative flex size-2">
              <span className="absolute inline-flex size-full rounded-full bg-accent opacity-70 motion-safe:animate-ping motion-safe:in-data-offscreen:[animation-play-state:paused]" />
              <span className="relative inline-flex size-2 rounded-full bg-accent" />
            </span>
            What I&apos;m building now
          </p>
          <span aria-hidden="true" className="label-mono hidden text-muted sm:block">
            Quantum · Cloud · AI
          </span>
        </div>

        <h2
          id="qdev-inc"
          className="type-display mt-[18vw] text-[25.5vw] text-ink transition-colors duration-500 group-hover:text-accent md:mt-[11vw] lg:text-[24vw]"
          style={{ fontStretch: '72%', fontWeight: 900, lineHeight: 0.78 }}
        >
          <a
            href={SOCIAL_LINKS.qdev}
            target="_blank"
            rel="noopener noreferrer"
            className="stretched-link touch-manipulation"
          >
            QDEV INC
          </a>
        </h2>

        <div className="mt-8 flex flex-col gap-6 border-t border-ink/20 pt-6 md:mt-10 md:flex-row md:items-end md:justify-between">
          <p className="max-w-xl text-ink" style={typography.leadText}>
            Software for quantum computing developers. I&apos;m the founder and CEO, and it is where most of my work
            goes today.
          </p>
          <span className="label-mono inline-flex min-h-12 shrink-0 items-center justify-between gap-6 self-start bg-ink px-5 text-canvas transition-colors duration-300 group-hover:bg-accent md:self-auto">
            quantumdev.io
            <Icon
              name="north_east"
              className="text-base transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
            />
          </span>
        </div>
      </div>
    </section>
  );
}

export default QdevBand;
