import {
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FocusEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import SafeCanvas from '../SafeCanvas';
import { checkWebGLSupport } from '../../utils/checkWebGL';
import { isPrerender } from '../../utils/prerender';
import Icon from '../icons/Icon';
import SmeeGlyph from './SmeeGlyph';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { focusRingBox, keyboardFocusedControl } from '../../utils/keyboardFocus';
import { launcherClearanceRegions, overlapsAny, subscribeLauncherClearance } from './launcherClearance';

const SmeeMascot = lazy(() => import('./SmeeMascot'));

interface ChatWidgetButtonProps {
  isOpen: boolean;
  onClick: () => void;
}

const PLATFORM_IDLE: React.CSSProperties = {
  background:
    'radial-gradient(ellipse at center, color-mix(in oklab, var(--color-accent) 50%, transparent) 0%, color-mix(in oklab, var(--color-accent) 15%, transparent) 50%, transparent 100%)',
  boxShadow:
    '0 0 12px 4px color-mix(in oklab, var(--color-accent) 20%, transparent), 0 0 24px 8px color-mix(in oklab, var(--color-accent) 8%, transparent)',
};

const PLATFORM_ACTIVE: React.CSSProperties = {
  background:
    'radial-gradient(ellipse at center, color-mix(in oklab, var(--color-accent) 70%, transparent) 0%, color-mix(in oklab, var(--color-accent) 30%, transparent) 50%, transparent 100%)',
  boxShadow:
    '0 0 16px 6px color-mix(in oklab, var(--color-accent) 40%, transparent), 0 0 32px 12px color-mix(in oklab, var(--color-accent) 15%, transparent)',
};

// Static, WebGL-free stand-in for the 3D mascot: shown on unsupported GPUs,
// during the prerender crawl, while the deferred three.js chunk is still in
// flight, and if the 3D mount throws or loses its context. It carries only
// the drawing (or the close mark) — the launcher's chrome (platform, glow, open-state cue) is rendered by
// ChatWidgetButton around BOTH branches, so the button reads identically
// whichever one is on screen.
const MascotFallback = ({ isOpen }: { isOpen: boolean }) => (
  <div data-testid="mascot-fallback" className="w-full h-full flex items-center justify-center">
    {isOpen ? (
      <Icon name="close" className="text-accent text-3xl" />
    ) : (
      <SmeeGlyph className="h-full w-full text-accent" />
    )}
  </div>
);

// Space kept between the launcher and a page's own controls.
const CLEARANCE_GAP = 8;

// Wait before loading the mascot after a close, where requestIdleCallback is missing.
const MASCOT_IDLE_FALLBACK_MS = 500;

/** ChatWidget's wrapper: the launcher and, while it is open, the panel. */
const CHAT_WIDGET_SELECTOR = '[data-vt-persist="chat-widget"]';

/**
 * The control the keyboard is on (keyboardFocus.ts), when it is one the
 * launcher could be drawn over: any but the chat widget's own.
 */
function keyboardStopOutsideWidget(anchor: HTMLElement): HTMLElement | SVGElement | null {
  const control = keyboardFocusedControl();
  return control && !(anchor.closest(CHAT_WIDGET_SELECTOR) ?? anchor).contains(control) ? control : null;
}

/**
 * `covers`: whether the launcher at `anchorRef` overlaps something it must
 * keep clear of, true or false once measured, null before the first
 * measurement. That is a region a page reserved with useLauncherClearance
 * (launcherClearance.ts), or the control the keyboard has focused. A page
 * reserves its forms and corner actions; any other link or button can still be
 * parked in the launcher's corner by Tab on a phone, or on a desktop zoomed to
 * 400%, where the launcher covered it and its focus ring (WCAG 2.4.11). The
 * focused control is kept clear for as long as it holds focus, like a region.
 * What is kept clear is the box its focus ring is drawn round: for a link that
 * covers its card (a /links row, a blog card) that is the card, not the title.
 *
 * `tabStop`: Tab is leaving a focused control the launcher stepped aside for,
 * so for this frame the launcher has to be a stop again (see handleKeyDown).
 *
 * null is also the server snapshot, so the prerendered launcher and the first
 * client render agree (the hydration rule). The launcher does nothing before
 * hydration anyway, so it waits for the measurement rather than painting over
 * the home hero's CTAs and then stepping aside.
 *
 * It listens to scroll (the page's, and any scroller's inside it) and resize
 * only while there is something to keep clear of, so every other page pays
 * nothing per scroll frame. Besides scroll and resize, the launcher's own box
 * moves when the consent strip changes the body's padding (--consent-bottom),
 * and a region moves when its entrance animation ends; a ResizeObserver on
 * <body> and an animationend listener catch those. The observer also watches
 * each region, so one that grows where it stands (the /contact form gaining
 * its speaking fields) is measured without a scroll.
 */
function useLauncherClearanceState(anchorRef: RefObject<HTMLElement | null>): {
  covers: boolean | null;
  tabStop: boolean;
} {
  const [covers, setCovers] = useState<boolean | null>(null);
  const [tabStop, setTabStop] = useState(false);

  useEffect(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;

    // The keyboard-focused control being kept clear, if any, and the box its
    // focus ring is drawn round.
    let keyboardStop: HTMLElement | SVGElement | null = null;
    let keyboardStopBox: Element | null = null;
    const hold = (control: HTMLElement | SVGElement | null) => {
      keyboardStop = control;
      keyboardStopBox = control && focusRingBox(control);
    };
    const reserved = () => {
      const regions = launcherClearanceRegions();
      return keyboardStopBox ? [...regions, keyboardStopBox] : regions;
    };

    let frame = 0;
    // Whether the focused control itself was under the launcher when last
    // measured, for the key handler below.
    let stopCovered = false;
    const measure = () => {
      frame = 0;
      const box = anchor.getBoundingClientRect();
      const under = (elements: Element[]) =>
        overlapsAny(
          box,
          elements.map((element) => element.getBoundingClientRect()),
          CLEARANCE_GAP,
        );
      stopCovered = keyboardStopBox !== null && under([keyboardStopBox]);
      setCovers(stopCovered || under(launcherClearanceRegions()));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };

    const resizeObserver = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule);
    let watching = false;
    const watch = (on: boolean) => {
      if (on === watching) return;
      watching = on;
      if (on) {
        // Captured, so a region moving inside a scroller of its own (the home
        // work index's track) is measured too: scroll events do not bubble.
        window.addEventListener('scroll', schedule, { passive: true, capture: true });
        window.addEventListener('resize', schedule);
        document.addEventListener('animationend', schedule);
      } else {
        window.removeEventListener('scroll', schedule, { capture: true });
        window.removeEventListener('resize', schedule);
        document.removeEventListener('animationend', schedule);
        resizeObserver?.disconnect();
      }
    };

    const sync = () => {
      const elements = reserved();
      watch(elements.length > 0);
      if (resizeObserver && elements.length > 0) {
        resizeObserver.disconnect();
        // The border box: the consent strip changes only the body's padding,
        // which leaves the content box (the default) as it was.
        resizeObserver.observe(document.body, { box: 'border-box' });
        elements.forEach((element) => resizeObserver.observe(element));
      }
      schedule();
    };

    const keepClearOf = (control: HTMLElement | SVGElement | null) => {
      if (control === keyboardStop) return;
      hold(control);
      stopCovered = false;
      sync();
    };
    const handleFocusIn = () => keepClearOf(keyboardStopOutsideWidget(anchor));
    const handleFocusOut = (event: Event) => {
      if (event.target === keyboardStop) keepClearOf(null);
    };
    // Tab picks its next stop before the control loses focus, and a hidden
    // launcher is not a stop, so it would be passed over whenever it is the
    // control's neighbour in the tab order. For the frame in which the browser
    // looks, the launcher is a stop again, still unseen: if focus lands on it
    // it shows, as it always does under focus, and otherwise nothing was
    // drawn over the control or the one after it. Tab that something else
    // handled moves no focus, and Ctrl+Tab and the like change tabs or
    // windows: those are left alone.
    let recheck = 0;
    const handleKeyDown = (event: KeyboardEvent) => {
      const leaving =
        event.key === 'Tab' && !event.defaultPrevented && !event.ctrlKey && !event.altKey && !event.metaKey;
      // Committed now: the key's default action follows this handler.
      if (leaving && stopCovered) flushSync(() => setTabStop(true));
      // Any key can also give a control that was clicked its focus ring, with
      // no focus event, so the focused control is looked at again.
      if (!recheck) {
        recheck = requestAnimationFrame(() => {
          recheck = 0;
          setTabStop(false);
          handleFocusIn();
        });
      }
    };
    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    // On window, in the bubble phase: after every handler that could cancel the key.
    window.addEventListener('keydown', handleKeyDown);

    const unsubscribe = subscribeLauncherClearance(sync);
    // Focus that arrived before this effect ran (a Tab into the prerendered page).
    hold(keyboardStopOutsideWidget(anchor));
    sync();
    return () => {
      unsubscribe();
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      window.removeEventListener('keydown', handleKeyDown);
      watch(false);
      cancelAnimationFrame(frame);
      cancelAnimationFrame(recheck);
    };
  }, [anchorRef]);

  return { covers, tabStop };
}

const ChatWidgetButton = ({ isOpen, onClick }: ChatWidgetButtonProps) => {
  const [readyFor3D, setReadyFor3D] = useState(false);
  const markReady = useCallback(() => setReadyFor3D(true), []);

  // Pointer hover is tracked on the button and handed to the model as a ref, so
  // the canvas never has to be a hit target (see the slot comment below) and
  // hovering does not re-render the launcher.
  const hoveredRef = useRef(false);
  // Only a hover shows intent before the click. A touch's pointerenter is the
  // tap itself, and the 3D code would compete with the panel it opens, so
  // touch gets the mascot once the panel closes (below).
  const handlePointerEnter = useCallback(
    (event: PointerEvent<HTMLButtonElement>) => {
      hoveredRef.current = true;
      if (event.pointerType !== 'touch') markReady();
    },
    [markReady],
  );
  const handlePointerLeave = useCallback(() => {
    hoveredRef.current = false;
  }, []);

  const wasOpenRef = useRef(isOpen);
  useEffect(() => {
    const justClosed = wasOpenRef.current && !isOpen;
    wasOpenRef.current = isOpen;
    if (!justClosed || readyFor3D) return;
    // Safari has no requestIdleCallback.
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = setTimeout(markReady, MASCOT_IDLE_FALLBACK_MS);
      return () => clearTimeout(timer);
    }
    const idle = window.requestIdleCallback(markReady);
    return () => window.cancelIdleCallback(idle);
  }, [isOpen, readyFor3D, markReady]);

  // A context lost after mount is unrecoverable from React's side: three.js
  // preventDefaults the event and stops rendering, and neither the error
  // boundary nor the mount-time probe can see it. Latch it for the page and
  // stay on the static stand-in rather than flickering between the two if the
  // browser hands the context back.
  const [contextLost, setContextLost] = useState(false);
  const handleContextLost = useCallback(() => setContextLost(true), []);

  // The launcher steps aside while it would cover a page's own primary actions
  // (the home hero's CTAs sit in the same corner) or the control the keyboard
  // is on, and returns once they scroll away or focus moves on.
  // visibility:hidden, not just opacity, so a hidden launcher is out of the
  // tab order and the accessibility tree instead of an invisible stop.
  // It never hides while the panel is open (it is the close control then) or
  // while it holds focus, which hiding would silently drop to <body>.
  const anchorRef = useRef<HTMLSpanElement>(null);
  const { covers: coversReserved, tabStop } = useLauncherClearanceState(anchorRef);
  const [focused, setFocused] = useState(false);
  const handleFocus = useCallback(
    (event: FocusEvent<HTMLButtonElement>) => {
      setFocused(true);
      // Keyboard focus only: a tap focuses the button too.
      if (event.currentTarget.matches(':focus-visible')) markReady();
    },
    [markReady],
  );
  const handleBlur = useCallback(() => setFocused(false), []);
  const steppedAside = !isOpen && !focused && coversReserved !== false;

  // checkWebGLSupport() gates the mount so unsupported GPUs never attempt a
  // Canvas (which can throw outside React's reach — useFrame rAF errors are NOT
  // catchable by an error boundary). SafeCanvas then contains
  // R3F-init throws at mount time.
  // isPrerender() additionally skips the 3D mount during the build-time crawl
  // so the headless render reaches a stable DOM instead of a never-idle loop.
  const reducedMotion = useReducedMotion();
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  const showMascot = !reducedMotion && !saveData && readyFor3D && !contextLost && checkWebGLSupport() && !isPrerender();

  // Tooltip text mirrors the aria-label so the visible affordance matches the
  // accessible name (VAL-ENG-010). It is shown on hover AND keyboard focus via
  // group-hover/peer-focus-visible. When the panel is open the tooltip would
  // just repeat the button's own name, so aria-describedby is dropped for that
  // state instead of making a screen reader announce "Close chat" twice.
  const tooltipText = isOpen ? 'Close chat' : 'Chat with SMEE';

  return (
    <span
      ref={anchorRef}
      // Stepping aside is instant, so a region scrolling under the launcher is
      // never covered by a fading, still-tappable button; only the return fades.
      // As a tab stop while aside it is focusable but neither seen nor tappable.
      className={`group fixed bottom-[calc(1.5rem+var(--consent-bottom,0px))] right-6 z-40 inline-flex ${
        steppedAside
          ? tabStop
            ? 'visible opacity-0 pointer-events-none'
            : 'invisible opacity-0'
          : 'visible opacity-100 transition-[opacity,visibility] duration-200 motion-reduce:transition-none'
      }`}
      // Read by the "Chat landmark" CSS in src/index.css, which hides App.tsx's
      // <aside> too while the launcher is aside, so screen readers' landmark
      // lists never show an empty "Chat with SMEE" region.
      data-stepped-aside={steppedAside ? '' : undefined}
    >
      <button
        onClick={onClick}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
        onFocus={handleFocus}
        onBlur={handleBlur}
        aria-label={isOpen ? 'Close chat' : 'Open chat with SMEE'}
        aria-expanded={isOpen}
        aria-describedby={isOpen ? undefined : 'chat-widget-tooltip'}
        className="peer flex flex-col items-center cursor-pointer border border-ink/15 bg-surface p-1 transition-transform duration-200 active:scale-[0.98] focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      >
        {/* Fixed 64px slot for whichever branch renders. The launcher is
            bottom-anchored with a content-driven height, so letting the taller
            3D column set the height made the button and its tooltip hop upward
            the moment the lazy chunk landed.

            pointer-events-none keeps the persistent <button> the target of
            every pointer event. The first pointerenter or focus swaps this
            subtree (glyph -> Suspense stand-in -> canvas) mid-gesture; when the
            glyph under the finger was the pointerdown target, its removal made
            the browser drop the click, so the first tap on a phone did nothing.
            SmeeMascot keeps its canvas click-through for the same reason. */}
        <span className="pointer-events-none relative block w-16 h-16">
          <span
            className={`absolute inset-0 transition-opacity duration-200 ${
              isOpen && showMascot ? 'opacity-30' : 'opacity-100'
            }`}
          >
            {showMascot ? (
              <SafeCanvas fallback={<MascotFallback isOpen={isOpen} />} pageName="SMEE mascot">
                <SmeeMascot onContextLost={handleContextLost} hoveredRef={hoveredRef} paused={steppedAside} />
              </SafeCanvas>
            ) : (
              <MascotFallback isOpen={isOpen} />
            )}
          </span>
          {/* Open-state cue. aria-expanded carries the state to assistive tech,
              but sighted visitors had only a 10px glyph inside the 16px glow
              platform — below the smallest type in the system — so the launcher
              never visibly became a close control. Dimming the mascot behind a
              legible glyph says it for both branches at once. */}
          {isOpen && showMascot && (
            <span className="absolute inset-0 flex items-center justify-center">
              <Icon name="close" className="text-muted text-xl" />
            </span>
          )}
        </span>
        {/* Platform — the launcher's hover affordance, two cross-fading glows
            rather than React state driven by the model's raycast. The raycast
            only covered the mesh silhouette, so hovering the button's corners
            lit the tooltip but not the platform, and keyboard focus lit
            neither. */}
        <span className="pointer-events-none relative -mt-1.5 flex h-4 w-14 items-center justify-center">
          <span aria-hidden="true" className="absolute inset-0 rounded-[50%]" style={PLATFORM_IDLE} />
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-[50%] opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-has-[:focus-visible]:opacity-100"
            style={PLATFORM_ACTIVE}
          />
        </span>
      </button>
      <span
        id="chat-widget-tooltip"
        role="tooltip"
        className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap border border-ink/15 bg-surface px-3 py-1.5 text-sm text-muted opacity-0 transition-opacity duration-200 group-hover:opacity-100 peer-focus-visible:opacity-100"
      >
        {tooltipText}
      </span>
    </span>
  );
};

export default ChatWidgetButton;
