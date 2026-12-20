import { describe, expect, it, vi } from 'vitest';
import {
  addLauncherClearance,
  launcherClearanceRegions,
  overlapsAny,
  subscribeLauncherClearance,
} from './launcherClearance';

const launcher = { top: 700, right: 366, bottom: 784, left: 292 };

describe('overlapsAny', () => {
  it('counts a control that runs under the launcher', () => {
    // "Discuss a project" at 390x844: full width, its bottom 12px under the launcher.
    expect(overlapsAny(launcher, [new DOMRect(20, 664, 350, 48)])).toBe(true);
  });

  it('ignores controls clear of the launcher', () => {
    // "The story": same rows, but it ends at x=145, left of the launcher.
    expect(overlapsAny(launcher, [new DOMRect(20, 720, 125, 44)])).toBe(false);
    // Scrolled up off the launcher's band entirely.
    expect(overlapsAny(launcher, [new DOMRect(20, 100, 350, 48)])).toBe(false);
  });

  it('treats the gap around the launcher as part of it', () => {
    // Ends 4px above the launcher: flush, so it counts once there is a gap.
    const flush = new DOMRect(20, 648, 350, 48);
    expect(overlapsAny(launcher, [flush])).toBe(false);
    expect(overlapsAny(launcher, [flush], 8)).toBe(true);
  });

  it('never counts an empty rect, such as a region hidden at this breakpoint', () => {
    expect(overlapsAny(launcher, [new DOMRect(300, 720, 0, 0)], 8)).toBe(false);
  });
});

describe('launcher clearance registry', () => {
  it('tells subscribers when a region comes and goes, and forgets it on unregister', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeLauncherClearance(listener);
    const element = document.createElement('div');

    const remove = addLauncherClearance(element);
    expect(launcherClearanceRegions()).toEqual([element]);
    expect(listener).toHaveBeenCalledTimes(1);

    remove();
    expect(launcherClearanceRegions()).toEqual([]);
    expect(listener).toHaveBeenCalledTimes(2);

    // A second unregister is a no-op, not another notification.
    remove();
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    addLauncherClearance(element)();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});
