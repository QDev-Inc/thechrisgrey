import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { continueBootAnimations, WATCH_LIMIT_MS } from './continueBootAnimations';

/**
 * jsdom has no CSS animations, so document.getAnimations() is faked: each
 * fake carries what a CSSAnimation exposes here (name, start time, target).
 * The real browser behaviour is checked against the built site.
 */
interface FakeAnimation {
  animationName?: string;
  startTime: number | null;
  effect: { target: Element };
}

let animations: FakeAnimation[];

function animate(target: Element, animationName: string | undefined, startTime: number | null): FakeAnimation {
  const animation = { animationName, startTime, effect: { target } };
  animations.push(animation);
  return animation;
}

/** The prerendered markup: a hero with a running entrance. */
function prerendered() {
  const container = document.createElement('div');
  container.innerHTML = '<h1 data-hero-letter>C</h1><p data-hero-fade>Intro</p>';
  document.body.appendChild(container);
  return container;
}

/** What React's first commit does: replace the container's children with new nodes. */
function commitNewNodes(container: HTMLElement) {
  container.innerHTML = '<h1 data-hero-letter>C</h1><p data-hero-fade>Intro</p><span class="spinner"></span>';
  return {
    letter: container.querySelector('[data-hero-letter]')!,
    fade: container.querySelector('[data-hero-fade]')!,
    spinner: container.querySelector('.spinner')!,
  };
}

/** MutationObserver callbacks run as microtasks. */
const microtasks = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('continueBootAnimations', () => {
  beforeEach(() => {
    animations = [];
    (document as unknown as { getAnimations: () => FakeAnimation[] }).getAnimations = () =>
      animations.filter((a) => a.effect.target.isConnected);
  });

  afterEach(() => {
    delete (document as unknown as { getAnimations?: unknown }).getAnimations;
    document.body.innerHTML = '';
    document.documentElement.classList.remove('motion-ok');
    vi.useRealTimers();
  });

  it('gives the new nodes the start time of the entrance already running, so it continues instead of replaying', async () => {
    const container = prerendered();
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);
    animate(container.querySelector('[data-hero-fade]')!, 'hero-fade-up', 120);

    continueBootAnimations(container);
    const fresh = commitNewNodes(container);
    // The browser starts CSS animations on the new nodes at the commit.
    const letter = animate(fresh.letter, 'hero-rise', 900);
    const fade = animate(fresh.fade, 'hero-fade-up', 900);
    await microtasks();

    expect(letter.startTime).toBe(120);
    expect(fade.startTime).toBe(120);
  });

  it('leaves animations alone whose names were not running in the prerendered markup', async () => {
    const container = prerendered();
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);

    continueBootAnimations(container);
    const fresh = commitNewNodes(container);
    const spinner = animate(fresh.spinner, 'spin', 900);
    await microtasks();

    expect(spinner.startTime).toBe(900);
  });

  it('ignores animations outside the container and Web Animations without a CSS name', async () => {
    const container = prerendered();
    const outside = document.createElement('div');
    document.body.appendChild(outside);
    animate(outside, 'hero-rise', 5);
    animate(container.querySelector('[data-hero-fade]')!, undefined, 7);
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);

    continueBootAnimations(container);
    const fresh = commitNewNodes(container);
    const letter = animate(fresh.letter, 'hero-rise', 900);
    const unnamed = animate(fresh.fade, undefined, 900);
    await microtasks();

    expect(letter.startTime).toBe(120);
    expect(unnamed.startTime).toBe(900);
  });

  it('waits for the prerendered nodes to be replaced, not just any mutation', async () => {
    const container = prerendered();
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);

    continueBootAnimations(container);
    // Something adds a node before React commits; the hero is untouched.
    container.appendChild(document.createElement('div'));
    const early = animate(container.lastElementChild!, 'hero-rise', 400);
    await microtasks();
    expect(early.startTime).toBe(400);

    const fresh = commitNewNodes(container);
    const letter = animate(fresh.letter, 'hero-rise', 900);
    await microtasks();
    expect(letter.startTime).toBe(120);
  });

  it('acts on the first replacement only', async () => {
    const container = prerendered();
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);

    continueBootAnimations(container);
    commitNewNodes(container);
    await microtasks();

    // A later client-side navigation mounts a new hero: its entrance plays.
    const later = commitNewNodes(container);
    const letter = animate(later.letter, 'hero-rise', 5000);
    await microtasks();
    expect(letter.startTime).toBe(5000);
  });

  it(`stops watching after ${WATCH_LIMIT_MS}ms`, async () => {
    vi.useFakeTimers();
    const container = prerendered();
    animate(container.querySelector('[data-hero-letter]')!, 'hero-rise', 120);

    continueBootAnimations(container);
    vi.advanceTimersByTime(WATCH_LIMIT_MS);
    const fresh = commitNewNodes(container);
    const letter = animate(fresh.letter, 'hero-rise', 20_000);
    await vi.runAllTimersAsync();

    expect(letter.startTime).toBe(20_000);
  });

  it('does nothing when no CSS animation was running (reduced motion, the prerender crawl)', async () => {
    const container = prerendered();
    const stop = continueBootAnimations(container);
    const fresh = commitNewNodes(container);
    const letter = animate(fresh.letter, 'hero-rise', 900);
    await microtasks();

    expect(letter.startTime).toBe(900);
    expect(stop).not.toThrow();
  });

  it('does nothing where the browser has no getAnimations', () => {
    delete (document as unknown as { getAnimations?: unknown }).getAnimations;
    const container = prerendered();
    expect(() => continueBootAnimations(container)()).not.toThrow();
  });

  it('keeps a finished backwards-fill entrance finished: the replacement takes the earliest start still running', async () => {
    document.documentElement.classList.add('motion-ok');
    const container = document.createElement('div');
    container.innerHTML = '<div data-hero-intro><h1>Foundation</h1><p data-intro>Intro</p></div>';
    document.body.appendChild(container);
    // hero-wipe (backwards fill) has finished and is gone; the intro fade is still running.
    animate(container.querySelector('[data-intro]')!, 'hero-fade-up', 150);

    continueBootAnimations(container);
    container.innerHTML = '<div data-hero-intro><h1>Foundation</h1><p data-intro>Intro</p></div>';
    const wipe = animate(container.querySelector('h1')!, 'hero-wipe', 2400);
    await microtasks();

    expect(wipe.startTime).toBe(150);
  });

  it('starts every entrance finished when all of them had ended before React replaced the markup', async () => {
    document.documentElement.classList.add('motion-ok');
    const container = document.createElement('div');
    container.innerHTML = '<div data-hero-intro><h1>Altivum</h1></div>';
    document.body.appendChild(container);

    continueBootAnimations(container);
    container.innerHTML = '<div data-hero-intro><h1>Altivum</h1><span class="spinner"></span></div>';
    const wipe = animate(container.querySelector('h1')!, 'hero-wipe', 3000);
    const spinner = animate(container.querySelector('.spinner')!, 'spin', 3000);
    await microtasks();

    expect(wipe.startTime).toBe(0);
    expect(spinner.startTime).toBe(3000);
  });
});
