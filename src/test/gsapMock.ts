import { vi } from 'vitest';

/**
 * Shared GSAP stand-in for jsdom tests.
 *
 * Real GSAP never ticks in jsdom, so a `from()` tween leaves its targets at the
 * hidden start state, and ScrollTrigger schedules work that fires after teardown.
 * Every method the components call is present here and does nothing, so the
 * markup renders in its final state.
 *
 * Usage (the factory must import lazily because `vi.mock` is hoisted):
 *   vi.mock('gsap', async () => (await import('../../test/gsapMock')).createGsapMock());
 *   vi.mock('gsap/ScrollTrigger', async () =>
 *     (await import('../../test/gsapMock')).createScrollTriggerMock());
 */
export function createGsapMock() {
  const timeline = () => {
    const tl = {
      from: vi.fn(),
      to: vi.fn(),
      fromTo: vi.fn(),
      kill: vi.fn(),
      scrollTrigger: { kill: vi.fn() },
    };
    tl.from.mockReturnValue(tl);
    tl.to.mockReturnValue(tl);
    tl.fromTo.mockReturnValue(tl);
    return tl;
  };
  const tween = () => ({
    totalTime: vi.fn(),
    duration: () => 1,
    timeScale: vi.fn(),
    paused: vi.fn(),
    kill: vi.fn(),
    scrollTrigger: { kill: vi.fn() },
  });
  const gsap = {
    registerPlugin: vi.fn(),
    context: (callback: () => void) => {
      callback();
      return { revert: vi.fn() };
    },
    timeline: vi.fn(timeline),
    to: vi.fn(tween),
    from: vi.fn(tween),
    fromTo: vi.fn(tween),
    set: vi.fn(),
    delayedCall: vi.fn(() => ({ kill: vi.fn() })),
    quickTo: () => vi.fn(),
    utils: {
      toArray: () => [],
      clamp: (_min: number, _max: number, value: number) => value,
    },
  };
  return { default: gsap, gsap };
}

export function createScrollTriggerMock() {
  const ScrollTrigger = {
    create: vi.fn(() => ({ kill: vi.fn() })),
    refresh: vi.fn(),
    update: vi.fn(),
    getAll: () => [],
    isInViewport: vi.fn(() => false),
  };
  return { default: ScrollTrigger, ScrollTrigger };
}
