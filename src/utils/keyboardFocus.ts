/**
 * Where the keyboard is on the page, for the fixed layers that must not be
 * drawn over it (the chat launcher and the consent strip, WCAG 2.4.11).
 */

/**
 * The control the keyboard is on: an element in the tab order that the browser
 * shows a focus ring on. Null for a tap or a click (a link's focus is then not
 * :focus-visible, and the pointer is already on it) and for the element
 * ScrollToTop focuses after a navigation (<main> or a heading, tabindex -1): a
 * place to continue from, not a control, and <main> spans the whole page.
 */
export function keyboardFocusedControl(): HTMLElement | SVGElement | null {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement || active instanceof SVGElement)) return null;
  return active.tabIndex >= 0 && active.matches(':focus-visible') ? active : null;
}

/**
 * The element whose box a control's focus ring is drawn round: the control
 * itself, except for a whole-card link (`stretched-link` in src/index.css).
 * Its ring is on the overlay that carries the link over its card, the link's
 * nearest positioned ancestor, while the link's own box is only the title.
 */
export function focusRingBox(control: HTMLElement | SVGElement): Element {
  if (!(control instanceof HTMLElement) || !control.classList.contains('stretched-link')) return control;
  return control.offsetParent ?? control;
}
