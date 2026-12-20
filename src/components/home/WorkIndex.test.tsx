import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import WorkIndex from './WorkIndex';
import { previewCentre } from './workPreview';

// quickTo setters by property, so a test can see where the preview was sent.
const quick = vi.hoisted(() => ({ setters: {} as Record<string, ReturnType<typeof vi.fn>> }));

vi.mock('gsap', async () => {
  const { createGsapMock } = await import('../../test/gsapMock');
  const mock = createGsapMock();
  Object.assign(mock.default, {
    quickTo: (_target: unknown, property: string) => (quick.setters[property] = vi.fn()),
  });
  return mock;
});

const FINE_POINTER = '(hover: hover) and (pointer: fine)';
const originalMatchMedia = window.matchMedia;

const stubPointer = (fine: boolean) => {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: fine && query === FINE_POINTER,
  })) as typeof window.matchMedia;
};

const renderIndex = () =>
  render(
    <MemoryRouter>
      <WorkIndex />
    </MemoryRouter>,
  );

const preview = (container: HTMLElement) => container.querySelector<HTMLElement>('div[aria-hidden="true"].fixed');
const isShown = (el: HTMLElement | null) => el?.classList.contains('opacity-100') ?? false;
const row = (name: RegExp) => screen.getByRole('link', { name });
/** jsdom has no layout, so Range has no getBoundingClientRect: stand one in for the title's text. */
const mockTitleText = (rect: DOMRect) => {
  const range = { selectNodeContents: vi.fn(), getBoundingClientRect: () => rect };
  return vi.spyOn(document, 'createRange').mockReturnValue(range as unknown as Range);
};
/** Where the preview should land for an anchor, with jsdom's 0x0 layout. */
const expected = (x: number, y: number) =>
  previewCentre(x, y, { width: 0, height: 0 }, { width: window.innerWidth, height: window.innerHeight });

describe('WorkIndex hover preview', () => {
  beforeEach(() => {
    quick.setters = {};
    stubPointer(true);
    mockTitleText(new DOMRect(0, 0, 0, 0));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('stays hidden until a row is entered', () => {
    const { container } = renderIndex();

    expect(preview(container)).not.toBeNull();
    expect(isShown(preview(container))).toBe(false);
  });

  it('jumps to the pointer before showing when a row is entered, even with no pointermove yet', () => {
    // A row scrolling under a resting cursor fires pointerenter with no
    // pointermove; the preview used to show at its unpositioned origin (IMG-02).
    const { container } = renderIndex();

    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });

    const target = expected(300, 420);
    // Start and end both given: quickTo jumps instead of easing in from (0, 0).
    expect(quick.setters.x).toHaveBeenCalledWith(target.x, target.x);
    expect(quick.setters.y).toHaveBeenCalledWith(target.y, target.y);
    expect(isShown(preview(container))).toBe(true);
  });

  it('follows the pointer with easing once placed', () => {
    const { container } = renderIndex();
    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });

    fireEvent.pointerMove(container.querySelector('ol')!, { clientX: 340, clientY: 430 });

    const target = expected(340, 430);
    expect(quick.setters.x).toHaveBeenLastCalledWith(target.x);
    expect(quick.setters.y).toHaveBeenLastCalledWith(target.y);
  });

  it('eases from row to row while showing instead of snapping at each boundary', () => {
    const { container } = renderIndex();
    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });
    expect(quick.setters.x).toHaveBeenCalledTimes(1);

    // Crossing into the next row: the preview is already following the
    // pointer, so it must keep easing rather than jump (and reset its tilt).
    fireEvent.pointerEnter(row(/beyond the assessment/i), { clientX: 320, clientY: 520 });
    expect(quick.setters.x).toHaveBeenCalledTimes(1);
    expect(quick.setters.rotation).toHaveBeenCalledTimes(1);
    expect(isShown(preview(container))).toBe(true);

    fireEvent.pointerMove(container.querySelector('ol')!, { clientX: 320, clientY: 520 });
    const target = expected(320, 520);
    expect(quick.setters.x).toHaveBeenLastCalledWith(target.x);
    expect(quick.setters.y).toHaveBeenLastCalledWith(target.y);
  });

  it('jumps again once it has hidden, so it never eases in from where it was left', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    renderIndex();
    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });
    fireEvent.pointerLeave(screen.getAllByRole('list')[0]);
    // The 500ms fade-out has finished.
    now.mockReturnValue(1600);

    fireEvent.pointerEnter(row(/altivum inc/i), { clientX: 500, clientY: 700 });

    const target = expected(500, 700);
    expect(quick.setters.x).toHaveBeenLastCalledWith(target.x, target.x);
    expect(quick.setters.y).toHaveBeenLastCalledWith(target.y, target.y);
  });

  it('eases back instead of jumping when the pointer returns while the card is still fading out', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    renderIndex();
    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });
    fireEvent.pointerLeave(screen.getAllByRole('list')[0]);
    now.mockReturnValue(1200);
    const jumps = quick.setters.x.mock.calls.length;

    fireEvent.pointerEnter(row(/altivum inc/i), { clientX: 500, clientY: 700 });

    expect(quick.setters.x.mock.calls.length).toBe(jumps);
  });

  it('anchors beside the title when a row takes keyboard focus', () => {
    const { container } = renderIndex();
    const link = row(/beyond the assessment/i);
    vi.spyOn(link, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 200, 1024, 100));
    mockTitleText(new DOMRect(40, 220, 400, 60));

    fireEvent.focus(link);

    const target = expected(440, 250);
    expect(quick.setters.x).toHaveBeenCalledWith(target.x, target.x);
    expect(quick.setters.y).toHaveBeenCalledWith(target.y, target.y);
    expect(isShown(preview(container))).toBe(true);
  });

  it('keeps the pointer position when the row the pointer is on takes focus from a click', () => {
    renderIndex();
    const link = row(/the vector podcast/i);
    fireEvent.pointerEnter(link, { clientX: 300, clientY: 420 });
    const createRange = mockTitleText(new DOMRect(40, 220, 400, 60));
    createRange.mockClear();

    fireEvent.focus(link);

    expect(createRange).not.toHaveBeenCalled();
    expect(quick.setters.x).toHaveBeenCalledTimes(1);
  });

  it('hides again when the pointer leaves the list or focus leaves the row', () => {
    const { container } = renderIndex();
    const link = row(/the vector podcast/i);

    fireEvent.pointerEnter(link, { clientX: 300, clientY: 420 });
    fireEvent.pointerLeave(container.querySelector('ol')!);
    expect(isShown(preview(container))).toBe(false);

    fireEvent.focus(link);
    fireEvent.blur(link);
    expect(isShown(preview(container))).toBe(false);
  });

  it('renders no preview for touch and coarse pointers', () => {
    stubPointer(false);
    const { container } = renderIndex();

    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });

    expect(preview(container)).toBeNull();
    expect(quick.setters.x).toBeUndefined();
  });
});
