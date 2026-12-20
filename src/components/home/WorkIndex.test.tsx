import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderToString } from 'react-dom/server';
import WorkIndex from './WorkIndex';
import { POINTER_PREVIEW_QUERY, previewCentre } from './workPreview';
import { REDUCED_MOTION_QUERY } from '../../utils/motion';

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

const originalMatchMedia = window.matchMedia;

/** A screen with a hovering fine pointer (or not), and reduced motion set (or not). */
const stubPointer = (fine: boolean, reducedMotion = false) => {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: (fine && query === POINTER_PREVIEW_QUERY) || (reducedMotion && query === REDUCED_MOTION_QUERY),
  })) as typeof window.matchMedia;
};

const renderIndex = () =>
  render(
    <MemoryRouter>
      <WorkIndex />
    </MemoryRouter>,
  );

const preview = (container: HTMLElement) => container.querySelector<HTMLElement>('div[aria-hidden="true"].fixed');
/** The preview photographs that have been put in the page (and so requested). */
const previewPhotos = (container: HTMLElement) =>
  [...(preview(container)?.querySelectorAll('img') ?? [])].map((img) => img.getAttribute('src'));
const thumbs = (container: HTMLElement) => [...container.querySelectorAll<HTMLElement>('[data-work-thumb]')];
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

  it('renders no preview with reduced motion, even for a mouse', () => {
    stubPointer(true, true);
    const { container } = renderIndex();

    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });

    expect(preview(container)).toBeNull();
  });
});

describe('WorkIndex preview photographs', () => {
  beforeEach(() => {
    quick.setters = {};
    stubPointer(true);
    mockTitleText(new DOMRect(0, 0, 0, 0));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('requests none with the page: the card sits in the viewport, where lazy loading would fetch them all', () => {
    const { container } = renderIndex();

    expect(preview(container)).not.toBeNull();
    expect(previewPhotos(container)).toEqual([]);
  });

  it('loads the entered row and its neighbours, and keeps them once loaded', () => {
    const { container } = renderIndex();

    fireEvent.pointerEnter(row(/beyond the assessment/i), { clientX: 300, clientY: 420 });
    expect(previewPhotos(container)).toEqual(['/stub/podcast.jpg', '/stub/book.jpg', '/stub/claude.jpg']);

    fireEvent.pointerEnter(row(/altivum inc/i), { clientX: 300, clientY: 620 });
    fireEvent.pointerLeave(screen.getAllByRole('list')[0]);
    expect(previewPhotos(container)).toEqual([
      '/stub/podcast.jpg',
      '/stub/book.jpg',
      '/stub/claude.jpg',
      '/stub/aws.jpg',
      '/stub/altivum.jpg',
      '/stub/foundation.jpg',
    ]);
  });

  it('loads on keyboard focus too', () => {
    const { container } = renderIndex();

    fireEvent.focus(row(/personal biography/i));

    expect(previewPhotos(container)).toEqual(['/stub/biography.jpg', '/stub/podcast.jpg']);
  });

  it('shows only the active row’s photograph, decorative and in black and white', () => {
    const { container } = renderIndex();

    fireEvent.pointerEnter(row(/the vector podcast/i), { clientX: 300, clientY: 420 });

    const shown = [...preview(container)!.querySelectorAll('img')].filter((img) =>
      img.classList.contains('opacity-100'),
    );
    expect(shown.map((img) => img.getAttribute('src'))).toEqual(['/stub/podcast.jpg']);
    expect(shown[0]).toHaveAttribute('alt', '');
    expect(shown[0]).toHaveAttribute('sizes', '17rem');
    expect(shown[0]).toHaveClass('grayscale');
  });
});

describe('WorkIndex row thumbnails', () => {
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    vi.restoreAllMocks();
  });

  it('gives every row a small photograph, lazy and decorative, through the responsive pipeline', () => {
    stubPointer(false);
    const { container } = renderIndex();

    const rows = thumbs(container);
    expect(rows).toHaveLength(8);
    const photos = rows.slice(0, 7).map((thumb) => thumb.querySelector('img')!);
    expect(photos.map((img) => img.getAttribute('src'))).toEqual([
      '/stub/biography.jpg',
      '/stub/podcast.jpg',
      '/stub/book.jpg',
      '/stub/claude.jpg',
      '/stub/aws.jpg',
      '/stub/altivum.jpg',
      '/stub/foundation.jpg',
    ]);
    photos.forEach((img) => {
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(img).toHaveAttribute('alt', '');
      expect(img).toHaveAttribute('sizes', '(min-width: 768px) 4.5rem, 3.5rem');
      expect(img.closest('picture')).not.toBeNull();
    });
    // The Blueprint has no photograph: its number on the red field, as in the preview.
    expect(rows[7].querySelector('img')).toBeNull();
    expect(rows[7]).toHaveTextContent('08');
    // No accessible name changes: the thumbnails are hidden from assistive technology.
    rows.forEach((thumb) => expect(thumb).toHaveAttribute('aria-hidden', 'true'));
    expect(row(/the vector podcast/i)).toHaveAccessibleName(/the vector podcast/i);
  });

  it('leaves the choice between thumbnail and preview to CSS, so the markup is the same for every visitor', () => {
    // The same thumbnails are rendered whatever the pointer; the pointer-preview
    // variant hides them where the preview runs and shows the bare number instead.
    stubPointer(true);
    const { container } = renderIndex();

    const rows = thumbs(container);
    expect(rows).toHaveLength(8);
    rows.forEach((thumb) => expect(thumb).toHaveClass('pointer-preview:hidden'));
    const numbers = [...container.querySelectorAll('li a > span.label-mono')];
    expect(numbers).toHaveLength(8);
    numbers.forEach((label) => expect(label).toHaveClass('hidden', 'pointer-preview:block'));
  });

  it('server-renders the thumbnails and no preview, the markup hydration must match', () => {
    const html = renderToString(
      <MemoryRouter>
        <WorkIndex />
      </MemoryRouter>,
    );

    expect(html.match(/data-work-thumb/g)).toHaveLength(8);
    expect(html).toContain('/stub/biography.jpg');
    expect(html).not.toContain('fixed left-0 top-0');
    // The scroll reveal is armed only after mount: the saved markup is the finished thumbnail.
    expect(html).not.toContain('data-enter');
  });
});
