import { useEffect, useRef, useState, type CSSProperties, type FocusEvent } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import ViewTransitionLink from '../ViewTransitionLink';
import Icon from '../icons/Icon';
import NavBadge from '../NavBadge';
import { typography } from '../../utils/typography';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { useMotionDisabled } from '../../hooks/useReducedMotion';
import { useLenisContext } from '../../hooks/useLenis';
import { LAUNCHER_CLEARANCE_ATTRIBUTE, useLauncherClearance } from '../chat/launcherClearance';
import { navigationBadgeForPath } from '../../routes';
import {
  WORK_TRAVEL_QUERY,
  outOfStep,
  panelAt,
  railFill,
  titleMeasure,
  travelStretch,
  travelToReveal,
  type Hold,
} from './workTravel';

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
 * Where motion is allowed and the viewport is tall enough (WORK_TRAVEL_QUERY:
 * portrait phones, tablets and desktops), the "Work index" CSS in
 * src/index.css makes the band taller than the screen by the track's travel
 * and holds part of it with `position: sticky`, and this component scrubs the
 * track's `x` with a GSAP ScrollTrigger: scrolling down moves the panels right
 * to left, 01 at rest when the hold begins and 08 whole, for a moment, before
 * it lets go (travelStretch: the band holds a little longer than the travel,
 * and the track rests at both ends). From a tablet's width the whole stage
 * holds, heading included; on a phone the heading scrolls away and only the
 * row ([data-work-row]: the track and its cue) holds, under the nav, so the
 * screen is given to one panel and a peek of the next. The hold is CSS, so it
 * survives resize, anchors and scroll restoration with nothing to re-pin, and
 * the page is already its final height before this script runs; the trigger
 * writes one value, the scroller's scrollLeft. Where the hold is on the page
 * is measured from the layout (measureHold), and the travel from the track and
 * the viewport, on every ScrollTrigger refresh. On a touch screen a sideways
 * swipe on the held row scrolls the page through the same travel.
 *
 * A panel floods with ink under keyboard focus, and under a pointer only
 * while nothing is scrolling: the band is marked data-moving while the page or
 * the track scrolls, until the pointer next moves, so a mouse resting on the
 * band does not light each panel that passes under it.
 *
 * In that mode the scroller is `overflow: hidden`: the visitor cannot scroll
 * it, but the browser still can, to bring an element into view (find in page,
 * scrollIntoView, a browser agent about to click a panel), and that scroll is
 * turned into the page position that shows the same place. Focusing a panel
 * that is not wholly on screen scrolls the page to the point of the travel
 * that shows it, or the native scroller to the same place (travelToReveal),
 * and a focused panel always has the stage held around it, which keeps the
 * chat launcher in the cue's row and off the panel.
 *
 * Each panel's one link is its title, inside its heading and stretched over
 * the panel's card (stretched-link), so the link is named by the title.
 *
 * The cue under the track (01 / 08 and a rail) follows the travel, or the
 * native scroller's position. It is decoration: the list is the content.
 */
/** How long after the track last moved a pointer movement counts as the visitor's own (ms). */
const SETTLE_MS = 150;
/** How far a touch travels before it is read as a sideways or an up-and-down swipe (px). */
const SWIPE_SLOP = 8;
/** How far a released sideways swipe carries on, per px/ms of its speed (px). */
const SWIPE_GLIDE = 220;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Where the band holds, read from the layout the "Work index" CSS gives it.
 * From a tablet's width the stage is the sticky element and holds from the
 * band's top. On a phone the row is: it sticks under the nav (its `top`) once
 * the heading above it has scrolled away, for what the band has left.
 */
const measureHold = (band: HTMLElement, stage: HTMLElement, heading: HTMLElement, row: HTMLElement): Hold => {
  const bandTop = band.getBoundingClientRect().top + window.scrollY;
  const rowStyle = getComputedStyle(row);
  if (rowStyle.position !== 'sticky') return { top: bandTop, length: band.offsetHeight - stage.offsetHeight };
  const lead = heading.offsetHeight;
  return {
    top: bandTop + lead - (parseFloat(rowStyle.top) || 0),
    length: band.offsetHeight - lead - row.offsetHeight,
  };
};

export default function WorkIndex() {
  const bandRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLOListElement>(null);
  const railRef = useRef<HTMLSpanElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  // The last panel comes to rest against the right edge, where the chat
  // launcher is fixed: in the swipeable track the launcher steps aside while
  // that panel is under it. (While the band holds, the cue's row keeps the
  // two apart instead, on a phone as on a desktop.)
  const lastPanelRef = useRef<HTMLLIElement>(null);
  useLauncherClearance(lastPanelRef);
  const [current, setCurrent] = useState(0);
  const { lenis, scrollTo } = useLenisContext();
  // Read by listeners that outlive a render: Lenis arrives after the first one.
  const scroller = useRef({ scrollTo, glides: lenis !== null });
  useEffect(() => {
    scroller.current = { scrollTo, glides: lenis !== null };
  }, [lenis, scrollTo]);

  // Both are false on the server render and during hydration, so the saved
  // markup is the swipeable track for everyone; the visitor's real answer
  // follows in the next render.
  const motionDisabled = useMotionDisabled();
  const roomy = useMediaQuery(WORK_TRAVEL_QUERY);
  const travels = !motionDisabled && roomy;

  useEffect(() => {
    const band = bandRef.current;
    const stage = stageRef.current;
    const heading = headingRef.current;
    const row = rowRef.current;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!band || !stage || !heading || !row || !viewport || !track) return;

    const show = (progress: number) => {
      // A state update with the value it already holds is dropped by React.
      setCurrent(panelAt(progress, WORK.length));
      if (railRef.current) railRef.current.style.transform = `scaleX(${railFill(progress, WORK.length)})`;
    };

    // Panels do not flood under a pointer that scrolling carries them past:
    // the page's scroll (which is also the travel) or the swipeable track's.
    let movedAt = 0;
    const moving = () => {
      movedAt = performance.now();
      if (!band.hasAttribute('data-moving')) band.setAttribute('data-moving', '');
    };
    const onPointerMove = () => {
      if (band.hasAttribute('data-moving') && performance.now() - movedAt > SETTLE_MS) {
        band.removeAttribute('data-moving');
      }
    };
    band.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', moving, { passive: true });
    const stopWatchingPointer = () => {
      band.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', moving);
      band.removeAttribute('data-moving');
    };

    if (!travels) {
      const follow = () => {
        const room = viewport.scrollWidth - viewport.clientWidth;
        show(room > 0 ? viewport.scrollLeft / room : 0);
      };
      const onScroll = () => {
        moving();
        follow();
      };
      follow();
      viewport.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        viewport.removeEventListener('scroll', onScroll);
        stopWatchingPointer();
      };
    }

    // Wherever the visitor had swiped the track to before this took over.
    viewport.scrollLeft = 0;

    const travel = () => Math.max(0, track.scrollWidth - viewport.clientWidth);
    const hold = () => measureHold(band, stage, heading, row);
    const stretch = () => travelStretch(hold(), travel());

    // The travel is drawn with the scroller's own scrollLeft (the scroller is
    // `overflow: hidden` here: no swipe, wheel or key scrolls it, but a script
    // can). The page's scroll position is the one source of where the track
    // is; this writes it into the scroller, one pixel per pixel scrolled.
    let drawn = 0;
    const draw = (progress: number) => {
      drawn = progress * travel();
      viewport.scrollLeft = drawn;
      show(progress);
    };

    const context = gsap.context(() => {
      triggerRef.current = ScrollTrigger.create({
        trigger: band,
        // Page positions, measured from the layout on every refresh.
        start: () => stretch().start,
        end: () => stretch().end,
        // No smoothing of its own: Lenis already eases the scroll, and the
        // track must be exactly where the scroll position says (keyboard
        // focus, anchors and restored positions all land by position).
        onUpdate: (self) => draw(self.progress),
        onRefresh: (self) => draw(self.progress),
      });
    }, band);

    // Anything else that scrolls the scroller is the browser bringing an
    // element into view: find in page, scrollIntoView, the focus of a panel,
    // an automated click (a browser agent scrolls its target into view before
    // it clicks). Move the page to the point of the travel that shows the
    // same place, which draws the track there, so every panel can be reached
    // that way, not only by scrolling the page. A pointer pressed on the row
    // is the exception: a browser can scroll a panel cut off at the edge into
    // view as a click focuses it, and moving it then would carry it out from
    // under the click, so the scroller goes back where it was.
    let pressed = false;
    const onPointerDown = () => {
      pressed = true;
    };
    const onPointerUp = () => {
      pressed = false;
    };
    const onViewportScroll = () => {
      moving();
      const left = viewport.scrollLeft;
      // Its own write (a browser may round it to a device pixel).
      if (Math.abs(left - drawn) <= 1.5) return;
      const trigger = triggerRef.current;
      const run = travel();
      if (!trigger || pressed || run <= 0) {
        viewport.scrollLeft = drawn;
        return;
      }
      const to = trigger.start + (clamp(left, 0, run) / run) * (trigger.end - trigger.start);
      scroller.current.scrollTo(Math.round(to), { immediate: true });
      ScrollTrigger.update();
      // The page could not move (the mobile menu stops it): keep the track
      // where the page says.
      if (Math.abs(viewport.scrollLeft - drawn) > 1.5) viewport.scrollLeft = drawn;
    };
    viewport.addEventListener('scroll', onViewportScroll, { passive: true });
    viewport.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    window.addEventListener('pointercancel', onPointerUp, { passive: true });

    // ScrollTrigger measures the band once per refresh (load, a resize it
    // notices). Anything that moves or resizes the band afterwards (web fonts
    // settling the bands above it, a late image, a window made taller across
    // the height this mode starts at) would leave the travel out of step with
    // the sticky hold, so compare the trigger with the layout whenever the
    // page or the window changes size, and measure again if they differ.
    let frame = 0;
    const realign = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const trigger = triggerRef.current;
        if (trigger && outOfStep(trigger, stretch())) ScrollTrigger.refresh();
      });
    };
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(realign);
    observer?.observe(document.body);
    window.addEventListener('resize', realign);
    void document.fonts?.ready.then(realign);

    // A sideways swipe on the row scrolls the page through the travel (the
    // row's CSS leaves only up-and-down swipes to the browser). It works while
    // the stage is held, and stops at the ends of the travel.
    let swipe: {
      x: number;
      y: number;
      from: number;
      min: number;
      max: number;
      sideways: boolean | null;
      to: number;
      speed: number;
      at: number;
    } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const trigger = triggerRef.current;
      const from = window.scrollY;
      const { top, length } = hold();
      const held = from >= top - 1 && from <= top + length + 1;
      if (!trigger || !held || event.touches.length !== 1) {
        swipe = null;
        return;
      }
      const { clientX: x, clientY: y } = event.touches[0];
      swipe = {
        x,
        y,
        from,
        min: Math.min(from, trigger.start),
        max: Math.max(from, trigger.end),
        sideways: null,
        to: from,
        speed: 0,
        at: event.timeStamp,
      };
    };
    const onTouchMove = (event: TouchEvent) => {
      if (!swipe || event.touches.length !== 1) return;
      const across = swipe.x - event.touches[0].clientX;
      const down = swipe.y - event.touches[0].clientY;
      if (swipe.sideways === null) {
        if (Math.abs(across) < SWIPE_SLOP && Math.abs(down) < SWIPE_SLOP) return;
        swipe.sideways = Math.abs(across) > Math.abs(down);
      }
      if (!swipe.sideways) return;
      const to = clamp(swipe.from + across, swipe.min, swipe.max);
      const elapsed = event.timeStamp - swipe.at;
      if (elapsed > 0) swipe.speed = (to - swipe.to) / elapsed;
      swipe.to = to;
      swipe.at = event.timeStamp;
      scroller.current.scrollTo(to, { immediate: true });
      ScrollTrigger.update();
    };
    const onTouchEnd = (event: TouchEvent) => {
      const ended = swipe;
      swipe = null;
      // A finger that rested before lifting carries nothing on, and without
      // Lenis there is nothing to ease a glide with.
      if (!ended?.sideways || !scroller.current.glides || event.timeStamp - ended.at > 80) return;
      const to = clamp(ended.to + ended.speed * SWIPE_GLIDE, ended.min, ended.max);
      if (Math.abs(to - ended.to) > 1) scroller.current.scrollTo(Math.round(to));
    };
    viewport.addEventListener('touchstart', onTouchStart, { passive: true });
    viewport.addEventListener('touchmove', onTouchMove, { passive: true });
    viewport.addEventListener('touchend', onTouchEnd, { passive: true });
    viewport.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', realign);
      viewport.removeEventListener('touchstart', onTouchStart);
      viewport.removeEventListener('touchmove', onTouchMove);
      viewport.removeEventListener('touchend', onTouchEnd);
      viewport.removeEventListener('touchcancel', onTouchEnd);
      viewport.removeEventListener('scroll', onViewportScroll);
      viewport.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      stopWatchingPointer();
      triggerRef.current = null;
      // The swipeable track that takes over (reduced motion switched on, a
      // rotated phone) starts at 01.
      context.revert();
      viewport.scrollLeft = 0;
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
  // Where the page was before a focus moved it. The browser scrolls a focused
  // element into view before the focus event, and reports that scroll a frame
  // later, so at focus time this still holds the position the visitor left.
  const lastScrollY = useRef(0);
  useEffect(() => {
    const note = () => {
      lastScrollY.current = window.scrollY;
    };
    note();
    window.addEventListener('scroll', note, { passive: true });
    return () => window.removeEventListener('scroll', note);
  }, []);
  const revealFocused = (event: FocusEvent<HTMLAnchorElement>) => {
    const link = event.currentTarget;
    // A click focuses a panel that is already under the pointer: leave it be.
    if (!link.matches(':focus-visible')) return;
    const before = lastScrollY.current;
    cancelAnimationFrame(revealFrame.current);
    // After the browser's own scroll for this focus, which can move the page
    // into the hold (it centres the panel) and so move the track.
    revealFrame.current = requestAnimationFrame(() => {
      const band = bandRef.current;
      const stage = stageRef.current;
      const heading = headingRef.current;
      const row = rowRef.current;
      const viewport = viewportRef.current;
      const track = trackRef.current;
      const panel = link.closest<HTMLElement>('[data-work-panel]');
      if (!band || !stage || !heading || !row || !viewport || !track || !panel) return;
      if (document.activeElement !== link) return;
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
      const run = trigger.end - trigger.start;
      if (!(run > 0)) return;
      const { top, length } = measureHold(band, stage, heading, row);
      const pageAt = (shift: number) => trigger.start + (shift / travel) * run;
      let to: number;
      if (before < top - 1 || before > top + length + 1) {
        // Focus came into the band from above or below. The browser's own
        // focus scroll centres the title, which can carry the page part of the
        // way into the travel and shift the panels before any is chosen: enter
        // the hold at the end Tab came from instead, at rest there if the panel
        // is whole at rest, else at the point of the travel that shows it.
        const fromAbove = before < top;
        const rest = fromAbove ? 0 : travel;
        const shift = travelToReveal(place, rest, viewport.clientWidth, travel, gutter);
        if (shift !== null) to = pageAt(shift);
        else to = fromAbove ? top : top + length;
      } else {
        // From the scroll position itself: the trigger's own progress is a tick behind.
        const progress = clamp((window.scrollY - trigger.start) / run, 0, 1);
        const target = travelToReveal(place, progress * travel, viewport.clientWidth, travel, gutter);
        // A panel that is already whole still wants the stage held around it:
        // the browser's focus scroll can stop with the band only part of the
        // way in, where the launcher's corner is over the row.
        to = target === null ? clamp(window.scrollY, top, top + length) : pageAt(target);
      }
      if (Math.abs(to - window.scrollY) < 1) return;
      scrollTo(Math.round(to), { immediate: true });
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
      <div ref={stageRef} data-work-stage="" className="flex flex-col">
        <div
          ref={headingRef}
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

        {/* What holds on a phone, where the heading scrolls away above it. */}
        <div ref={rowRef} data-work-row="">
          <div ref={viewportRef} data-work-viewport="">
            <ol ref={trackRef} data-work-track="">
              {WORK.map((item, index) => (
                <li
                  key={item.link}
                  data-work-panel=""
                  {...(index === WORK.length - 1 && { ref: lastPanelRef, [LAUNCHER_CLEARANCE_ATTRIBUTE]: '' })}
                >
                  {/* The card is the panel's box; its one link is the title,
                      stretched over the card (stretched-link), so the link is
                      named by the title and the heading is not inside it. */}
                  <div
                    data-work-card=""
                    className="relative isolate flex h-full flex-col justify-between gap-6 overflow-hidden p-5 md:p-6"
                  >
                    <span aria-hidden="true" data-work-flood="" className="absolute inset-0 -z-10 bg-ink" />
                    <span className="flex items-start justify-between gap-4">
                      <span aria-hidden="true" data-work-number="" className="type-display type-outline">
                        {number(index)}
                      </span>
                      <span data-work-arrow="" className="flex shrink-0">
                        <Icon name="north_east" className="text-2xl md:text-3xl" />
                      </span>
                    </span>
                    <div>
                      <h3
                        data-work-title=""
                        className="type-display"
                        style={{ lineHeight: 0.9, '--work-measure': titleMeasure(item.title) } as CSSProperties}
                      >
                        <ViewTransitionLink
                          to={item.link}
                          onFocus={revealFocused}
                          data-work-link=""
                          className="stretched-link touch-manipulation"
                        >
                          {item.title}
                        </ViewTransitionLink>
                      </h3>
                      <p data-work-role="" className="label-mono mt-4 flex flex-wrap items-center gap-x-2.5 pt-3">
                        {item.subtitle}
                        <WorkBadge link={item.link} />
                      </p>
                    </div>
                  </div>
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
      </div>
    </section>
  );
}
