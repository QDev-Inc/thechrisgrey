import axe from 'axe-core';

/**
 * Runs axe-core over a rendered subtree and returns its violations, so a test
 * can assert the markup's semantics (nested-interactive, aria-*, names,
 * landmarks, heading order). jsdom does no layout or painting, so the rules
 * that need rendered pixels are off: contrast is measured in a real browser.
 *
 * @example
 *   const { container } = render(<Diagram />);
 *   expect(await axeViolations(container)).toEqual([]);
 */
export async function axeViolations(
  context: Element,
  options: { rules?: Record<string, { enabled: boolean }> } = {},
): Promise<Array<{ id: string; impact: string | null | undefined; targets: string[] }>> {
  const results = await axe.run(context, {
    resultTypes: ['violations'],
    rules: {
      'color-contrast': { enabled: false },
      'color-contrast-enhanced': { enabled: false },
      // A component rendered on its own is not a whole page: it has no
      // landmarks of its own to sit in.
      region: { enabled: false },
      ...options.rules,
    },
  });
  // Plain data, so a failure prints which rule and which element.
  return results.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    targets: violation.nodes.map((node) => node.target.join(' ')),
  }));
}
