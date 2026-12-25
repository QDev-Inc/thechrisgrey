import type { MutableRefObject } from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FakeIntersectionObserver } from '../../../test/intersectionObserverMock';
import { checkWebGLSupport } from '../../../utils/checkWebGL';
import { isPrerender } from '../../../utils/prerender';
import { clusters } from '../../../data/infrastructureTopology';
import { InfraTopology } from '../InfraTopology';
import type { TopologyControlHandle } from '../TopologyScene';

vi.mock('../../../utils/checkWebGL', () => ({
  checkWebGLSupport: vi.fn(),
}));

vi.mock('../../../utils/prerender', () => ({
  isPrerender: vi.fn(() => false),
}));

// Records the handle the section passes down, so a test can stand in for the
// scene once it is ready to move its camera.
const scene = vi.hoisted(() => ({ controlRef: null as MutableRefObject<TopologyControlHandle | null> | null }));
vi.mock('../TopologyScene', () => ({
  TopologyScene: ({
    active,
    controlRef,
  }: {
    active?: boolean;
    controlRef: MutableRefObject<TopologyControlHandle | null>;
  }) => {
    scene.controlRef = controlRef;
    return <div data-testid="topology-scene" data-active={active} />;
  },
}));

vi.mock('../TopologyFallback2D', () => ({
  TopologyFallback2D: () => <div data-testid="topology-fallback" />,
}));

// Mock useMediaQuery -- default to desktop
const viewport = vi.hoisted(() => ({ isDesktop: true }));
vi.mock('../../../hooks/useMediaQuery', () => ({
  useMediaQuery: (query: string) => query === '(min-width: 768px)' && viewport.isDesktop,
}));

vi.mock('gsap', async () => (await import('../../../test/gsapMock')).createGsapMock());

const mockedCheckWebGL = vi.mocked(checkWebGLSupport);
const mockedIsPrerender = vi.mocked(isPrerender);

describe('InfraTopology', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedIsPrerender.mockReturnValue(false);
    viewport.isDesktop = true;
    scene.controlRef = null;
  });

  it('renders section header "What is the infrastructure stack?"', () => {
    mockedCheckWebGL.mockReturnValue(false);
    render(<InfraTopology />);

    expect(screen.getByText('What is the infrastructure stack?')).toBeInTheDocument();
  });

  it('renders the fallback when checkWebGLSupport returns false', () => {
    mockedCheckWebGL.mockReturnValue(false);
    render(<InfraTopology />);

    expect(screen.getByTestId('topology-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('topology-scene')).not.toBeInTheDocument();
  });

  it('renders the 2D fallback during a build-time prerender crawl, even with WebGL', () => {
    mockedCheckWebGL.mockReturnValue(true);
    mockedIsPrerender.mockReturnValue(true);
    render(<InfraTopology />);

    expect(screen.getByTestId('topology-fallback')).toBeInTheDocument();
    expect(screen.queryByTestId('topology-scene')).not.toBeInTheDocument();
  });

  it('loads the 3D scene on demand on a desktop with WebGL', async () => {
    mockedCheckWebGL.mockReturnValue(true);
    render(<InfraTopology />);

    // jsdom has no IntersectionObserver: the scene mounts at once and runs.
    expect(await screen.findByTestId('topology-scene')).toHaveAttribute('data-active', 'true');
    expect(screen.queryByTestId('topology-fallback')).not.toBeInTheDocument();
  });

  it('never probes for WebGL on a phone, which always gets the 2D diagram', () => {
    viewport.isDesktop = false;
    render(<InfraTopology />);

    expect(screen.getByTestId('topology-fallback')).toBeInTheDocument();
    expect(mockedCheckWebGL).not.toHaveBeenCalled();
  });

  describe('with the stage far down the page', () => {
    const NEAR = '600px 0px';
    const ON_SCREEN = '200px 0px';
    const [first] = clusters;
    const clusterButton = () => screen.getByRole('button', { name: new RegExp(`${first.label}$`) });

    beforeEach(() => {
      FakeIntersectionObserver.instances = [];
      vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
      mockedCheckWebGL.mockReturnValue(true);
    });
    afterEach(() => vi.unstubAllGlobals());

    it('mounts the scene only once the stage comes near, without showing the 2D diagram meanwhile', async () => {
      render(<InfraTopology />);
      FakeIntersectionObserver.report(false, NEAR);
      FakeIntersectionObserver.report(false, ON_SCREEN);
      // Flush the lazy import, had one started.
      await act(async () => {});
      expect(screen.queryByTestId('topology-scene')).not.toBeInTheDocument();
      expect(screen.queryByTestId('topology-fallback')).not.toBeInTheDocument();

      FakeIntersectionObserver.report(true, NEAR);
      expect(await screen.findByTestId('topology-scene')).toHaveAttribute('data-active', 'false');
    });

    it('runs the scene only while the stage is on screen, and keeps it mounted', async () => {
      render(<InfraTopology />);
      FakeIntersectionObserver.report(true, NEAR);
      const mounted = await screen.findByTestId('topology-scene');

      FakeIntersectionObserver.report(true, ON_SCREEN);
      expect(mounted).toHaveAttribute('data-active', 'true');
      FakeIntersectionObserver.report(false, ON_SCREEN);
      expect(mounted).toHaveAttribute('data-active', 'false');
      expect(screen.getByTestId('topology-scene')).toBe(mounted);
    });

    it('opens and closes the detail panel before the scene has loaded', async () => {
      const user = userEvent.setup();
      render(<InfraTopology />);

      await user.click(clusterButton());
      const detail = screen.getByRole('dialog', { name: first.label });
      expect(clusterButton()).toHaveAttribute('aria-pressed', 'true');
      // The click also asks for the scene it was meant for.
      expect(await screen.findByTestId('topology-scene')).toBeInTheDocument();

      await user.click(within(detail).getByRole('button', { name: 'Close detail panel' }));
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(clusterButton()).toHaveAttribute('aria-pressed', 'false');
    });

    it('leaves selection to the scene once it is ready', async () => {
      const user = userEvent.setup();
      render(<InfraTopology />);
      FakeIntersectionObserver.report(true, NEAR);
      await screen.findByTestId('topology-scene');
      const handle = { rotateBy: vi.fn(), zoomBy: vi.fn(), reset: vi.fn(), flyTo: vi.fn() };
      scene.controlRef!.current = handle;

      await user.click(clusterButton());
      expect(handle.flyTo).toHaveBeenCalledExactlyOnceWith(first.id);
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
  });
});
