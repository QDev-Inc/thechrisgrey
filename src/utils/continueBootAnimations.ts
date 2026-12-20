/**
 * Keeps the prerendered page's CSS animations going when React replaces its nodes.
 *
 * The load-time entrances in src/index.css (the hero letters, portrait and
 * intro, gated on html.motion-ok) start with the first paint of the
 * prerendered HTML. Hydration adopts those nodes, so they run once. But a visit
 * that boots with createRoot (a query string such as /?s=x, router state, a
 * client snapshot) gets new nodes at React's first commit. A CSS animation
 * restarts on a new node, so the entrance played a second time from opacity 0,
 * up to a few seconds after the visitor had watched it finish.
 *
 * Called just before createRoot renders (src/main.tsx), this notes when each
 * animation running inside the container started. When the commit replaces
 * those nodes (a MutationObserver callback: a microtask, so before the next
 * frame is painted), every new animation of the same name gets that original
 * start time. It then continues from where the old one was, or, if that one had
 * already finished, finishes at once and shows its end state. Animations whose
 * names were not running before are left alone (a spinner), except the
 * load-time entrances, which must not replay if they had already finished.
 *
 * Returns a function that stops watching. It also stops on its own after the
 * first replacement, or after WATCH_LIMIT_MS if none comes.
 */

/** How long to watch for the replacement before giving up. */
export const WATCH_LIMIT_MS = 15_000;

/**
 * The load-time entrance keyframes in src/index.css, and the elements that run
 * them. An entrance with `backwards` fill (hero-wipe) is no longer returned by
 * getAnimations() once it has finished, so its name cannot be learned from the
 * running animations; these lists let a finished entrance stay finished.
 */
export const ENTRANCE_ANIMATIONS: ReadonlySet<string> = new Set([
  'hero-rise',
  'hero-settle',
  'hero-fade-up',
  'hero-wipe',
]);
const ENTRANCE_TARGETS = '[data-hero-letter], [data-hero-portrait], [data-hero-fade], [data-hero-intro] *';

/** The parts of a CSSAnimation this module reads and writes. */
interface NamedAnimation {
  animationName?: string;
  startTime: CSSNumberish | null;
  effect: AnimationEffect | null;
}

function targetOf(animation: NamedAnimation): Element | null {
  const effect = animation.effect as KeyframeEffect | null;
  return effect && 'target' in effect ? effect.target : null;
}

/** CSS animations (not Web Animations or transitions) running inside the container. */
function cssAnimationsIn(container: Element): NamedAnimation[] {
  return (document.getAnimations() as NamedAnimation[]).filter((animation) => {
    if (typeof animation.animationName !== 'string') return false;
    const target = targetOf(animation);
    return target !== null && container.contains(target);
  });
}

export function continueBootAnimations(container: Element): () => void {
  if (typeof document.getAnimations !== 'function' || typeof MutationObserver === 'undefined') {
    return () => {};
  }

  // Earliest start time per animation name. All of them begin with the first
  // style pass, so in practice each name has one.
  const startTimes = new Map<string, number>();
  const oldTargets = new Set<Element>();
  for (const animation of cssAnimationsIn(container)) {
    const start = animation.startTime;
    if (typeof start !== 'number') continue;
    const name = animation.animationName!;
    const known = startTimes.get(name);
    if (known === undefined || start < known) startTimes.set(name, start);
    oldTargets.add(targetOf(animation)!);
  }

  // Entrance markup that was on screen, running or not. An entrance that is
  // not running any more has finished, so its replacement must start finished
  // too: it takes the earliest start seen, or the timeline's origin when every
  // entrance had already ended. Either is no later than the real start, so the
  // replacement is at least as far along as the animation it replaces.
  // Without html.motion-ok (reduced motion, the prerender crawl) no entrance
  // ran, and none will run on the new nodes either.
  const entranceTargets = document.documentElement.classList.contains('motion-ok')
    ? container.querySelectorAll(ENTRANCE_TARGETS)
    : ([] as unknown as NodeListOf<Element>);
  entranceTargets.forEach((target) => oldTargets.add(target));
  const bootOrigin = startTimes.size > 0 ? Math.min(...startTimes.values()) : 0;
  const startFor = (name: string): number | undefined =>
    startTimes.get(name) ?? (entranceTargets.length > 0 && ENTRANCE_ANIMATIONS.has(name) ? bootOrigin : undefined);

  if (oldTargets.size === 0) return () => {};

  const observer = new MutationObserver(() => {
    if ([...oldTargets].every((target) => target.isConnected)) return;
    stop();
    for (const animation of cssAnimationsIn(container)) {
      const start = startFor(animation.animationName!);
      if (start === undefined || oldTargets.has(targetOf(animation)!)) continue;
      animation.startTime = start;
    }
  });
  observer.observe(container, { childList: true, subtree: true });
  const timer = setTimeout(stop, WATCH_LIMIT_MS);
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
  }
  return stop;
}
