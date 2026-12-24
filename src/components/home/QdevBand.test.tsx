import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FakeIntersectionObserver } from '../../test/intersectionObserverMock';
import { checkWebGLSupport } from '../../utils/checkWebGL';
import { isMotionDisabled } from '../../utils/motion';
import { QdevBand } from './QdevBand';

vi.mock('../../utils/checkWebGL', () => ({ checkWebGLSupport: vi.fn() }));
vi.mock('../../utils/motion', () => ({ isMotionDisabled: vi.fn() }));
vi.mock('./InterferenceField', () => ({ default: () => <div data-testid="interference-field" /> }));

const mockedCheckWebGL = vi.mocked(checkWebGLSupport);
const mockedMotionDisabled = vi.mocked(isMotionDisabled);

/** The margin that mounts the field ahead of the band; the ping's observer has none. */
const FIELD_MARGIN = '400px 0px';
const band = () => screen.getByRole('region', { name: 'QDEV INC' });
const staticRings = () => band().querySelector('svg[viewBox="0 0 1200 600"]')!;

describe('QdevBand', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
    mockedCheckWebGL.mockReturnValue(true);
    mockedMotionDisabled.mockReturnValue(false);
  });

  afterEach(() => vi.unstubAllGlobals());

  describe('interference field', () => {
    it('creates no WebGL context until the band is near the viewport, then probes once', async () => {
      render(<QdevBand />);
      FakeIntersectionObserver.report(false, FIELD_MARGIN);
      expect(mockedCheckWebGL).not.toHaveBeenCalled();
      expect(screen.queryByTestId('interference-field')).not.toBeInTheDocument();

      FakeIntersectionObserver.report(true, FIELD_MARGIN);
      expect(await screen.findByTestId('interference-field')).toBeInTheDocument();
      expect(FakeIntersectionObserver.withMargin(FIELD_MARGIN)).toBeUndefined();
      expect(mockedCheckWebGL).toHaveBeenCalledOnce();
    });

    it('keeps the static rings when WebGL is unavailable', () => {
      mockedCheckWebGL.mockReturnValue(false);
      render(<QdevBand />);
      FakeIntersectionObserver.report(true, FIELD_MARGIN);

      expect(mockedCheckWebGL).toHaveBeenCalledOnce();
      expect(screen.queryByTestId('interference-field')).not.toBeInTheDocument();
      expect(staticRings()).toHaveClass('opacity-20');
    });

    it('observes and probes nothing when motion is disabled', () => {
      mockedMotionDisabled.mockReturnValue(true);
      render(<QdevBand />);

      expect(FakeIntersectionObserver.instances).toHaveLength(0);
      expect(mockedCheckWebGL).not.toHaveBeenCalled();
      expect(staticRings()).toHaveClass('opacity-20');
    });
  });

  describe('ping', () => {
    it('runs in the server markup, so it needs no script', () => {
      const html = renderToStaticMarkup(<QdevBand />);
      expect(html).toContain('motion-safe:animate-ping');
      // The class that names the paused state is there; the attribute is not.
      expect(html).not.toMatch(/<section[^>]*data-offscreen/);
    });

    it('pauses while the band is off screen and resumes each time it returns', () => {
      render(<QdevBand />);
      expect(band()).not.toHaveAttribute('data-offscreen');

      for (let visit = 0; visit < 2; visit++) {
        FakeIntersectionObserver.report(false);
        expect(band()).toHaveAttribute('data-offscreen');
        FakeIntersectionObserver.report(true);
        expect(band()).not.toHaveAttribute('data-offscreen');
      }

      // Stacked on motion-safe, so Tailwind emits it after the animation
      // shorthand, which would otherwise reset the play state.
      expect(band().querySelector('.motion-safe\\:animate-ping')).toHaveClass(
        'motion-safe:in-data-offscreen:[animation-play-state:paused]',
      );
    });

    it('keeps its state across the re-render that mounts the field', async () => {
      render(<QdevBand />);
      FakeIntersectionObserver.report(false);
      FakeIntersectionObserver.report(true, FIELD_MARGIN);
      await screen.findByTestId('interference-field');
      expect(band()).toHaveAttribute('data-offscreen');
    });
  });

  it('disconnects both observers on unmount', () => {
    const { unmount } = render(<QdevBand />);
    expect(FakeIntersectionObserver.instances.map((instance) => instance.connected)).toEqual([true, true]);
    unmount();
    expect(FakeIntersectionObserver.instances.map((instance) => instance.connected)).toEqual([false, false]);
  });
});
