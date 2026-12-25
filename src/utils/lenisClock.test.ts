import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Lenis from 'lenis';
import type { ScrollKit } from './scrollKit';

// The real Lenis: the clock depends on how it measures time and on when it says
// it is scrolling, which a stand-in would only repeat back.

const FRAME = 1000 / 60;

/** The page's clock and its animation frames, stepped by hand. */
let now: number;
let frames: Map<number, FrameRequestCallback>;
let nextFrame: number;
let scrollY: number;
let lenis: Lenis;
let stop: (() => void) | undefined;

const runFrame = (timestamp = (now += FRAME)) => {
  const due = [...frames.values()];
  frames.clear();
  for (const callback of due) callback(timestamp);
};

const runFramesToRest = () => {
  let count = 0;
  while (frames.size > 0) {
    if (++count > 600) throw new Error('the clock never went to sleep');
    runFrame();
  }
  return count;
};

/** `utils/scrollKit` and the clock, fresh, so a kit one test provides is unknown to the next. */
async function load() {
  vi.resetModules();
  const [{ runLenisClock }, { provideScrollKit }] = await Promise.all([import('./lenisClock'), import('./scrollKit')]);
  return { runLenisClock, provideScrollKit };
}

function fakeKit() {
  const ticker = { add: vi.fn(), remove: vi.fn(), lagSmoothing: vi.fn() };
  const ScrollTrigger = { update: vi.fn(), refresh: vi.fn() };
  return { ticker, ScrollTrigger, kit: { gsap: { ticker }, ScrollTrigger } as unknown as ScrollKit };
}

beforeEach(() => {
  now = 5000;
  frames = new Map();
  nextFrame = 1;
  scrollY = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.set(nextFrame, callback);
    return nextFrame++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollY });
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 10_000 });
  vi.spyOn(window, 'scrollTo').mockImplementation(((options: ScrollToOptions) => {
    scrollY = options.top ?? scrollY;
  }) as typeof window.scrollTo);
  lenis = new Lenis({
    // As useLenisInstance builds it on a desktop.
    lerp: 0.1,
    duration: 1.2,
    orientation: 'vertical',
    touchMultiplier: 2,
    smoothWheel: true,
    // Measured from the elements: jsdom's window is not the Window Lenis tests for.
    naiveDimensions: true,
  });
});

afterEach(() => {
  stop?.();
  stop = undefined;
  lenis.destroy();
  Reflect.deleteProperty(window, 'scrollY');
  Reflect.deleteProperty(document.documentElement, 'scrollHeight');
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runLenisClock without GSAP', () => {
  beforeEach(async () => {
    stop = (await load()).runLenisClock(lenis);
  });

  it('asks for no frame until something scrolls', () => {
    expect(frames.size).toBe(0);
  });

  it('runs while a smooth scroll is in progress and sleeps when it lands', () => {
    lenis.scrollTo(1000);
    expect(frames.size).toBe(1);
    runFramesToRest();
    expect(scrollY).toBe(1000);
    expect(frames.size).toBe(0);
  });

  it('wakes for the wheel, which Lenis scrolls through its own scrollTo', () => {
    document.body.dispatchEvent(new WheelEvent('wheel', { deltaY: 300, bubbles: true, cancelable: true }));
    expect(frames.size).toBe(1);
    runFramesToRest();
    expect(scrollY).toBe(300);
  });

  it('moves about one frame on the first step after a long idle', () => {
    lenis.scrollTo(1000);
    runFrame();
    const usual = scrollY;
    runFramesToRest();

    now += 60_000;
    lenis.scrollTo(2000);
    runFrame();
    const afterIdle = scrollY - 1000;
    expect(usual).toBeGreaterThan(0);
    expect(usual).toBeLessThan(300);
    expect(afterIdle).toBeCloseTo(usual, 5);
  });

  it('never steps backwards when the frame is dated before the event that woke it', () => {
    const easingInputs: number[] = [];
    now += 60_000;
    lenis.scrollTo(1000, {
      duration: 1,
      easing: (t) => {
        easingInputs.push(t);
        return t;
      },
    });
    runFrame(now - 8);
    expect(easingInputs[0]).toBeGreaterThan(0);
    expect(scrollY).toBeGreaterThan(0);
  });

  it('sleeps when a native touch scroll takes over', () => {
    lenis.scrollTo(1000);
    runFrame();
    runFrame();
    const reached = scrollY;
    const touch = (type: string, clientY: number) =>
      document.body.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          targetTouches: [{ clientX: 0, clientY }],
        }),
      );
    touch('touchstart', 400);
    touch('touchmove', 300);
    runFrame();
    expect(frames.size).toBe(0);
    expect(scrollY).toBe(reached);
  });

  it('keeps a single clock when a scroll starts another from its own callback', () => {
    lenis.scrollTo(1000, { onStart: () => lenis.scrollTo(600) });
    expect(frames.size).toBe(1);
  });

  it('lets an instant scroll through without staying awake', () => {
    lenis.scrollTo(1500, { immediate: true });
    expect(scrollY).toBe(1500);
    runFramesToRest();
    expect(frames.size).toBe(0);
  });

  it('cancels its frame on teardown and does not wake again', () => {
    lenis.scrollTo(1000);
    stop!();
    expect(frames.size).toBe(0);
    lenis.scrollTo(500);
    expect(frames.size).toBe(0);
  });
});

describe('runLenisClock with GSAP', () => {
  it('runs on the GSAP ticker alone when GSAP was there first', async () => {
    const { runLenisClock, provideScrollKit } = await load();
    const { kit, ticker, ScrollTrigger } = fakeKit();
    provideScrollKit(kit);
    stop = runLenisClock(lenis);

    expect(ticker.add).toHaveBeenCalledTimes(1);
    expect(ticker.lagSmoothing).toHaveBeenCalledWith(0);
    expect(ScrollTrigger.refresh).toHaveBeenCalledTimes(1);

    lenis.scrollTo(1000);
    expect(frames.size).toBe(0);
    const tick = ticker.add.mock.calls[0][0] as (seconds: number) => void;
    tick(3);
    tick(3 + FRAME / 1000);
    expect(scrollY).toBeGreaterThan(0);
    expect(ScrollTrigger.update).toHaveBeenCalled();
  });

  it('moves to the ticker when GSAP arrives later', async () => {
    const { runLenisClock, provideScrollKit } = await load();
    const { kit, ticker, ScrollTrigger } = fakeKit();
    stop = runLenisClock(lenis);
    expect(ticker.add).not.toHaveBeenCalled();

    provideScrollKit(kit);
    expect(ticker.add).toHaveBeenCalledTimes(1);
    expect(ScrollTrigger.refresh).toHaveBeenCalledTimes(1);
    lenis.scrollTo(1000);
    expect(frames.size).toBe(0);
  });

  it('carries a scroll in progress over without a jump or a step back', async () => {
    const { runLenisClock, provideScrollKit } = await load();
    const { kit, ticker } = fakeKit();
    stop = runLenisClock(lenis);
    lenis.scrollTo(1000);
    for (let i = 0; i < 5; i++) runFrame();
    const reached = scrollY;

    provideScrollKit(kit);
    expect(frames.size).toBe(0);
    // The ticker counts seconds from GSAP's own start, far behind the page's clock.
    const tick = ticker.add.mock.calls[0][0] as (seconds: number) => void;
    let seconds = 0.2;
    let last = reached;
    let largestStep = 0;
    for (let i = 0; i < 90; i++) {
      tick(seconds);
      if (i === 0) expect(scrollY).toBeCloseTo(reached, 5);
      expect(scrollY).toBeGreaterThanOrEqual(last);
      largestStep = Math.max(largestStep, scrollY - last);
      last = scrollY;
      seconds += FRAME / 1000;
    }
    expect(largestStep).toBeLessThan(150);
    expect(scrollY).toBe(1000);
  });

  it('leaves the ticker and ScrollTrigger on teardown', async () => {
    const { runLenisClock, provideScrollKit } = await load();
    const { kit, ticker } = fakeKit();
    provideScrollKit(kit);
    const off = vi.spyOn(lenis, 'off');
    runLenisClock(lenis)();
    expect(ticker.remove).toHaveBeenCalledWith(ticker.add.mock.calls[0][0]);
    expect(off).toHaveBeenCalledWith('scroll', kit.ScrollTrigger.update);
  });

  it('ignores GSAP arriving after teardown', async () => {
    const { runLenisClock, provideScrollKit } = await load();
    const { kit, ticker } = fakeKit();
    runLenisClock(lenis)();
    provideScrollKit(kit);
    expect(ticker.add).not.toHaveBeenCalled();
  });
});
