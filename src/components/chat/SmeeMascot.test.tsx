import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import SmeeMascot from './SmeeMascot';

// The 3D layer is mocked wholesale (jsdom has no WebGL), following the same
// convention as the other 3D surfaces in the repo — but here the mocks RECORD
// what the component hands R3F, so the reduced-motion / tab-visibility contract
// is actually observed rather than mocked away.
const r3f = vi.hoisted(() => ({
  frameCallbacks: [] as Array<(state: { clock: { elapsedTime: number } }) => void>,
  glCanvas: null as HTMLCanvasElement | null,
  created: false,
}));

vi.mock('@react-three/fiber', () => ({
  Canvas: ({
    children,
    frameloop,
    onCreated,
    style,
  }: {
    children: React.ReactNode;
    frameloop?: string;
    onCreated?: (state: { gl: { domElement: HTMLCanvasElement } }) => void;
    style?: React.CSSProperties;
  }) => {
    if (!r3f.created && onCreated) {
      r3f.created = true;
      r3f.glCanvas = document.createElement('canvas');
      onCreated({ gl: { domElement: r3f.glCanvas } });
    }
    return (
      <div data-testid="r3f-canvas" data-frameloop={frameloop} style={style}>
        {children}
      </div>
    );
  },
  useFrame: (cb: (state: { clock: { elapsedTime: number } }) => void) => {
    r3f.frameCallbacks.push(cb);
  },
}));

const setReducedMotion = (matches: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
};

const setDocumentHidden = (hidden: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
};

/**
 * R3F's `<group>` renders as an unknown DOM element in jsdom, so it has no
 * three.js transform objects. Giving every group stand-ins lets the captured
 * useFrame callback run for real: if the `!animate` guard is ever dropped, these
 * values move under reduced motion and the test fails. Returns the outer group,
 * which carries the whole figure's motion.
 */
interface GroupTransforms {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number };
  scale: { x: number; y: number; z: number };
}

function primeGroupTransforms(container: HTMLElement) {
  const groups = [...container.querySelectorAll('group')] as unknown as GroupTransforms[];
  if (groups.length === 0) throw new Error('SmeeModel did not render its groups');
  for (const group of groups) {
    group.position = { x: 0, y: 0, z: 0 };
    group.rotation = { x: 0, y: 0, z: 0 };
    group.scale = { x: 1, y: 1, z: 1 };
  }
  return groups[0];
}

const runFrame = (elapsedTime = 1.5) => {
  expect(r3f.frameCallbacks).toHaveLength(1);
  act(() => {
    r3f.frameCallbacks[0]({ clock: { elapsedTime } });
  });
};

describe('SmeeMascot', () => {
  let consoleError: typeof console.error;

  beforeEach(() => {
    r3f.frameCallbacks = [];
    r3f.glCanvas = null;
    r3f.created = false;
    setReducedMotion(false);
    setDocumentHidden(false);

    // React logs a casing warning for every R3F intrinsic (<ambientLight>,
    // <primitive>) rendered as a DOM element here. Filter just those; anything
    // else still surfaces.
    consoleError = console.error;
    vi.spyOn(console, 'error').mockImplementation((...args: unknown[]) => {
      const message = String(args[0] ?? '');
      if (/incorrect casing|unrecognized in this browser|non-boolean attribute|Invalid DOM property/i.test(message)) {
        return;
      }
      consoleError(...args);
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setReducedMotion(false);
    setDocumentHidden(false);
  });

  describe('frameloop contract', () => {
    it('runs the loop continuously when the tab is visible and motion is allowed', () => {
      render(<SmeeMascot />);
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always');
    });

    it('renders on demand only under prefers-reduced-motion', () => {
      setReducedMotion(true);
      render(<SmeeMascot />);
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'demand');
    });

    it('stops the loop while the tab is backgrounded and resumes on return', () => {
      render(<SmeeMascot />);
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always');

      setDocumentHidden(true);
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'never');

      setDocumentHidden(false);
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always');
    });

    it('stops the loop while the launcher is hidden and resumes when it returns', () => {
      const { rerender } = render(<SmeeMascot paused />);
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'never');

      rerender(<SmeeMascot paused={false} />);
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'always');
    });

    it('keeps honoring reduced motion even while the tab is visible', () => {
      // The visibility branch must not be allowed to override the accessibility
      // one: 'demand' wins over 'always'.
      setReducedMotion(true);
      render(<SmeeMascot />);

      setDocumentHidden(false);
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(screen.getByTestId('r3f-canvas')).toHaveAttribute('data-frameloop', 'demand');
    });
  });

  describe('idle animation', () => {
    it('animates the model on each frame when motion is allowed', () => {
      const { container } = render(<SmeeMascot />);
      const group = primeGroupTransforms(container);

      runFrame();

      expect(group.position.y).not.toBe(0);
      expect(group.rotation.z).not.toBe(0);
    });

    it('leaves the model untouched under prefers-reduced-motion', () => {
      setReducedMotion(true);
      const { container } = render(<SmeeMascot />);
      const group = primeGroupTransforms(container);

      runFrame();

      expect(group.position).toEqual({ x: 0, y: 0, z: 0 });
      expect(group.rotation).toEqual({ x: 0, y: 0, z: 0 });
    });
  });

  describe('hover lift', () => {
    it('lifts the model while the launcher reports hover, and settles when it ends', () => {
      const hoveredRef = { current: true };
      const { container } = render(<SmeeMascot hoveredRef={hoveredRef} />);
      const group = primeGroupTransforms(container);
      // Same clock, so the float and sway terms match: only the lift differs.
      runFrame(0);
      const lifted = group.position.y;
      expect(lifted).toBeGreaterThan(0);

      hoveredRef.current = false;
      runFrame(0);
      expect(group.position.y).toBeLessThan(lifted);
    });

    it('never makes the canvas a hit target', () => {
      // R3F's wrapper defaults to pointer-events: auto. If the canvas takes the
      // pointerdown, a subtree swap in the launcher mid-tap removes the target
      // and the browser drops the click (the first tap on a phone did nothing).
      render(<SmeeMascot />);
      expect(screen.getByTestId('r3f-canvas')).toHaveStyle({ pointerEvents: 'none' });
      expect(screen.getByTestId('r3f-canvas').parentElement).toHaveStyle({ pointerEvents: 'none' });
    });
  });

  describe('WebGL context loss', () => {
    it('tells the caller when the context is lost after mount', () => {
      const onContextLost = vi.fn();
      render(<SmeeMascot onContextLost={onContextLost} />);

      expect(r3f.glCanvas).not.toBeNull();
      act(() => {
        r3f.glCanvas!.dispatchEvent(new Event('webglcontextlost'));
      });

      expect(onContextLost).toHaveBeenCalledOnce();
    });

    it('detaches the listener on unmount', () => {
      const onContextLost = vi.fn();
      const { unmount } = render(<SmeeMascot onContextLost={onContextLost} />);
      const canvasEl = r3f.glCanvas!;

      unmount();
      canvasEl.dispatchEvent(new Event('webglcontextlost'));

      expect(onContextLost).not.toHaveBeenCalled();
    });

    it('does not throw when no handler is supplied', () => {
      render(<SmeeMascot />);
      expect(() => r3f.glCanvas!.dispatchEvent(new Event('webglcontextlost'))).not.toThrow();
    });
  });
});
