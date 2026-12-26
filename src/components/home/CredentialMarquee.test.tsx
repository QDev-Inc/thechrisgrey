import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import CredentialMarquee from './CredentialMarquee';

type TriggerSelf = { isActive: boolean; getVelocity: () => number };
type TriggerVars = {
  onRefresh: (self: TriggerSelf) => void;
  onToggle: (self: TriggerSelf) => void;
  onUpdate: (self: TriggerSelf) => void;
};

const { loop, settle, delayedCall, pendingRest, createTrigger, revert } = vi.hoisted(() => {
  const pendingRest: { callback?: () => void; kill: () => void }[] = [];
  return {
    loop: { totalTime: vi.fn(), duration: () => 32, paused: vi.fn() },
    settle: vi.fn(),
    pendingRest,
    delayedCall: vi.fn((_delay: number, callback: () => void) => {
      const call: { callback?: () => void; kill: () => void } = {
        callback,
        kill: vi.fn(() => {
          call.callback = undefined;
        }),
      };
      pendingRest.push(call);
      return call;
    }),
    createTrigger: vi.fn(),
    revert: vi.fn(),
  };
});

vi.mock('gsap', () => {
  const gsap = {
    registerPlugin: vi.fn(),
    to: vi.fn(() => loop),
    quickTo: vi.fn(() => settle),
    delayedCall,
    context: (callback: () => void) => {
      callback();
      return { revert };
    },
  };
  return { default: gsap, gsap };
});

vi.mock('gsap/ScrollTrigger', () => ({ ScrollTrigger: { create: createTrigger } }));

const trigger = (): TriggerVars => createTrigger.mock.calls.at(-1)![0];
const self = (isActive: boolean, velocity = 0): TriggerSelf => ({ isActive, getVelocity: () => velocity });
const lastPaused = () => loop.paused.mock.calls.at(-1)?.[0];

/**
 * Focus the toggle as the keyboard (`:focus-visible`) or a mouse press (not)
 * would; jsdom has no focus-visible heuristic of its own.
 */
const focusBy = (element: HTMLElement, input: 'keyboard' | 'pointer') => {
  const matches = Element.prototype.matches;
  vi.spyOn(element, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === ':focus-visible' ? input === 'keyboard' : matches.call(this, selector);
  });
  fireEvent.focus(element);
};

describe('CredentialMarquee', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    pendingRest.length = 0;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('runs only while it is on screen', () => {
    render(<CredentialMarquee />);
    trigger().onRefresh(self(false));
    expect(lastPaused()).toBe(true);
    trigger().onToggle(self(true));
    expect(lastPaused()).toBe(false);
    trigger().onToggle(self(false));
    expect(lastPaused()).toBe(true);
  });

  it('follows the scroll speed, then eases back to its own pace when the scrolling stops', () => {
    render(<CredentialMarquee />);
    trigger().onUpdate(self(true, -1400));
    expect(settle).toHaveBeenLastCalledWith(-5);

    // A newer update replaces the pending settle rather than stacking another.
    trigger().onUpdate(self(true, -700));
    expect(settle).toHaveBeenLastCalledWith(-3);
    expect(pendingRest[0].kill).toHaveBeenCalled();
    expect(pendingRest).toHaveLength(2);

    pendingRest[1].callback?.();
    expect(settle).toHaveBeenLastCalledWith(-1);
  });

  it('caps the scroll-driven speed at six times its pace', () => {
    render(<CredentialMarquee />);
    trigger().onUpdate(self(true, 99999));
    expect(settle).toHaveBeenLastCalledWith(6);
  });

  it('pauses while a mouse rests on the line, not for a passing touch', () => {
    const { container } = render(<CredentialMarquee />);
    trigger().onRefresh(self(true));
    const track = container.querySelector('.will-change-transform')!;

    fireEvent.pointerEnter(track, { pointerType: 'touch' });
    expect(lastPaused()).toBe(false);
    fireEvent.pointerEnter(track, { pointerType: 'mouse' });
    expect(lastPaused()).toBe(true);
    fireEvent.pointerLeave(track, { pointerType: 'mouse' });
    expect(lastPaused()).toBe(false);
  });

  it('has a Pause toggle that holds the line still until pressed again (WCAG 2.2.2)', () => {
    render(<CredentialMarquee />);
    trigger().onRefresh(self(true));
    const toggle = screen.getByRole('button', { name: 'Pause the credential line' });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(toggle).toHaveAccessibleName('Pause the credential line');
    expect(lastPaused()).toBe(true);

    // Coming back on screen does not override the visitor's choice.
    trigger().onToggle(self(true));
    expect(lastPaused()).toBe(true);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(lastPaused()).toBe(false);
  });

  it('holds still while keyboard focus rests on the toggle, until the toggle is pressed', () => {
    render(<CredentialMarquee />);
    trigger().onRefresh(self(true));
    const toggle = screen.getByRole('button', { name: 'Pause the credential line' });

    focusBy(toggle, 'keyboard');
    expect(lastPaused()).toBe(true);
    fireEvent.blur(toggle);
    expect(lastPaused()).toBe(false);

    // Pressing it is the visitor's choice and supersedes the focus hold, both ways.
    focusBy(toggle, 'keyboard');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    expect(lastPaused()).toBe(true);
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(lastPaused()).toBe(false);
    fireEvent.blur(toggle);
    expect(lastPaused()).toBe(false);
  });

  it('does not take the focus a pointer press gives the toggle for keyboard focus', () => {
    render(<CredentialMarquee />);
    trigger().onRefresh(self(true));
    const toggle = screen.getByRole('button', { name: 'Pause the credential line' });

    focusBy(toggle, 'pointer');
    expect(lastPaused()).toBe(false);
    fireEvent.click(toggle);
    expect(lastPaused()).toBe(true);
    fireEvent.click(toggle);
    expect(lastPaused()).toBe(false);

    // A press leaves nothing behind: the next keyboard focus still holds the line.
    fireEvent.blur(toggle);
    focusBy(toggle, 'keyboard');
    expect(lastPaused()).toBe(true);
  });

  it('cancels a pending settle and reverts the loop on unmount', () => {
    const { unmount } = render(<CredentialMarquee />);
    trigger().onUpdate(self(true, 500));
    unmount();
    expect(pendingRest[0].kill).toHaveBeenCalled();
    expect(revert).toHaveBeenCalled();
  });

  it('draws every other credential in outline, and each word of the line is its own item', () => {
    render(<CredentialMarquee />);
    const [run] = screen.getAllByRole('list');
    const words = [...run.querySelectorAll('li > span:first-child')];
    expect(words.length).toBeGreaterThan(3);
    words.forEach((word, index) =>
      expect(word.classList.contains('type-outline'), word.textContent ?? '').toBe(index % 2 === 1),
    );
  });

  it('marks the running line and the toggle for the print stylesheet', () => {
    const { container } = render(<CredentialMarquee />);
    const track = container.querySelector('[data-credential-track]');
    // On paper only the copy that is read prints; the repeats are aria-hidden.
    expect(track?.querySelectorAll('ul:not([aria-hidden="true"])')).toHaveLength(1);
    expect(track?.querySelectorAll('ul[aria-hidden="true"]').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /credential/i }).closest('[data-print="hide"]')).not.toBeNull();
    expect(track?.closest('[data-print="hide"]')).toBeNull();
  });

  it('stays still, wrapped and without a toggle when the visitor prefers reduced motion', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }));
    render(<CredentialMarquee />);
    expect(createTrigger).not.toHaveBeenCalled();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('list')).toHaveLength(1);
  });
});
