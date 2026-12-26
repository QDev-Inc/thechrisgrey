import { describe, it, expect, vi, afterEach } from 'vitest';
import { focusRingBox, keyboardFocusedControl } from './keyboardFocus';

// jsdom never matches :focus-visible on focus set by script, and has no
// layout, so each test says what the browser would answer.
const withFocusRing = (control: HTMLElement, drawn: boolean) =>
  vi.spyOn(control, 'matches').mockImplementation((selector) => drawn && selector === ':focus-visible');

const add = <T extends HTMLElement>(element: T): T => {
  document.body.appendChild(element);
  return element;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('keyboardFocusedControl', () => {
  it('is the focused control the browser draws a focus ring on', () => {
    const link = add(document.createElement('a'));
    link.href = '#somewhere';
    withFocusRing(link, true);
    link.focus();

    expect(keyboardFocusedControl()).toBe(link);
  });

  it('is null for a tap or a click, whose focus draws no ring', () => {
    const link = add(document.createElement('a'));
    link.href = '#somewhere';
    withFocusRing(link, false);
    link.focus();

    expect(link).toHaveFocus();
    expect(keyboardFocusedControl()).toBeNull();
  });

  it('is null for what a navigation focuses: <main> is out of the tab order', () => {
    const main = add(document.createElement('main'));
    main.tabIndex = -1;
    withFocusRing(main, true);
    main.focus();

    expect(main).toHaveFocus();
    expect(keyboardFocusedControl()).toBeNull();
  });

  it('is null while nothing has focus', () => {
    expect(keyboardFocusedControl()).toBeNull();
  });
});

describe('focusRingBox', () => {
  /** A card whose title link is stretched over it; jsdom has no offsetParent. */
  const card = () => {
    const row = add(document.createElement('article'));
    const heading = row.appendChild(document.createElement('h3'));
    const link = heading.appendChild(document.createElement('a'));
    link.className = 'stretched-link';
    return { row, link };
  };

  it('is the control itself for an ordinary link or button', () => {
    const button = add(document.createElement('button'));
    expect(focusRingBox(button)).toBe(button);
  });

  it('is the card for a whole-card link, whose ring is drawn round its positioned ancestor', () => {
    const { row, link } = card();
    vi.spyOn(link, 'offsetParent', 'get').mockReturnValue(row);

    expect(focusRingBox(link)).toBe(row);
  });

  it('falls back to the link while it has no positioned ancestor to report (not displayed)', () => {
    const { link } = card();
    vi.spyOn(link, 'offsetParent', 'get').mockReturnValue(null);

    expect(focusRingBox(link)).toBe(link);
  });
});
