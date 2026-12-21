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

// What the component hands ScrollTrigger, and the trigger it hands back.
const scrub = vi.hoisted(() => ({
  created: [] as TravelVars[],
  trigger: { start: 2000, end: 4000, kill: () => {} },
  tweened: null as unknown as ReturnType<typeof vi.fn>,
  revert: null as unknown as ReturnType<typeof vi.fn>,
  update: null as unknown as ReturnType<typeof vi.fn>,
  refresh: null as unknown as ReturnType<typeof vi.fn>,
}));

interface TravelVars {
  trigger: Element;
  start: () => number;
  end: () => number;
  scrub?: unknown;
  onUpdate: (self: { progress: number }) => void;
  onRefresh: (self: { progress: number }) => void;
}

vi.mock('gsap', async () => {
  const { createGsapMock } = await import('../../test/gsapMock');
  const mock = createGsapMock();
  scrub.revert = vi.fn();
  scrub.tweened = mock.default.to;
  Object.assign(mock.default, {
    context: (callback: () => void) => {
      callback();
      return { revert: scrub.revert };
    },
  });
  return mock;
});
vi.mock('gsap/ScrollTrigger', async () => {
  const mock = (await import('../../test/gsapMock')).createScrollTriggerMock();
  mock.ScrollTrigger.create.mockImplementation(((vars: TravelVars) => {
    scrub.created.push(vars);
    return scrub.trigger;
  }) as never);
  scrub.update = mock.ScrollTrigger.update;
  scrub.refresh = mock.ScrollTrigger.refresh;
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
const renderIndex = ({ lenis = null as Lenis | null } = {}) =>
  render(
    <LenisContext.Provider value={{ lenis, scrollTo }}>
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
const stage = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-stage]')!;
const heading = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-heading]')!;
const row = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-work-row]')!;

/**
 * Where the band sits on the page (jsdom has no layout): its top `top` px down
 * the page, a stage one screen tall, and the band `hold` px taller than that.
 */
const placeBand = (container: HTMLElement, { top = 2000, screen: height = 900, hold = 2270 } = {}) => {
  vi.spyOn(band(container), 'getBoundingClientRect').mockImplementation(
    () => ({ top: top - window.scrollY }) as DOMRect,
  );
  Object.defineProperty(band(container), 'offsetHeight', { configurable: true, value: height + hold });
  Object.defineProperty(stage(container), 'offsetHeight', { configurable: true, value: height });
};

/**
 * The same band as a phone lays it out: the stage is as tall as the band and
 * does not stick; under a heading `lead` px tall the row, `rowHeight` px tall,
 * sticks `under` px down the screen (below the nav) for `hold` px of scroll.
 */
const placePhoneBand = (
  container: HTMLElement,
  { top = 2000, lead = 200, under = 65, rowHeight = 779, hold = 2200 } = {},
) => {
  vi.spyOn(band(container), 'getBoundingClientRect').mockImplementation(
    () => ({ top: top - window.scrollY }) as DOMRect,
  );
  const height = lead + rowHeight + hold;
  Object.defineProperty(band(container), 'offsetHeight', { configurable: true, value: height });
  Object.defineProperty(stage(container), 'offsetHeight', { configurable: true, value: height });
  Object.defineProperty(heading(container), 'offsetHeight', { configurable: true, value: lead });
  Object.defineProperty(row(container), 'offsetHeight', { configurable: true, value: rowHeight });
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
    element === row(container)
      ? ({ position: 'sticky', top: `${under}px` } as CSSStyleDeclaration)
      : computed(element, pseudo),
  );
  // Where the row comes to rest under the nav.
  return top + lead - under;
};

/** A finger on the row at (x, y). */
const touch = (x: number, y: number) => ({ touches: [{ clientX: x, clientY: y }] });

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
  scrub.created = [];
  scrub.tweened.mockClear();
  // Above the band: the travel is at rest.
  window.scrollY = 0;
  scrub.revert.mockClear();
  scrub.update.mockClear();
  scrub.refresh.mockClear();
  scrub.trigger.start = 2000;
  scrub.trigger.end = 4000;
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

  it('lists every entry in order, each one link to its page, named by its title, with its role beside it', () => {
    renderIndex();

    const panels = within(screen.getByRole('list')).getAllByRole('listitem');
    const links = within(screen.getByRole('list')).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(ENTRIES.map(([, , href]) => href));
    panels.forEach((panel, index) => {
      const [title, role] = ENTRIES[index];
      // One link per panel: the title, inside the heading (never a heading
      // inside a link), stretched over the panel's card.
      const [link] = within(panel).getAllByRole('link');
      expect(within(panel).getAllByRole('link')).toHaveLength(1);
      expect(link).toBe(links[index]);
      expect(link).toHaveAccessibleName(title);
      expect(link.closest('h3')).toBe(within(panel).getByRole('heading', { level: 3 }));
      expect(link.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull();
      expect(link).toHaveClass('stretched-link');
      expect(link.closest('[data-work-card]')).toBe(panel.firstElementChild);
      expect(panel.querySelector('[data-work-role]')).toHaveTextContent(role);
      expect(panel.querySelector('svg')).not.toBeNull();
    });
    // The numbers are decoration: the list is ordered.
    expect(panels[0].querySelector('[data-work-number]')).toHaveTextContent('01');
    expect(panels[7].querySelector('[data-work-number]')).toHaveTextContent('08');
    panels.forEach((panel) => expect(panel.querySelector('[data-work-number]')).toHaveAttribute('aria-hidden', 'true'));
  });

  it('keeps the blurb, and gives no title an id: a fragment cannot land on a panel in a travelling track', () => {
    const { container } = renderIndex();

    expect(band(container)).toHaveTextContent(/the companies, community work, and conversations/i);
    screen.getAllByRole('heading', { level: 3 }).forEach((title) => expect(title).not.toHaveAttribute('id'));
  });

  it('sets every title at one size, and only the title with the longest word smaller', () => {
    renderIndex();

    const measures = screen
      .getAllByRole('heading', { level: 3 })
      .map((title) => Number(title.style.getPropertyValue('--work-measure')));
    expect(new Set(measures.slice(0, 7))).toEqual(new Set([5.7]));
    // "thechrisgrey", twelve letters.
    expect(measures[7]).toBe(6.5);
  });

  it('gives every role the same row, with the hairline its own', () => {
    renderIndex();

    const roles = screen.getAllByRole('listitem').map((panel) => panel.querySelector('[data-work-role]'));
    expect(roles).toHaveLength(8);
    roles.forEach((role, index) => expect(role).toHaveTextContent(ENTRIES[index][1]));
  });

  it('marks the Blueprint panel "Soon", as the menus do, and no other panel', () => {
    renderIndex();

    const soon = screen.getAllByText('Soon');
    expect(soon).toHaveLength(1);
    const panel = soon[0].closest('li')!;
    expect(within(panel).getByRole('link')).toHaveAttribute('href', '/blueprint');
    expect(panel.querySelector('[data-work-role]')).toHaveTextContent('Architect Soon(coming soon)');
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
    // One markup for every mode: the row that holds on a phone wraps the
    // track and the cue everywhere, after the heading.
    expect(html).toMatch(/data-work-heading.*<div data-work-row="">.*data-work-viewport.*data-work-cue/s);
    expect(html.match(/data-work-panel/g)).toHaveLength(8);
    expect(html.match(/<a /g)).toHaveLength(8);
    // The track carries no inline transform, and the rail shows one panel's share.
    expect(html).toMatch(/<ol data-work-track="">/);
    expect(html).toContain('transform:scaleX(0.125)');
    expect(scrub.created).toEqual([]);
  });

  it.each([
    ['reduced motion', { reducedMotion: true }],
    ['a phone on its side, or any short screen', { roomy: false }],
  ])('leaves the native scroller alone with %s', (_name, screenLike) => {
    stubScreen(screenLike);
    const { container } = renderIndex();

    expect(band(container)).not.toHaveAttribute('data-travel');
    expect(scrub.created).toEqual([]);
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
    // Panels passing under a resting pointer do not flood here either.
    expect(band(container)).toHaveAttribute('data-moving');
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
  it('draws the travel across the band’s hold into the scroller, with no smoothing and no transform', () => {
    const { container } = renderIndex();

    expect(band(container)).toHaveAttribute('data-travel', 'on');
    expect(scrub.created).toHaveLength(1);
    const [vars] = scrub.created;
    expect(vars.trigger).toBe(band(container));
    expect(vars.scrub).toBeUndefined();
    // The scroller's scrollLeft is the travel: nothing tweens the track.
    expect(scrub.tweened).not.toHaveBeenCalled();
    const travel = layOut(container);
    act(() => vars.onUpdate({ progress: 0.25 }));
    expect(viewport(container).scrollLeft).toBe(travel / 4);
    expect(track(container).getAttribute('style')).toBeNull();
  });

  it('travels one pixel per pixel scrolled, resting before the first panel moves and after the last arrives', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;
    const travel = layOut(container);
    // The band holds 270px longer than the 1856px travel.
    placeBand(container, { top: 2000, hold: travel + 270 });

    const start = vars.start();
    const end = vars.end();
    expect(end - start).toBe(travel);
    // A third of the rest before the travel, the remainder after it.
    expect(start).toBe(2090);
    expect(2000 + travel + 270 - end).toBe(180);
  });

  it('on a phone, travels across the hold of the row: from where it sticks under the nav, the heading gone', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;
    // Eight 304px panels behind a 20px gutter on a 390px screen.
    const travel = layOut(container, { view: 390, panel: 304, gutter: 20 });
    const holdTop = placePhoneBand(container, { top: 2000, lead: 200, under: 65, hold: travel + 84 });
    expect(holdTop).toBe(2135);

    const start = vars.start();
    const end = vars.end();
    // One pixel per pixel scrolled, here too.
    expect(end - start).toBe(travel);
    // A third of the 84px rest before the travel, the remainder after it.
    expect(start).toBe(holdTop + 28);
    expect(holdTop + travel + 84 - end).toBe(56);
  });

  it('on a phone, reads a sideways swipe as travel only while the row is held', () => {
    const { container } = renderIndex();
    layOut(container, { view: 390, panel: 304, gutter: 20 });
    const holdTop = placePhoneBand(container, { hold: 2200 });

    // The band's top has passed the top of the screen, but the heading is
    // still leaving: the row is not held yet.
    window.scrollY = 2050;
    fireEvent.touchStart(viewport(container), touch(300, 400));
    fireEvent.touchMove(viewport(container), touch(100, 400));
    expect(scrollTo).not.toHaveBeenCalled();
    fireEvent.touchEnd(viewport(container));

    window.scrollY = holdTop + 400;
    fireEvent.touchStart(viewport(container), touch(300, 400));
    fireEvent.touchMove(viewport(container), touch(100, 405));
    expect(scrollTo).toHaveBeenLastCalledWith(holdTop + 600, { immediate: true });
    fireEvent.touchEnd(viewport(container));

    // Past the end of the hold the row has let go.
    window.scrollY = holdTop + 2300;
    scrollTo.mockClear();
    fireEvent.touchStart(viewport(container), touch(300, 400));
    fireEvent.touchMove(viewport(container), touch(100, 400));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('on a phone, brings the row to its hold around a focused panel the browser stopped short of', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    layOut(container, { view: 390, panel: 304, gutter: 20 });
    const holdTop = placePhoneBand(container, { hold: 2200 });
    scrub.trigger.start = holdTop + 30;
    scrub.trigger.end = holdTop + 30 + 2082;

    // Tab from above: the heading is still on screen, the row below its place.
    window.scrollY = holdTop - 150;
    fireEvent.scroll(window);
    screen.getByRole('link', { name: /personal biography/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(holdTop, { immediate: true });

    // The fourth panel is off screen: the page goes to the point of the
    // travel that rests it at the gutter.
    screen.getByRole('link', { name: /^claude/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(holdTop + 30 + 3 * 304, { immediate: true });

    // Shift+Tab from below: the row has started to leave.
    window.scrollY = holdTop + 2400;
    fireEvent.scroll(window);
    screen.getByRole('link', { name: /thechrisgrey blueprint/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(holdTop + 2200, { immediate: true });
  });

  it('enters the hold at the end Tab comes from, even when the browser’s focus scroll carried the page into the travel', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    const [vars] = scrub.created;
    const travel = layOut(container);
    placeBand(container, { top: 2000, hold: travel + 270 });
    scrub.trigger.start = 2090;
    scrub.trigger.end = 2090 + travel;

    // Tab from the band above: the browser centres the focused title, which
    // lands the page 35px into the travel. Panel 01 is still whole (13px in
    // from the edge), but out of its gutter and with the travel begun.
    window.scrollY = 1200;
    fireEvent.scroll(window);
    window.scrollY = 2125;
    act(() => vars.onUpdate({ progress: 35 / travel }));
    screen.getByRole('link', { name: /personal biography/i }).focus();
    // The page goes back to the start of the hold, where the track is at rest.
    expect(scrollTo).toHaveBeenLastCalledWith(2000, { immediate: true });

    // Shift+Tab from the band below, landing short of the end of the travel
    // with panel 08 already whole: the page goes to the end of the hold.
    scrollTo.mockClear();
    window.scrollY = 4500;
    fireEvent.scroll(window);
    window.scrollY = 2090 + travel - 20;
    act(() => vars.onUpdate({ progress: (travel - 20) / travel }));
    screen.getByRole('link', { name: /thechrisgrey blueprint/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(2000 + travel + 270, { immediate: true });
  });

  it('leaves the page where it is for a whole panel focused while the stage is held', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    const [vars] = scrub.created;
    const travel = layOut(container);
    placeBand(container, { top: 2000, hold: travel + 270 });
    scrub.trigger.start = 2090;
    scrub.trigger.end = 2090 + travel;

    window.scrollY = 2400;
    fireEvent.scroll(window);
    act(() => vars.onUpdate({ progress: 310 / travel }));
    // Panel 02 starts 138px in and ends inside the screen.
    screen.getByRole('link', { name: /the vector podcast/i }).focus();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('measures again when the layout no longer matches what the trigger measured', () => {
    let resized: () => void = () => {};
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(0);
      return 0;
    });
    const { container } = renderIndex();
    const travel = layOut(container);
    placeBand(container, { top: 2000, hold: travel + 270 });

    // The trigger agrees with the layout: nothing to do.
    scrub.trigger.start = 2090;
    scrub.trigger.end = 2090 + travel;
    resized();
    fireEvent(window, new Event('resize'));
    expect(scrub.refresh).not.toHaveBeenCalled();

    // Its end was measured against a window 300px shorter (a height-only
    // resize into this mode): the start still agrees, the end does not.
    scrub.trigger.end = 2090 + travel + 300;
    fireEvent(window, new Event('resize'));
    expect(scrub.refresh).toHaveBeenCalledTimes(1);

    // The bands above grew (web fonts): the start has moved.
    scrub.trigger.end = 2090 + travel;
    placeBand(container, { top: 2040, hold: travel + 270 });
    resized();
    expect(scrub.refresh).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
  });

  it('marks the band moving while the page scrolls, until the pointer itself moves', () => {
    const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const { container, unmount } = renderIndex();
    expect(band(container)).not.toHaveAttribute('data-moving');

    // A mouse resting on the band: the panels pass under it and none floods.
    fireEvent.scroll(window);
    expect(band(container)).toHaveAttribute('data-moving');

    // The pointer shifting under a scrolling hand is not the visitor pointing.
    now.mockReturnValue(1100);
    fireEvent.pointerMove(band(container));
    expect(band(container)).toHaveAttribute('data-moving');

    // Once the track is still, the next movement is.
    now.mockReturnValue(1300);
    fireEvent.pointerMove(band(container));
    expect(band(container)).not.toHaveAttribute('data-moving');

    // Nothing is left listening once the band is gone.
    const marked = band(container);
    unmount();
    fireEvent.scroll(window);
    expect(marked).not.toHaveAttribute('data-moving');
  });

  it('turns a sideways swipe on the held row into travel, and stops at the end of it', () => {
    const { container } = renderIndex();
    layOut(container);
    placeBand(container, { top: 1910 });
    window.scrollY = 2500;

    fireEvent.touchStart(viewport(container), touch(600, 400));
    // Within the slop: not yet a swipe.
    fireEvent.touchMove(viewport(container), touch(596, 401));
    expect(scrollTo).not.toHaveBeenCalled();

    fireEvent.touchMove(viewport(container), touch(400, 410));
    expect(scrollTo).toHaveBeenLastCalledWith(2700, { immediate: true });
    expect(scrub.update).toHaveBeenCalled();

    // Far past the last panel: the page stops where the travel ends.
    fireEvent.touchMove(viewport(container), touch(-3000, 410));
    expect(scrollTo).toHaveBeenLastCalledWith(4000, { immediate: true });
    // And back the other way, to where it starts.
    fireEvent.touchMove(viewport(container), touch(4000, 410));
    expect(scrollTo).toHaveBeenLastCalledWith(2000, { immediate: true });
  });

  it('leaves an up-and-down swipe, and a swipe before the stage is held, to the browser', () => {
    const { container } = renderIndex();
    layOut(container);
    placeBand(container, { top: 1910 });
    window.scrollY = 2500;

    fireEvent.touchStart(viewport(container), touch(600, 400));
    fireEvent.touchMove(viewport(container), touch(590, 300));
    // Once read as up-and-down it stays that, however far across it then goes.
    fireEvent.touchMove(viewport(container), touch(300, 250));
    fireEvent.touchEnd(viewport(container));
    expect(scrollTo).not.toHaveBeenCalled();

    // The band is only part of the way onto the screen.
    window.scrollY = 1500;
    fireEvent.touchStart(viewport(container), touch(600, 400));
    fireEvent.touchMove(viewport(container), touch(300, 400));
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('lets a flicked swipe carry on through Lenis, and a rested finger carry nothing', () => {
    const { container } = renderIndex({ lenis: {} as Lenis });
    layOut(container);
    placeBand(container, { top: 1910 });
    window.scrollY = 2500;
    const at = (type: string, x: number, timeStamp: number) => {
      const event = new Event(type, { bubbles: true });
      Object.defineProperty(event, 'timeStamp', { value: timeStamp });
      Object.assign(event, type === 'touchend' ? { touches: [] } : touch(x, 400));
      fireEvent(viewport(container), event);
    };

    at('touchstart', 600, 0);
    at('touchmove', 580, 16);
    // 160px in 16ms: 10px a millisecond.
    at('touchmove', 420, 32);
    expect(scrollTo).toHaveBeenLastCalledWith(2680, { immediate: true });
    at('touchend', 0, 40);
    // Eased by Lenis (no `immediate`), and no further than the travel's end.
    expect(scrollTo).toHaveBeenLastCalledWith(4000);

    scrollTo.mockClear();
    at('touchstart', 600, 1000);
    at('touchmove', 400, 1016);
    scrollTo.mockClear();
    at('touchend', 0, 1400);
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('measures the travel from the track and the viewport each time it draws', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;

    const travel = layOut(container);
    act(() => vars.onUpdate({ progress: 1 }));
    expect(viewport(container).scrollLeft).toBe(travel);
    // After a resize the next refresh draws the new distance.
    const resized = layOut(container, { view: 1024, panel: 320 });
    expect(resized).not.toBe(travel);
    act(() => vars.onRefresh({ progress: 1 }));
    expect(viewport(container).scrollLeft).toBe(resized);
    // A track that fits has nowhere to go.
    layOut(container, { view: 4000 });
    act(() => vars.onUpdate({ progress: 1 }));
    expect(viewport(container).scrollLeft).toBe(0);
  });

  it('turns the browser scrolling a panel into view (find in page, an agent’s click) into the page position that shows it', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;
    const travel = layOut(container);
    act(() => vars.onUpdate({ progress: 0 }));

    // The browser brings panel 06 to the left edge: the page goes to the
    // point of the travel that draws the track there.
    viewport(container).scrollLeft = 1000;
    fireEvent.scroll(viewport(container));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(scrollTo).toHaveBeenLastCalledWith(Math.round(2000 + (1000 / travel) * 2000), { immediate: true });
    expect(scrub.update).toHaveBeenCalled();

    // Back the other way, to a panel the travel has passed.
    act(() => vars.onUpdate({ progress: 1 }));
    scrollTo.mockClear();
    viewport(container).scrollLeft = 448;
    fireEvent.scroll(viewport(container));
    expect(scrollTo).toHaveBeenLastCalledWith(Math.round(2000 + (448 / travel) * 2000), { immediate: true });
  });

  it('leaves the page alone for its own writes to the scroller', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;
    layOut(container);

    act(() => vars.onUpdate({ progress: 0.5 }));
    fireEvent.scroll(viewport(container));

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('puts the scroller back when the page cannot follow it, or a pointer is pressed on the row', () => {
    const { container } = renderIndex();
    const [vars] = scrub.created;
    const travel = layOut(container);
    act(() => vars.onUpdate({ progress: 0.5 }));

    // A click focusing a panel cut off at the edge: the browser scrolls it
    // into view, which would carry it out from under the pointer.
    fireEvent.pointerDown(viewport(container));
    viewport(container).scrollLeft = travel;
    fireEvent.scroll(viewport(container));
    expect(scrollTo).not.toHaveBeenCalled();
    expect(viewport(container).scrollLeft).toBe(travel / 2);
    fireEvent.pointerUp(window);

    // The page does not move (scrollTo is a stub here): the track stays
    // where the page says.
    viewport(container).scrollLeft = travel;
    fireEvent.scroll(viewport(container));
    expect(scrollTo).toHaveBeenCalledTimes(1);
    expect(viewport(container).scrollLeft).toBe(travel / 2);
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
    const [vars] = scrub.created;

    act(() => vars.onUpdate({ progress: 1 }));
    expect(cue(container)).toHaveTextContent('08 / 08');
    expect(rail(container).style.transform).toBe('scaleX(1)');

    act(() => vars.onUpdate({ progress: 3 / 7 }));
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
    fireEvent.scroll(window);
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

  it('leaves the page where it is when the focused panel is already whole and the stage is held', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    layOut(container);
    placeBand(container, { top: 1910 });
    window.scrollY = 1950;
    fireEvent.scroll(window);

    screen.getByRole('link', { name: /the vector podcast/i }).focus();

    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('brings the stage to its hold around a focused panel the browser stopped short of', () => {
    focusFrom('keyboard');
    const { container } = renderIndex();
    layOut(container);
    placeBand(container, { top: 1910 });

    // Tab from above: the band is only part of the way in, and the chat
    // launcher's corner is over the row.
    window.scrollY = 1600;
    fireEvent.scroll(window);
    screen.getByRole('link', { name: /personal biography/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(1910, { immediate: true });

    // Shift+Tab from below: the stage has started to leave.
    window.scrollY = 4400;
    fireEvent.scroll(window);
    scrub.trigger.end = 4000;
    screen.getByRole('link', { name: /thechrisgrey blueprint/i }).focus();
    expect(scrollTo).toHaveBeenLastCalledWith(1910 + 2270, { immediate: true });
  });

  it('reverts the track when it unmounts', () => {
    const { unmount } = renderIndex();

    unmount();

    expect(scrub.revert).toHaveBeenCalledTimes(1);
  });

  it('hands the swipeable track back at its first panel', () => {
    const { container, unmount } = renderIndex();
    const scroller = viewport(container);
    scroller.scrollLeft = 473;

    unmount();

    expect(scroller.scrollLeft).toBe(0);
  });
});
