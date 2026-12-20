import { useEffect, useRef, useState, type CSSProperties, type FocusEvent } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import NavBadge from '../NavBadge';
import { slugify } from '../../utils/slugify';
import { typography } from '../../utils/typography';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useMotionDisabled } from '../../hooks/useReducedMotion';
import { useLenisContext } from '../../hooks/useLenis';
import { LAUNCHER_CLEARANCE_ATTRIBUTE, useLauncherClearance } from '../chat/launcherClearance';
import { navigationBadgeForPath } from '../../routes';
import { WORK_TRAVEL_QUERY, panelAt, railFill, travelToReveal } from './workTravel';

gsap.registerPlugin(ScrollTrigger);

/**
 * The index of everything else on the site. QDEV INC has its own band directly
 * above this one, so it is not repeated here. Altivum stays listed, after the
 * personal and media work.
 *
 * A panel whose page carries a navigation badge (Blueprint: "Soon") shows the
 * same badge beside its role, read from NAVIGATION_CONFIG in src/routes.ts so
 * the homepage and the menus always agree.
 */
const WORK: readonly { title: string; subtitle: string; link: string }[] = [
  { title: 'Personal Biography', subtitle: 'Christian Perez', link: '/about' },
  { title: 'The Vector Podcast', subtitle: 'Host', link: '/podcast' },
  { title: 'Beyond the Assessment', subtitle: 'Author', link: '/beyond-the-assessment' },
  { title: 'Claude', subtitle: 'Applied AI Engineer', link: '/claude' },
  { title: 'Amazon Web Services', subtitle: 'AWS Community Builder (AI Engineering)', link: '/aws' },
  { title: 'Altivum Inc', subtitle: 'Founder & CEO', link: '/altivum' },
  { title: 'The Altivum Foundation', subtitle: 'Founder & President', link: '/foundation' },
  { title: 'thechrisgrey Blueprint', subtitle: 'Architect', link: '/blueprint' },
];

const number = (index: number) => String(index + 1).padStart(2, '0');

/** The navigation badge of a panel's page ("Soon"), if it has one. */
const WorkBadge = ({ link }: { link: string }) => {
  const badge = navigationBadgeForPath(link);
  return badge ? <NavBadge badge={badge} /> : null;
};

// The flood and the type that crosses it share one curve (expo.out).
const EASE = 'duration-500 ease-[cubic-bezier(0.19,1,0.22,1)]';
// Type that turns to the page colour when its panel floods with ink.
const FLOODED = 'group-hover:text-canvas group-focus-visible:text-canvas';

/**
 * The homepage's work index: one black-and-white band whose eight entries are
 * panels in a horizontal track. Text only: a number, the title at display
 * scale, the role, an arrow. Every panel is one link to its page.
 *
 * The markup is always the same: a heading, then an ordered list in a native
 * horizontal scroller with scroll snap. That is what the server render, the
 * prerender crawl, reduced motion, a short viewport and a page without
 * JavaScript get, and it needs no script: swipe, drag the scrollbar, or Tab
 * (the browser scrolls a focused panel into view).
 *
 * Where motion is allowed and the viewport is tall enough (WORK_TRAVEL_QUERY),
 * the "Work index" CSS in src/index.css makes the band taller than the screen
 * by the track's travel and holds its stage with `position: sticky`, and this
 * component scrubs the track's `x` with a GSAP ScrollTrigger: scrolling down
 * moves the panels right to left, 01 at rest when the band arrives and 08
 * whole when it lets go. The hold is CSS, so it survives resize, anchors and
 * scroll restoration with nothing to re-pin, and the page is already its
 * final height before this script runs; GSAP writes one transform. The travel
 * is measured from the track and the viewport on every ScrollTrigger refresh.
 *
 * In that mode the scroller is `overflow: clip`, so keyboard focus cannot
 * scroll it. Focusing a panel that is not wholly on screen scrolls the page to
 * the point of the travel that shows it, or the native scroller to the same
 * place (travelToReveal).
 *
 * The cue under the track (01 / 08 and a rail) follows the travel, or the
 * native scroller's position. It is decoration: the list is the content.
 */
export default function WorkIndex() {
  const bandRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  const railRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  // The last panel comes to rest against the right edge, where the chat
  // launcher is fixed: in the swipeable track the launcher steps aside while
  // that panel is under it. (While the band holds, the cue's row keeps the
  // two apart instead.)
  const lastPanelRef = useRef<HTMLLIElement>(null);
  useLauncherClearance(lastPanelRef);
  const [current, setCurrent] = useState(0);
  const { scrollTo } = useLenisContext();

  // Both are false on the server render and during hydration, so the saved
  // markup is the swipeable track for everyone; the visitor's real answer
  // follows in the next render.
  const motionDisabled = useMotionDisabled();
  const roomy = useMediaQuery(WORK_TRAVEL_QUERY);
  const travels = !motionDisabled && roomy;

  useEffect(() => {
    const band = bandRef.current;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!band || !viewport || !track) return;

    const show = (progress: number) => {
      // A state update with the value it already holds is dropped by React.
      setCurrent(panelAt(progress, WORK.length));
      if (railRef.current) railRef.current.style.transform = `scaleX(${railFill(progress, WORK.length)})`;
    };

    if (!travels) {
      const onScroll = () => {
        const room = viewport.scrollWidth - viewport.clientWidth;
        show(room > 0 ? viewport.scrollLeft / room : 0);
      };
      onScroll();
      viewport.addEventListener('scroll', onScroll, { passive: true });
      return () => viewport.removeEventListener('scroll', onScroll);
    }

    // Wherever the visitor had swiped the track to before this took over.
    viewport.scrollLeft = 0;

    const context = gsap.context(() => {
      const tween = gsap.to(track, {
        x: () => -Math.max(0, track.scrollWidth - viewport.clientWidth),
        ease: 'none',
        scrollTrigger: {
          trigger: band,
          start: 'top top',
          end: 'bottom bottom',
          // No smoothing of its own: Lenis already eases the scroll, and the
          // track must be exactly where the scroll position says (keyboard
          // focus, anchors and restored positions all land by position).
          scrub: true,
          invalidateOnRefresh: true,
          onUpdate: (self) => show(self.progress),
          onRefresh: (self) => show(self.progress),
        },
      });
      triggerRef.current = tween.scrollTrigger ?? null;
    }, band);

    // ScrollTrigger measures the band's place on the page once per refresh
    // (load, resize). Anything that moves the band afterwards (web fonts
    // settling the bands above it, a late image) would leave the travel out of
    // step with the sticky hold, so measure again when the page's height
    // changes and the band is no longer where the trigger thinks it starts.
    let frame = 0;
    const realign = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const trigger = triggerRef.current;
        if (!trigger) return;
        const top = band.getBoundingClientRect().top + window.scrollY;
        if (Math.abs(top - trigger.start) > 1) ScrollTrigger.refresh();
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(realign);
    observer?.observe(document.body);
    void document.fonts?.ready.then(realign);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      triggerRef.current = null;
      // Clears the track's inline transform too, so the swipeable track that
      // takes over (reduced motion switched on, a rotated phone) starts at 01.
      context.revert();
      show(0);
    };
  }, [travels]);

  /**
   * Shows the whole of a panel focused from the keyboard. Browsers scroll a
   * focused element into view only when none of it is showing, so a panel cut
   * off at the edge would keep its ring half off screen; and where the track
   * travels, nothing but the page's scroll position can move it.
   */
  const revealFrame = useRef(0);
  useEffect(() => () => cancelAnimationFrame(revealFrame.current), []);
  const revealFocused = (event: FocusEvent<HTMLAnchorElement>) => {
    const link = event.currentTarget;
    // A click focuses a panel that is already under the pointer: leave it be.
    if (!link.matches(':focus-visible')) return;
    cancelAnimationFrame(revealFrame.current);
    // After the browser's own scroll for this focus, which can move the page
    // into the hold (it centres the panel) and so move the track.
    revealFrame.current = requestAnimationFrame(() => {
      const viewport = viewportRef.current;
      const track = trackRef.current;
      const panel = link.parentElement;
      if (!viewport || !track || !panel || document.activeElement !== link) return;
      const travel = track.scrollWidth - viewport.clientWidth;
      if (travel <= 0) return;
      const gutter = (track.firstElementChild as HTMLElement | null)?.offsetLeft ?? 0;
      const place = { left: panel.offsetLeft, width: panel.offsetWidth };

      const trigger = triggerRef.current;
      if (!trigger) {
        // The native scroller: move it, not the page.
        const target = travelToReveal(place, viewport.scrollLeft, viewport.clientWidth, travel, gutter);
        if (target !== null) viewport.scrollLeft = target;
        return;
      }
      const hold = trigger.end - trigger.start;
      if (!(hold > 0)) return;
      // From the scroll position itself: the trigger's own progress is a tick behind.
      const progress = Math.min(1, Math.max(0, (window.scrollY - trigger.start) / hold));
      const target = travelToReveal(place, progress * travel, viewport.clientWidth, travel, gutter);
      if (target === null) return;
      scrollTo(Math.round(trigger.start + (target / travel) * hold), { immediate: true });
      // Draw the track there now, not on the next tick: the focus ring is
      // already painted on the panel.
      ScrollTrigger.update();
    });
  };

  return (
    <section
      ref={bandRef}
      id="work"
      aria-labelledby="work-service-ideas"
      data-work-band=""
      data-travel={travels ? 'on' : undefined}
      style={{ '--work-count': WORK.length } as CSSProperties}
      className="bg-canvas"
    >
      <div data-work-stage="" className="flex flex-col">
        <div
          data-work-heading=""
          className="grid shrink-0 gap-x-10 gap-y-4 px-5 pb-6 pt-10 sm:px-8 md:pb-8 md:pt-12 lg:grid-cols-12 lg:items-end lg:px-12"
        >
          <h2
            id="work-service-ideas"
            className="type-display text-display-md text-ink lg:col-span-8"
            style={{ lineHeight: 0.84 }}
          >
            Work, service{' '}
            <em className="font-serif font-normal normal-case italic tracking-normal text-accent">&amp;</em> ideas
          </h2>
          <p className="max-w-md text-muted lg:col-span-4 lg:justify-self-end" style={typography.bodyText}>
            The companies, community work, and conversations that connect my experience in service with the systems I
            build today.
          </p>
        </div>

        <div ref={viewportRef} data-work-viewport="">
          <ol ref={trackRef} data-work-track="">
            {WORK.map((item, index) => (
              <li
                key={item.link}
                data-work-panel=""
                {...(index === WORK.length - 1 && { ref: lastPanelRef, [LAUNCHER_CLEARANCE_ATTRIBUTE]: '' })}
              >
                <ViewTransitionLink
                  to={item.link}
                  onFocus={revealFocused}
                  className="group relative isolate flex h-full flex-col justify-between gap-6 overflow-hidden p-5 md:p-6 touch-manipulation"
                >
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 -z-10 origin-bottom scale-y-0 bg-ink transition-transform ${EASE} group-hover:scale-y-100 group-focus-visible:scale-y-100`}
                  />
                  <span className="relative flex items-start justify-between gap-4">
                    <span
                      aria-hidden="true"
                      data-work-number=""
                      className="type-display type-outline transition-[-webkit-text-stroke-color] duration-300 [--outline-color:var(--color-edge)] group-hover:[--outline-color:var(--color-canvas)] group-focus-visible:[--outline-color:var(--color-canvas)]"
                    >
                      {number(index)}
                    </span>
                    <Icon
                      name="north_east"
                      className={`shrink-0 text-2xl text-ink transition-[color,transform] ${EASE} group-hover:rotate-45 ${FLOODED} md:text-3xl`}
                    />
                  </span>
                  <span className="relative block">
                    <h3
                      id={slugify(item.title)}
                      data-work-title=""
                      className={`type-display text-ink transition-colors duration-300 ${FLOODED}`}
                      style={{ lineHeight: 0.9 }}
                    >
                      {item.title}
                    </h3>
                    <p
                      className={`label-mono mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-edge pt-3 text-muted transition-colors duration-300 group-hover:border-canvas/40 group-focus-visible:border-canvas/40 ${FLOODED}`}
                    >
                      {item.subtitle}
                      <WorkBadge link={item.link} />
                    </p>
                  </span>
                </ViewTransitionLink>
              </li>
            ))}
          </ol>
        </div>

        <div aria-hidden="true" data-work-cue="" className="flex shrink-0 items-center gap-4 px-5 sm:px-8 lg:px-12">
          <span className="label-mono shrink-0 text-ink">
            <span className="text-accent">{number(current)}</span> / {number(WORK.length - 1)}
          </span>
          <span className="relative block h-px flex-1 bg-edge">
            <span
              ref={railRef}
              className="absolute inset-0 origin-left bg-ink"
              style={{ transform: `scaleX(${railFill(0, WORK.length)})` }}
            />
          </span>
        </div>
      </div>
    </section>
  );
}
