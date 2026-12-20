import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { renderToString } from 'react-dom/server';
import type Lenis from 'lenis';
import WorkIndex from './WorkIndex';
import { WORK_TRAVEL_QUERY } from './workTravel';
import { LenisContext } from '../../hooks/useLenis';
import { REDUCED_MOTION_QUERY } from '../../utils/motion';
import { axeViolations } from '../../test/axe';

// What the component hands GSAP, and the trigger GSAP hands back.
const scrub = vi.hoisted(() => ({
  to: [] as { target: unknown; vars: ScrubVars }[],
  trigger: { start: 2000, end: 4000, kill: () => {} },
  revert: null as unknown as ReturnType<typeof vi.fn>,
  update: null as unknown as ReturnType<typeof vi.fn>,
}));

interface ScrubVars {
  x: () => number;
  ease: string;
  scrollTrigger: {
    trigger: Element;
    start: string;
    end: string;
    scrub: boolean;
    invalidateOnRefresh: boolean;
    onUpdate: (self: { progress: number }) => void;
  };
}

vi.mock('gsap', async () => {
  const { createGsapMock } = await import('../../test/gsapMock');
  const mock = createGsapMock();
  scrub.revert = vi.fn();
  Object.assign(mock.default, {
    to: (target: unknown, vars: ScrubVars) => {
      scrub.to.push({ target, vars });
      return { scrollTrigger: scrub.trigger, kill: vi.fn() };
    },
    context: (callback: () => void) => {
      callback();
      return { revert: scrub.revert };
    },
  });
  return mock;
});
vi.mock('gsap/ScrollTrigger', async () => {
  const mock = (await import('../../test/gsapMock')).createScrollTriggerMock();
  scrub.update = mock.ScrollTrigger.update;
  return mock;
});

const originalMatchMedia = window.matchMedia;

/** A screen that is (or is not) wide and tall enough for the travel, with reduced motion set (or not). */
const stubScreen = ({ roomy = true, reducedMotion = false } = {}) => {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: (roomy && query === WORK_TRAVEL_QUERY) || (reducedMotion && query === REDUCED_MOTION_QUERY),
  })) as typeof window.matchMedia;
};

const scrollTo = vi.fn();
const renderIndex = () =>
  render(
    <LenisContext.Provider value={{ lenis: null as Lenis | null, scrollTo }}>
      <MemoryRouter>
        <WorkIndex />
      </MemoryRouter>
    </LenisContext.Provider>,
  );

const band = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-band]')!;
const viewport = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-viewport]')!;
const track = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-track]')!;
const cue = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-cue]')!;
const rail = (container: HTMLElement) => cue(container).querySelector<HTMLElement>('.origin-left')!;

/** jsdom has no layout: give the track and its panels the geometry of a 1440px screen. */
const layOut = (container: HTMLElement, { view = 1440, panel = 400, gutter = 48 } = {}) => {
  const define = (el: Element, name: string, value: number) =>
    Object.defineProperty(el, name, { configurable: true, value });
  define(viewport(container), 'clientWidth', view);
  define(viewport(container), 'scrollWidth', 8 * panel + 2 * gutter);
  define(track(container), 'scrollWidth', 8 * panel + 2 * gutter);
  [...track(container).children].forEach((item, index) => {
    define(item, 'offsetLeft', gutter + index * panel);
    define(item, 'offsetWidth', panel);
  });
  return 8 * panel + 2 * gutter - view;
};

/**
 * Whether focus arrives from the keyboard. jsdom does not track the input
 * modality behind `:focus-visible`, so the tests say which it is.
 */
const focusFrom = (modality: 'keyboard' | 'pointer') => {
  // The reveal waits a frame for the browser's own focus scroll: run it at once.
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    callback(0);
    return 0;
  });
  const matches = Element.prototype.matches;
  vi.spyOn(HTMLAnchorElement.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
    return selector === ':focus-visible' ? modality === 'keyboard' : matches.call(this, selector);
  });
};

const ENTRIES = [
  ['Personal Biography', 'Christian Perez', '/about'],
  ['The Vector Podcast', 'Host', '/podcast'],
  ['Beyond the Assessment', 'Author', '/beyond-the-assessment'],
  ['Claude', 'Applied AI Engineer', '/claude'],
  ['Amazon Web Services', 'AWS Community Builder (AI Engineering)', '/aws'],
  ['Altivum Inc', 'Founder & CEO', '/altivum'],
  ['The Altivum Foundation', 'Founder & President', '/foundation'],
  ['thechrisgrey Blueprint', 'Architect', '/blueprint'],
] as const;

beforeEach(() => {
  scrub.to = [];
  // Above the band: the travel is at rest.
  window.scrollY = 0;
  scrub.revert.mockClear();
  scrub.update.mockClear();
  scrollTo.mockClear();
  stubScreen();
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
  vi.restoreAllMocks();
});

describe('WorkIndex content', () => {
  it('is a section named by its heading, holding one ordered list of the eight entries', () => {
    renderIndex();

    const region = screen.getByRole('region', { name: /work, service & ideas/i });
    expect(region).toHaveAttribute('id', 'work');
    expect(within(region).getByRole('heading', { level: 2 })).toHaveAttribute('id', 'work-service-ideas');
    const lists = within(region).getAllByRole('list');
    expect(lists).toHaveLength(1);
    expect(lists[0].tagName).toBe('OL');
    expect(within(lists[0]).getAllByRole('listitem')).toHaveLength(8);
  });

  it('lists every entry in order, each one link to its page with its title and role', () => {
    renderIndex();

    const links = within(screen.getByRole('list')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(ENTRIES.map(([, , href]) => href));
    links.forEach((link, index) => {
      const [title, role] = ENTRIES[index];
      // One link per list item, and nothing else in it.
      expect(link.parentElement?.tagName).toBe('LI');
      expect(link.parentElement?.children).toHaveLength(1);
      expect(within(link).getByRole('heading', { level: 3 })).toHaveTextContent(title);
      expect(link).toHaveTextContent(role);
      expect(link.querySelector('svg')).not.toBeNull();
    });
    // The numbers are decoration: the list is ordered, and a name does not start "01".
    expect(links[0]).toHaveAccessibleName('Personal Biography Christian Perez');
    expect(links[0].querySelector('[data-work-number]')).toHaveTextContent('01');
    expect(links[7].querySelector('[data-work-number]')).toHaveTextContent('08');
    links.forEach((link) => expect(link.querySelector('[data-work-number]')).toHaveAttribute('aria-hidden', 'true'));
  });

  it('keeps the blurb and gives each title its slug id', () => {
    const { container } = renderIndex();

    expect(band(container)).toHaveTextContent(/the companies, community work, and conversations/i);
    expect(screen.getByRole('heading', { level: 3, name: 'The Altivum Foundation' })).toHaveAttribute(
      'id',
      'the-altivum-foundation',
    );
  });

  it('marks the Blueprint panel "Soon", as the menus do, and no other panel', () => {
    renderIndex();

    expect(screen.getByRole('link', { name: /thechrisgrey blueprint/i })).toHaveAccessibleName(
      'thechrisgrey Blueprint Architect (coming soon)',
    );
    const soon = screen.getAllByText('Soon');
    expect(soon).toHaveLength(1);
    expect(soon[0].closest('a')).toHaveAttribute('href', '/blueprint');
  });

  it('marks the last panel, which rests in the chat launcher’s corner, as a region the launcher keeps clear of', () => {
    const { container } = renderIndex();

    const marked = [...container.querySelectorAll('[data-launcher-clearance]')];
    expect(marked).toHaveLength(1);
    expect(marked[0]).toBe(track(container).lastElementChild);
    // In the saved markup too, so the launcher's first measurement sees it.
    const html = renderToString(
      <MemoryRouter>
        <WorkIndex />
      </MemoryRouter>,
    );
    expect(html.match(/data-launcher-clearance/g)).toHaveLength(1);
  });

  it('is type only: no picture, in any mode', () => {
    const { container } = renderIndex();

    expect(container.querySelector('img, picture')).toBeNull();
  });

  it('has no accessibility violations, travelling or not', async () => {
    const travelling = renderIndex();
    expect(band(travelling.container)).toHaveAttribute('data-travel', 'on');
    expect(await axeViolations(travelling.container)).toEqual([]);
    travelling.unmount();

    stubScreen({ reducedMotion: true });
    const still = renderIndex();
    expect(await axeViolations(still.container)).toEqual([]);
  });
});

describe('WorkIndex without the travel', () => {
  it('server-renders the swipeable track with the cue at rest: the markup hydration must match', () => {
    const html = renderToString(
      <MemoryRouter>
        <WorkIndex />
      </MemoryRouter>,
    );

    expect(html).not.toContain('data-travel');
    expect(html.match(/data-work-panel/g)).toHaveLength(8);
    expect(html.match(/<a /g)).toHaveLength(8);
    // The track carries no inline transform, and the rail shows one panel's share.
    expect(html).toMatch(/<ol data-work-track="">/);
    expect(html).toContain('transform:scaleX(0.125)');
    expect(scrub.to).toEqual([]);
  });

  it.each([
    ['reduced motion', { reducedMotion: true }],
    ['a phone, or a short screen', { roomy: false }],
  ])('leaves the native scroller alone with %s', (_name, screenLike) => {
    stubScreen(screenLike);
    const { container } = renderIndex();

    expect(band(container)).not.toHaveAttribute('data-travel');
    expect(scrub.to).toEqual([]);
    expect(track(container).getAttribute('style')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(8);
  });

  it('follows the native scroller with the cue', () => {
    stubScreen({ roomy: false });
    const { container } = renderIndex();
    const travel = layOut(container, { view: 390, panel: 273, gutter: 20 });
    expect(cue(container)).toHaveTextContent('01 / 08');

    viewport(container).scrollLeft = travel;
    fireEvent.scroll(viewport(container));
    expect(cue(container)).toHaveTextContent('08 / 08');
    expect(rail(container).style.transform).toBe('scaleX(1)');

    viewport(container).scrollLeft = travel / 2;
    fireEvent.scroll(viewport(container));
    expect(cue(container)).toHaveTextContent('05 / 08');
  });

  it('brings a panel focused from the keyboard wholly into its own scroller, and leaves the page alone', () => {
    focusFrom('keyboard');
    stubScreen({ roomy: false });
    const { container } = renderIndex();
    layOut(container, { view: 390, panel: 273, gutter: 20 });

    // Panel 02 spans 293 to 566: half of it is past the 390px edge, where a
    // browser leaves it.
    screen.getByRole('link', { name: /the vector podcast/i }).focus();
    expect(viewport(container).scrollLeft).toBe(273);

    screen.getByRole('link', { name: /personal biography/i }).focus();
    expect(viewport(container).scrollLeft).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('does not move the scroller under a click', () => {
    focusFrom('pointer');
    stubScreen({ roomy: false });
    const { container } = renderIndex();
    layOut(container, { view: 390, panel: 273, gutter: 20 });

    screen.getByRole('link', { name: /the vector podcast/i }).focus();

    expect(viewport(container).scrollLeft).toBe(0);
  });

  it('keeps the cue out of the accessibility tree', () => {
    const { container } = renderIndex();

    expect(cue(container)).toHaveAttribute('aria-hidden', 'true');
  });
});

describe('WorkIndex scroll travel', () => {
  it('scrubs the track across the band’s hold, with no smoothing of its own', () => {
    const { container } = renderIndex();

    expect(band(container)).toHaveAttribute('data-travel', 'on');
    expect(scrub.to).toHaveLength(1);
    const [{ target, vars }] = scrub.to;
    expect(target).toBe(track(container));
    expect(vars.ease).toBe('none');
    expect(vars.scrollTrigger.trigger).toBe(band(container));
    const { start, end, scrub: scrubbing, invalidateOnRefresh } = vars.scrollTrigger;
    expect({ start, end, scrubbing, invalidateOnRefresh }).toEqual({
      start: 'top top',
      end: 'bottom bottom',
      scrubbing: true,
      invalidateOnRefresh: true,
    });
  });

  it('measures the travel from the track and the viewport each time it is asked', () => {
    const { container } = renderIndex();
    const [{ vars }] = scrub.to;

    const travel = layOut(container);
    expect(vars.x()).toBe(-travel);
    // After a resize the same function gives the new distance (invalidateOnRefresh).
    const resized = layOut(container, { view: 1024, panel: 320 });
    expect(resized).not.toBe(travel);
    expect(vars.x()).toBe(-resized);
    // A track that fits has nowhere to go.
    layOut(container, { view: 4000 });
    expect(vars.x()).toBe(-0);
  });

  it('starts from the first panel, whatever the visitor had swiped to before it took over', () => {
    // The scroller is native until this effect runs (before hydration, the
    // visitor can already swipe it).
    const set = vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'set');
    renderIndex();

    expect(set).toHaveBeenCalledWith(0);
  });

  it('moves the cue with the travel', () => {
    const { container } = renderIndex();
    const [{ vars }] = scrub.to;

    act(() => vars.scrollTrigger.onUpdate({ progress: 1 }));
    expect(cue(container)).toHaveTextContent('08 / 08');
    expect(rail(container).style.transform).toBe('scaleX(1)');

    act(() => vars.scrollTrigger.onUpdate({ progress: 3 / 7 }));
    expect(cue(container)).toHaveTextContent('04 / 08');
  });

  it('scrolls the page to show a panel focused from the keyboard that is not wholly on screen', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    const travel = layOut(container);

    // At rest panels 01 to 03 are whole; 05 starts at 1648, past the 1440px edge.
    screen.getByRole('link', { name: /amazon web services/i }).focus();

    // Its left edge goes to the gutter: 1600px of the travel, across a 2000px hold from 2000.
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenCalledWith(Math.round(2000 + (1600 / travel) * 2000), { immediate: true });
    expect(scrub.update).toHaveBeenCalled();
  });

  it('lands the last panel at the end of the hold, and a panel behind the travel back at the gutter', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    layOut(container);

    screen.getByRole('link', { name: /thechrisgrey blueprint/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(4000, { immediate: true });

    // Shift+Tab from below the band: the travel is at its end.
    window.scrollY = 5200;
    screen.getByRole('link', { name: /personal biography/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(2000, { immediate: true });
  });

  it('leaves the page where it is when a click focuses a panel that is cut off at the edge', () => {
    focusFrom('pointer');
    const { container } = renderIndex();
    layOut(container);

    // Panel 04 is under the pointer but cut by the right edge: scrolling now would move it mid-click.
    screen.getByRole('link', { name: /^claude/i }).focus();

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('leaves the page where it is when the focused panel is already whole', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    layOut(container);

    screen.getByRole('link', { name: /the vector podcast/i }).focus();

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('reverts the track when it unmounts', () => {
    const { unmount } = renderIndex();

    unmount();

    expect(scrub.revert).toHaveBeenCalledTimes(1);
  });
});
