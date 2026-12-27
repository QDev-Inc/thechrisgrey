import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToStaticMarkup } from 'react-dom/server';
import ChatWidgetButton from './ChatWidgetButton';
import { addLauncherClearance } from './launcherClearance';

// Mock SmeeMascot since Three.js Canvas doesn't work in jsdom. It records the
// context-loss callback so the recovery path can be driven from a test, and
// what the launcher last passed for `paused`.
const mascot = vi.hoisted(() => ({
  onContextLost: null as (() => void) | null,
  hoveredRef: null as { current: boolean } | null,
  paused: undefined as boolean | undefined,
}));
vi.mock('./SmeeMascot', () => ({
  default: ({
    onContextLost,
    hoveredRef,
    paused,
  }: {
    onContextLost?: () => void;
    hoveredRef?: { current: boolean };
    paused?: boolean;
  }) => {
    mascot.onContextLost = onContextLost ?? null;
    mascot.hoveredRef = hoveredRef ?? null;
    mascot.paused = paused;
    return <div data-testid="smee-mascot" />;
  },
}));

// WebGL capability gate — controllable per test.
import { checkWebGLSupport } from '../../utils/checkWebGL';
vi.mock('../../utils/checkWebGL', () => ({
  checkWebGLSupport: vi.fn(() => true),
}));
const mockedCheckWebGL = vi.mocked(checkWebGLSupport);

// Build-time prerender flag — controllable per test, default false (browser).
import { isPrerender } from '../../utils/prerender';
vi.mock('../../utils/prerender', () => ({
  isPrerender: vi.fn(() => false),
}));
const mockedIsPrerender = vi.mocked(isPrerender);

/**
 * The 3D mount is deferred off the critical path, so it only appears once the
 * browser goes idle or the visitor aims at the launcher. Tests that care about
 * the mascot take the intent path; the idle path has its own case below.
 */
const signalIntent = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.hover(screen.getByRole('button'));
};

describe('ChatWidgetButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mascot.onContextLost = null;
    mascot.hoveredRef = null;
    mascot.paused = undefined;
    mockedCheckWebGL.mockReturnValue(true);
    mockedIsPrerender.mockReturnValue(false);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('should render with "Open chat" label when closed', () => {
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: /open chat/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  it('should render with "Close chat" label when open', () => {
    render(<ChatWidgetButton isOpen={true} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: /close chat/i });
    expect(button).toBeInTheDocument();
    expect(button).toHaveAttribute('aria-expanded', 'true');
  });

  it('should expose a non-empty accessible name on the launcher', () => {
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: /open chat/i });
    expect(button.getAttribute('aria-label')).toBeTruthy();
    expect(button.getAttribute('aria-label')!.length).toBeGreaterThan(0);
  });

  it('should render a tooltip element describing the launcher action', () => {
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toBeInTheDocument();
    // Tooltip text is non-empty and reflects the closed state affordance.
    expect(tooltip.textContent).toBeTruthy();
    expect(tooltip.textContent).toMatch(/chat/i);
  });

  it('should associate the launcher button with the tooltip via aria-describedby', () => {
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: /open chat/i });
    const tooltip = screen.getByRole('tooltip');
    const describedById = button.getAttribute('aria-describedby');
    expect(describedById).toBe(tooltip.id);
    expect(tooltip.id).toBeTruthy();
  });

  it('drops aria-describedby when open, so the description does not repeat the name', () => {
    // Open state: aria-label and the tooltip are both the literal "Close chat",
    // which a screen reader would otherwise announce twice in a row.
    render(<ChatWidgetButton isOpen={true} onClick={vi.fn()} />);
    const button = screen.getByRole('button', { name: /close chat/i });
    expect(button).not.toHaveAttribute('aria-describedby');
  });

  it('should show a "Chat with SMEE" tooltip when closed and a "Close chat" tooltip when open', () => {
    const { rerender } = render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Chat with SMEE');

    rerender(<ChatWidgetButton isOpen={true} onClick={vi.fn()} />);
    expect(screen.getByRole('tooltip')).toHaveTextContent('Close chat');
  });

  // jsdom does not load the stylesheet (vitest runs with css: false), so for
  // these two the variant itself is the contract under test.
  describe('reveal conditions', () => {
    it('reveals the tooltip on keyboard focus only, never on programmatic focus', () => {
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      const tooltip = screen.getByRole('tooltip');

      // group-focus-within matched the focus useFocusTrap programmatically
      // restores to the launcher on close, so every mouse user who closed the
      // chat got the tooltip pinned open beside a button with no focus ring.
      expect(tooltip.className).toContain('peer-focus-visible:opacity-100');
      expect(tooltip.className).not.toContain('focus-within');
      expect(tooltip.className).toContain('group-hover:opacity-100');
    });

    it('lights the platform glow from the whole launcher, not the model raycast', async () => {
      const user = userEvent.setup();
      const { container } = render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await signalIntent(user);
      await screen.findByTestId('smee-mascot');

      // The glow used to be React state fed by an R3F pointer event, i.e. a
      // raycast against the mesh — strictly smaller than the button the tooltip
      // reacts to, and unreachable by keyboard.
      const activeGlow = container.querySelector('[class*="group-hover:opacity-100"][class*="rounded-[50%]"]');
      expect(activeGlow).not.toBeNull();
      expect(activeGlow!.className).toContain('group-has-[:focus-visible]:opacity-100');
    });
  });

  it('should call onClick when clicked', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<ChatWidgetButton isOpen={false} onClick={onClick} />);

    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  describe('first-tap activation', () => {
    // Arriving at the launcher swaps the glyph for the 3D subtree, which can land
    // in the middle of the gesture. When an inner node was the pointerdown target, its
    // removal made the browser drop the click: on a phone the first tap opened
    // nothing. jsdom has no hit testing, so the contract is the CSS that makes
    // the persistent <button> the only hit target.
    it('makes everything inside the button click-through', () => {
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      const button = screen.getByRole('button');
      expect(button.children.length).toBeGreaterThan(0);
      for (const child of Array.from(button.children)) {
        expect(child).toHaveClass('pointer-events-none');
      }
    });

    // The dropped click itself needs a real browser's hit testing (jsdom has
    // none, so a press here "lands" whatever the CSS says). What jsdom can
    // check is the other half of the contract: the <button> that took the
    // press is the same node after the swap, so the release completes a click
    // on the element that saw the pointerdown.
    it('keeps the pressed <button> node in place while the 3D subtree swaps in', async () => {
      const user = userEvent.setup();
      const onClick = vi.fn();
      render(<ChatWidgetButton isOpen={false} onClick={onClick} />);
      const pressed = screen.getByRole('button');

      await user.pointer([{ target: pressed }, { keys: '[MouseLeft>]' }]);
      expect(await screen.findByTestId('smee-mascot')).toBeInTheDocument();
      expect(screen.getByRole('button')).toBe(pressed);
      await user.pointer({ keys: '[/MouseLeft]', target: pressed });

      expect(onClick).toHaveBeenCalledOnce();
    });

    it('hands the hover state to the model instead of letting the canvas raycast it', async () => {
      const user = userEvent.setup();
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await signalIntent(user);
      await screen.findByTestId('smee-mascot');

      expect(mascot.hoveredRef?.current).toBe(true);
      await user.unhover(screen.getByRole('button'));
      expect(mascot.hoveredRef?.current).toBe(false);
    });
  });

  it('sits on a square, solid backplate drawn from the role tokens', () => {
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const button = screen.getByRole('button');
    expect(button).toHaveClass('bg-surface', 'border', 'border-ink/15');
    expect(button.className).not.toMatch(/\brounded/);
    expect(screen.getByRole('tooltip').className).not.toMatch(/\brounded/);
  });

  describe('deferred 3D mount', () => {
    it('paints the static stand-in first and keeps the 3D chunk off the initial load', () => {
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);

      // Nothing has signalled intent and the browser has not gone idle, so the
      // three.js chunk must not be requested yet.
      expect(screen.getByTestId('mascot-fallback')).toBeInTheDocument();
      expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
    });

    it('mounts the 3D mascot once the visitor aims at the launcher', async () => {
      const user = userEvent.setup();
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);

      await signalIntent(user);

      expect(await screen.findByTestId('smee-mascot')).toBeInTheDocument();
      expect(screen.queryByTestId('mascot-fallback')).not.toBeInTheDocument();
    });

    it('mounts the 3D mascot on keyboard focus as well as pointer intent', async () => {
      const user = userEvent.setup();
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);

      await user.tab();
      expect(screen.getByRole('button')).toHaveFocus();

      expect(await screen.findByTestId('smee-mascot')).toBeInTheDocument();
    });

    it('does not download the 3D mascot without visitor intent', async () => {
      expect(typeof window.requestIdleCallback).toBe('undefined');
      vi.useFakeTimers();
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();

      await act(async () => {
        vi.advanceTimersByTime(30000);
      });

      expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
    });

    describe('on touch', () => {
      // The tap is pointerenter + focus + click in one, so mounting on either
      // would load the 3D chunks and the model against the panel's own.
      const tap = () => {
        const button = screen.getByRole('button');
        // jsdom's PointerEvent support varies, so the type is set on the event.
        const enter = new MouseEvent('pointerover', { bubbles: true });
        Object.defineProperty(enter, 'pointerType', { value: 'touch' });
        fireEvent(button, enter);
        // A tap's focus is not :focus-visible.
        const matches = vi.spyOn(button, 'matches').mockReturnValue(false);
        act(() => button.focus());
        matches.mockRestore();
        fireEvent.click(button);
      };
      const settle = (ms = 0) =>
        act(async () => {
          await vi.advanceTimersByTimeAsync(ms);
        });

      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it('leaves the 3D out of the tap that opens the panel, and loads it after the close', async () => {
        const { rerender } = render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        tap();
        rerender(<ChatWidgetButton isOpen onClick={vi.fn()} />);
        await settle(30000);
        expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
        expect(screen.getByTestId('mascot-fallback').querySelector('[data-material-icon="close"]')).not.toBeNull();

        const button = screen.getByRole('button');
        rerender(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        await settle();
        expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
        await settle(1000);
        expect(screen.getByTestId('smee-mascot')).toBeInTheDocument();
        expect(screen.getByRole('button')).toBe(button);
      });

      it('waits for the browser to go idle where it can, and drops the wait on reopen', async () => {
        const requestIdle = vi.fn<typeof window.requestIdleCallback>(() => 7);
        const cancelIdle = vi.fn();
        vi.stubGlobal('requestIdleCallback', requestIdle);
        vi.stubGlobal('cancelIdleCallback', cancelIdle);

        const { rerender } = render(<ChatWidgetButton isOpen onClick={vi.fn()} />);
        expect(requestIdle).not.toHaveBeenCalled();
        rerender(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        expect(requestIdle).toHaveBeenCalledOnce();
        rerender(<ChatWidgetButton isOpen onClick={vi.fn()} />);
        expect(cancelIdle).toHaveBeenCalledExactlyOnceWith(7);

        rerender(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        act(() => requestIdle.mock.lastCall![0]({ didTimeout: false, timeRemaining: () => 10 }));
        await settle();
        expect(screen.getByTestId('smee-mascot')).toBeInTheDocument();
      });

      it('drops the wait when the launcher unmounts', async () => {
        const { rerender, unmount } = render(<ChatWidgetButton isOpen onClick={vi.fn()} />);
        rerender(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        expect(vi.getTimerCount()).toBeGreaterThan(0);
        unmount();
        expect(vi.getTimerCount()).toBe(0);
      });
    });
  });

  it('mounts the 3D mascot when WebGL is supported', async () => {
    const user = userEvent.setup();
    mockedCheckWebGL.mockReturnValue(true);
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    await signalIntent(user);

    expect(await screen.findByTestId('smee-mascot')).toBeInTheDocument();
    expect(screen.queryByTestId('mascot-fallback')).not.toBeInTheDocument();
  });

  it('renders a static fallback (not the 3D mascot) when WebGL is unsupported, and stays clickable', async () => {
    const user = userEvent.setup();
    mockedCheckWebGL.mockReturnValue(false);
    const onClick = vi.fn();
    render(<ChatWidgetButton isOpen={false} onClick={onClick} />);
    await signalIntent(user);

    expect(screen.getByTestId('mascot-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('skips the 3D mascot during a build-time prerender crawl, even with WebGL', async () => {
    const user = userEvent.setup();
    mockedCheckWebGL.mockReturnValue(true);
    mockedIsPrerender.mockReturnValue(true);
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    await signalIntent(user);

    expect(screen.getByTestId('mascot-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
  });

  it('falls back to the static stand-in when the WebGL context is lost after mount', async () => {
    const user = userEvent.setup();
    render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    await signalIntent(user);
    expect(await screen.findByTestId('smee-mascot')).toBeInTheDocument();

    // three.js preventDefaults webglcontextlost and then renders nothing, so
    // without this the launcher would just go blank with no route back.
    expect(mascot.onContextLost).toBeTypeOf('function');
    await act(async () => {
      mascot.onContextLost!();
    });

    expect(screen.getByTestId('mascot-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('smee-mascot')).not.toBeInTheDocument();
  });

  it('shows a close glyph in the static stand-in when the panel is open', () => {
    mockedCheckWebGL.mockReturnValue(false);
    const { rerender } = render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    const standIn = () => screen.getByTestId('mascot-fallback');
    expect(standIn().querySelector('[data-smee-glyph]')).not.toBeNull();
    expect(standIn().querySelector('[data-material-icon]')).toBeNull();

    // The fallback is the launcher's entire visual on blocklisted GPUs, so it
    // has to express open/closed too — it used to render the same icon either way.
    rerender(<ChatWidgetButton isOpen={true} onClick={vi.fn()} />);
    expect(standIn().querySelector('[data-smee-glyph]')).toBeNull();
    expect(standIn().querySelector('[data-material-icon]')).toHaveAttribute('data-material-icon', 'close');
  });

  it('shows a legible close cue over the 3D mascot when the panel is open', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
    await signalIntent(user);
    await screen.findByTestId('smee-mascot');

    const button = screen.getByRole('button');
    expect(button.querySelector('[data-material-icon="close"]')).toBeNull();

    rerender(<ChatWidgetButton isOpen={true} onClick={vi.fn()} />);
    const closeGlyph = button.querySelector('[data-material-icon="close"]');
    expect(closeGlyph).not.toBeNull();
    // Not the sub-legible 10px glyph that used to sit inside the glow platform.
    expect(closeGlyph).toHaveClass('text-xl');
  });
  describe("stepping aside for a page's own controls", () => {
    // jsdom has no layout: stand in boxes for the launcher and a page region.
    const LAUNCHER_BOX = new DOMRect(292, 700, 74, 84);
    const UNDER_LAUNCHER = new DOMRect(20, 664, 350, 48);
    const SCROLLED_AWAY = new DOMRect(20, 100, 350, 48);

    const launcher = () => screen.getByRole('button').parentElement as HTMLElement;
    const isHidden = () => launcher().classList.contains('invisible');
    const nextFrame = () =>
      act(async () => {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      });

    let cleanups: Array<() => void> = [];
    const reserve = (rect: DOMRect) => {
      const region = document.createElement('div');
      const box = vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(rect);
      document.body.appendChild(region);
      const remove = addLauncherClearance(region);
      cleanups.push(() => {
        remove();
        region.remove();
      });
      return { box, remove };
    };

    beforeEach(() => {
      vi.spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect').mockReturnValue(LAUNCHER_BOX);
    });

    afterEach(() => {
      cleanups.forEach((cleanup) => cleanup());
      cleanups = [];
      vi.restoreAllMocks();
    });

    it('is hidden in the server markup too, so hydration matches the first client render', () => {
      const html = renderToStaticMarkup(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      expect(html).toMatch(/^<span class="[^"]*\binvisible opacity-0\b/);
    });

    it('waits for its first measurement hidden, then shows on a page that reserves nothing', async () => {
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      // The first render is also the prerendered markup: it must not paint over
      // the controls before it knows where they are.
      expect(isHidden()).toBe(true);

      await nextFrame();
      expect(isHidden()).toBe(false);
      expect(launcher()).toHaveClass('visible', 'opacity-100');
    });

    it('hides out of the tab order while a reserved control is under it, and returns once it scrolls away', async () => {
      const { box } = await act(async () => reserve(UNDER_LAUNCHER));
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();

      // visibility:hidden (Tailwind invisible) takes it out of the tab order
      // and the accessibility tree; opacity alone would leave an invisible stop.
      expect(launcher()).toHaveClass('invisible', 'opacity-0');
      // The "Chat landmark" CSS hides the <aside> around it on this attribute.
      expect(launcher()).toHaveAttribute('data-stepped-aside');

      box.mockReturnValue(SCROLLED_AWAY);
      window.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(isHidden()).toBe(false);
      expect(launcher()).not.toHaveAttribute('data-stepped-aside');

      box.mockReturnValue(UNDER_LAUNCHER);
      window.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(isHidden()).toBe(true);
    });

    it('pauses the 3D mascot while it is hidden', async () => {
      const { box } = await act(async () => reserve(SCROLLED_AWAY));
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();
      await signalIntent(userEvent.setup());
      await screen.findByTestId('smee-mascot');
      expect(mascot.paused).toBe(false);

      box.mockReturnValue(UNDER_LAUNCHER);
      window.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(isHidden()).toBe(true);
      expect(mascot.paused).toBe(true);
    });

    it('comes back when the page that reserved the corner goes away', async () => {
      const { remove } = await act(async () => reserve(UNDER_LAUNCHER));
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();
      expect(isHidden()).toBe(true);

      await act(async () => remove());
      await nextFrame();
      expect(isHidden()).toBe(false);
    });

    it('steps aside for a form that mounts after it, such as a section that renders late', async () => {
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();
      expect(isHidden()).toBe(false);

      // No scroll and no resize: the registration itself asks for a measurement.
      await act(async () => reserve(UNDER_LAUNCHER));
      await nextFrame();
      expect(isHidden()).toBe(true);
    });

    it('sees a region marked in the markup before its page has registered it', async () => {
      // A hydrating page: the attribute is in the prerendered HTML, the
      // registration waits for the page's effects.
      const region = document.createElement('form');
      region.setAttribute('data-launcher-clearance', '');
      vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(UNDER_LAUNCHER);
      document.body.appendChild(region);
      cleanups.push(() => region.remove());

      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();
      expect(isHidden()).toBe(true);
    });

    describe('when a region changes size without a scroll', () => {
      // jsdom has no ResizeObserver; this one records what is observed and
      // lets the test report a resize.
      let observed: Element[] = [];
      let observedBoxes = new Map<Element, string | undefined>();
      let reportResize: () => void = () => {};

      beforeEach(() => {
        observed = [];
        observedBoxes = new Map();
        vi.stubGlobal(
          'ResizeObserver',
          class {
            constructor(callback: () => void) {
              reportResize = callback;
            }
            observe(element: Element, options?: ResizeObserverOptions) {
              observed.push(element);
              observedBoxes.set(element, options?.box);
            }
            unobserve() {}
            disconnect() {
              observed = [];
            }
          },
        );
      });

      afterEach(() => {
        vi.unstubAllGlobals();
      });

      it('measures again, as when the /contact form grows by its speaking fields', async () => {
        const region = document.createElement('form');
        const box = vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(SCROLLED_AWAY);
        document.body.appendChild(region);
        const remove = await act(async () => addLauncherClearance(region));
        cleanups.push(() => {
          remove();
          region.remove();
        });
        render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        await nextFrame();
        expect(isHidden()).toBe(false);
        // The region and the body (the launcher's own box moves with its padding).
        expect(observed).toEqual(expect.arrayContaining([region, document.body]));

        // The form now reaches down into the launcher's corner.
        box.mockReturnValue(new DOMRect(20, 100, 350, 640));
        act(() => reportResize());
        await nextFrame();
        expect(isHidden()).toBe(true);
      });

      it('watches the body by its border box, which the consent strip’s padding changes', async () => {
        // The strip raises the launcher by padding <body>: the content box,
        // which a ResizeObserver reports by default, stays as it was.
        await act(async () => reserve(SCROLLED_AWAY));
        render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        await nextFrame();

        expect(observedBoxes.get(document.body)).toBe('border-box');
      });

      it('watches a region that registers after the launcher mounted', async () => {
        render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
        await nextFrame();
        expect(observed).toEqual([]);

        const region = document.createElement('form');
        vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(SCROLLED_AWAY);
        document.body.appendChild(region);
        const remove = await act(async () => addLauncherClearance(region));
        cleanups.push(() => {
          remove();
          region.remove();
        });
        expect(observed).toEqual(expect.arrayContaining([region, document.body]));
      });
    });

    it('stays put while the panel is open, as the close control', async () => {
      await act(async () => reserve(UNDER_LAUNCHER));
      render(<ChatWidgetButton isOpen onClick={vi.fn()} />);
      await nextFrame();

      expect(isHidden()).toBe(false);
    });

    it('does not hide under focus, which would drop it to <body>', async () => {
      const { box } = await act(async () => reserve(SCROLLED_AWAY));
      render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />);
      await nextFrame();
      act(() => screen.getByRole('button').focus());

      box.mockReturnValue(UNDER_LAUNCHER);
      window.dispatchEvent(new Event('scroll'));
      await nextFrame();
      expect(isHidden()).toBe(false);
      expect(screen.getByRole('button')).toHaveFocus();

      act(() => screen.getByRole('button').blur());
      expect(isHidden()).toBe(true);
    });

    // A page reserves its forms and corner actions. Any other link can still
    // be parked in the launcher's corner by Tab on a phone (a /podcast
    // transcript link was, 81% covered with its focus ring), so the control
    // the keyboard is on is kept clear for as long as it holds focus.
    describe('for the control the keyboard is on', () => {
      const UNDER_CORNER = new DOMRect(286, 686, 44, 44);
      const WHOLE_PAGE = new DOMRect(0, 0, 390, 4000);

      const addElement = (element: HTMLElement, rect: DOMRect) => {
        const box = vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(rect);
        document.body.appendChild(element);
        cleanups.push(() => element.remove());
        return { element, box };
      };
      const addLink = (rect: DOMRect) => {
        const link = document.createElement('a');
        link.href = '#transcript';
        const { box } = addElement(link, rect);
        return { link, box };
      };
      // jsdom never matches :focus-visible on focus set by script, so each
      // test says which kind of focus it is.
      const focusRing = (control: HTMLElement, drawn: boolean) =>
        vi.spyOn(control, 'matches').mockImplementation((selector) => drawn && selector === ':focus-visible');
      /** Focus as Tab gives it: the browser draws the focus ring. */
      const focusByKeyboard = (control: HTMLElement) => {
        focusRing(control, true);
        act(() => control.focus());
      };
      /** Focus as a tap or a click gives it: no focus ring. */
      const focusByPointer = (control: HTMLElement) => {
        focusRing(control, false);
        act(() => control.focus());
      };
      const mount = async (isOpen = false) => {
        render(<ChatWidgetButton isOpen={isOpen} onClick={vi.fn()} />);
        await nextFrame();
      };
      const launcherMeasurements = () => vi.mocked(HTMLSpanElement.prototype.getBoundingClientRect).mock.calls.length;

      it('steps aside while the keyboard is on a control under it', async () => {
        const { link } = addLink(UNDER_CORNER);
        await mount();
        expect(isHidden()).toBe(false);

        focusByKeyboard(link);
        await nextFrame();
        expect(launcher()).toHaveClass('invisible', 'opacity-0');
        expect(launcher()).toHaveAttribute('data-stepped-aside');
      });

      it('sees a control that was focused before it mounted, as on a Tab into the prerendered page', async () => {
        const { link } = addLink(UNDER_CORNER);
        focusByKeyboard(link);
        await mount();

        expect(isHidden()).toBe(true);
      });

      it('stays for a tap or a click, whose focus draws no ring', async () => {
        const { link } = addLink(UNDER_CORNER);
        await mount();

        focusByPointer(link);
        await nextFrame();
        expect(link).toHaveFocus();
        expect(isHidden()).toBe(false);
      });

      it('steps aside once a key gives the clicked control its focus ring', async () => {
        const { link } = addLink(UNDER_CORNER);
        await mount();
        focusByPointer(link);
        await nextFrame();
        expect(isHidden()).toBe(false);

        // The browser starts matching :focus-visible on the next key, with no
        // focus event to announce it.
        focusRing(link, true);
        fireEvent.keyDown(link, { key: 'Enter' });
        await nextFrame();
        await nextFrame();
        expect(isHidden()).toBe(true);
      });

      // A whole-card link (stretched-link) is ringed round its card: on a
      // /links row the title stood clear of the launcher while the launcher was
      // drawn over the row's arrow and the end of its focus ring.
      it('keeps clear of the card a whole-card link is ringed round, not only its title', async () => {
        const TITLE = new DOMRect(112, 652, 96, 26);
        const CARD = new DOMRect(20, 638, 350, 77);
        const card = addElement(document.createElement('article'), CARD);
        const link = document.createElement('a');
        link.href = '/elsewhere';
        link.className = 'stretched-link';
        vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(TITLE);
        // jsdom has no layout: the card is the link's positioned ancestor.
        vi.spyOn(link, 'offsetParent', 'get').mockReturnValue(card.element);
        card.element.appendChild(document.createElement('h3')).appendChild(link);
        await mount();
        expect(isHidden()).toBe(false);

        focusByKeyboard(link);
        await nextFrame();
        expect(isHidden()).toBe(true);

        // The card, not the title, decides when the launcher is back.
        card.box.mockReturnValue(SCROLLED_AWAY);
        window.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(isHidden()).toBe(false);

        card.box.mockReturnValue(CARD);
        window.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(isHidden()).toBe(true);

        // Focus leaves the link, which is what the card was held for.
        act(() => link.blur());
        await nextFrame();
        expect(isHidden()).toBe(false);
      });

      it('returns when focus moves on', async () => {
        const { link } = addLink(UNDER_CORNER);
        const elsewhere = addLink(SCROLLED_AWAY).link;
        await mount();
        focusByKeyboard(link);
        await nextFrame();
        expect(isHidden()).toBe(true);

        focusByKeyboard(elsewhere);
        await nextFrame();
        expect(isHidden()).toBe(false);

        act(() => elsewhere.blur());
        await nextFrame();
        expect(isHidden()).toBe(false);
      });

      it('returns when the control is scrolled clear, and measures on scroll only while it holds focus', async () => {
        const { link, box } = addLink(UNDER_CORNER);
        await mount();
        focusByKeyboard(link);
        await nextFrame();
        expect(isHidden()).toBe(true);

        box.mockReturnValue(SCROLLED_AWAY);
        window.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(isHidden()).toBe(false);
        expect(link).toHaveFocus();

        box.mockReturnValue(UNDER_CORNER);
        window.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(isHidden()).toBe(true);

        // No page reserved anything, so with the focus gone no scroll frame
        // costs a measurement.
        act(() => link.blur());
        await nextFrame();
        const measured = launcherMeasurements();
        window.dispatchEvent(new Event('scroll'));
        window.dispatchEvent(new Event('resize'));
        await nextFrame();
        expect(launcherMeasurements()).toBe(measured);
      });

      it('stays put while the panel is open, as the close control', async () => {
        const { link } = addLink(UNDER_CORNER);
        await mount(true);

        focusByKeyboard(link);
        await nextFrame();
        expect(isHidden()).toBe(false);
      });

      it('ignores what a navigation focuses: <main> spans the page and is not a control', async () => {
        // ScrollToTop moves focus to <main> (tabindex -1) after a navigation,
        // and focus set by script after a key press is :focus-visible.
        const main = document.createElement('main');
        main.tabIndex = -1;
        addElement(main, WHOLE_PAGE);
        await mount();

        focusByKeyboard(main);
        await nextFrame();
        expect(main).toHaveFocus();
        expect(isHidden()).toBe(false);
      });

      it('ignores focus inside the chat widget itself', async () => {
        const widget = document.createElement('div');
        widget.setAttribute('data-vt-persist', 'chat-widget');
        document.body.appendChild(widget);
        cleanups.push(() => widget.remove());
        const panelControl = document.createElement('a');
        panelControl.href = '#panel';
        vi.spyOn(panelControl, 'getBoundingClientRect').mockReturnValue(UNDER_CORNER);
        // React empties the container it renders into, so the launcher gets
        // one of its own beside the control.
        widget.append(panelControl, document.createElement('div'));
        render(<ChatWidgetButton isOpen={false} onClick={vi.fn()} />, { container: widget.lastElementChild! });
        await nextFrame();

        focusByKeyboard(panelControl);
        await nextFrame();
        expect(panelControl).toHaveFocus();
        expect(isHidden()).toBe(false);
      });

      describe('when Tab leaves the control', () => {
        // The browser picks Tab's next stop while the control still has focus,
        // and a hidden launcher is not a stop: without this it is passed over
        // whenever it is the control's neighbour in the tab order.
        const isTabStop = () => launcher().classList.contains('visible');
        const isSeen = () => !launcher().classList.contains('opacity-0');

        it('is a tab stop again before the browser looks for the next one, still unseen', async () => {
          const { link } = addLink(UNDER_CORNER);
          await mount();
          focusByKeyboard(link);
          await nextFrame();
          expect(isHidden()).toBe(true);

          // No frame in between: the key's default action follows its dispatch.
          fireEvent.keyDown(link, { key: 'Tab' });
          expect(isTabStop()).toBe(true);
          // Nothing is drawn over the control, or over the one focus moves to.
          expect(isSeen()).toBe(false);
          expect(launcher()).toHaveClass('pointer-events-none');
          expect(launcher()).toHaveAttribute('data-stepped-aside');
        });

        it('shows when the focus lands on it', async () => {
          const { link } = addLink(UNDER_CORNER);
          await mount();
          focusByKeyboard(link);
          await nextFrame();

          fireEvent.keyDown(link, { key: 'Tab' });
          act(() => screen.getByRole('button').focus());
          expect(launcher()).toHaveClass('visible', 'opacity-100');
          expect(launcher()).not.toHaveClass('pointer-events-none');
          await nextFrame();
          await nextFrame();
          expect(screen.getByRole('button')).toHaveFocus();
          expect(launcher()).toHaveClass('visible', 'opacity-100');
        });

        it('works for Shift+Tab, when the launcher is the stop before the control', async () => {
          const { link } = addLink(UNDER_CORNER);
          await mount();
          focusByKeyboard(link);
          await nextFrame();

          fireEvent.keyDown(link, { key: 'Tab', shiftKey: true });
          expect(isTabStop()).toBe(true);
        });

        it('is hidden again a frame later, whether the focus moved on or stayed', async () => {
          const { link } = addLink(UNDER_CORNER);
          const next = addLink(new DOMRect(20, 676, 350, 150)).link;
          await mount();
          focusByKeyboard(link);
          await nextFrame();

          fireEvent.keyDown(link, { key: 'Tab' });
          await nextFrame();
          expect(link).toHaveFocus();
          expect(isHidden()).toBe(true);

          // On to another control that reaches under the launcher: it was
          // never seen in between.
          fireEvent.keyDown(link, { key: 'Tab' });
          expect(isSeen()).toBe(false);
          focusByKeyboard(next);
          expect(isSeen()).toBe(false);
          await nextFrame();
          expect(isHidden()).toBe(true);
        });

        it('leaves a Tab that the page handled itself, and one that changes tabs', async () => {
          const { link } = addLink(UNDER_CORNER);
          link.addEventListener('keydown', (event) => {
            if (!event.ctrlKey) event.preventDefault();
          });
          await mount();
          focusByKeyboard(link);
          await nextFrame();

          fireEvent.keyDown(link, { key: 'Tab' });
          expect(isHidden()).toBe(true);
          fireEvent.keyDown(link, { key: 'Tab', ctrlKey: true });
          expect(isHidden()).toBe(true);
        });

        it('stays aside for a region a page reserved, as before', async () => {
          // The focused control is clear of the launcher; a reserved form is
          // what it stepped aside for.
          await act(async () => reserve(UNDER_LAUNCHER));
          const { link } = addLink(SCROLLED_AWAY);
          await mount();
          focusByKeyboard(link);
          await nextFrame();
          expect(isHidden()).toBe(true);

          fireEvent.keyDown(link, { key: 'Tab' });
          expect(isHidden()).toBe(true);
        });
      });
    });
  });
});

describe('the chat landmark', () => {
  it('is hidden with the launcher, so it is never an empty landmark', () => {
    const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../index.css'), 'utf8');
    const app = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../App.tsx'), 'utf8');
    expect(app).toMatch(/<aside aria-label="Chat with SMEE" data-chat-landmark="">/);
    expect(css).toMatch(/\[data-chat-landmark\]:has\(\[data-stepped-aside\]\)\s*\{\s*visibility: hidden;/);
  });
});
