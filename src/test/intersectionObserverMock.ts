import { act } from '@testing-library/react';
import { vi } from 'vitest';

/**
 * A hand-driven IntersectionObserver for components that hold several, told
 * apart by rootMargin. Stub it with `vi.stubGlobal('IntersectionObserver',
 * FakeIntersectionObserver)` and empty `instances` between tests.
 */
export class FakeIntersectionObserver {
  static instances: FakeIntersectionObserver[] = [];

  /** The one observer still connected with this rootMargin, if any. */
  static withMargin(rootMargin?: string) {
    return FakeIntersectionObserver.instances.find(
      (instance) => instance.connected && instance.options?.rootMargin === rootMargin,
    );
  }

  /** Reports an entry through that observer; a disconnected one stays silent. */
  static report(isIntersecting: boolean, rootMargin?: string) {
    const instance = FakeIntersectionObserver.withMargin(rootMargin);
    if (!instance) return;
    act(() =>
      instance.callback([{ isIntersecting } as IntersectionObserverEntry], instance as unknown as IntersectionObserver),
    );
  }

  connected = false;
  observe = vi.fn(() => {
    this.connected = true;
  });
  unobserve = vi.fn();
  disconnect = vi.fn(() => {
    this.connected = false;
  });

  constructor(
    readonly callback: IntersectionObserverCallback,
    readonly options?: IntersectionObserverInit,
  ) {
    FakeIntersectionObserver.instances.push(this);
  }
}
