import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { WORK_TRAVEL_QUERY, panelAt, railFill, travelToReveal } from './workTravel';

describe('WORK_TRAVEL_QUERY', () => {
  it('is the media query the "Work index" CSS sizes the hold with', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    // The page's height (CSS) and the scrubbed track (script) must switch together.
    expect(css).toContain(`@media screen and ${WORK_TRAVEL_QUERY} {\n  .motion-ok [data-work-band] {`);
  });

  it('never matches with reduced motion, nor below a tablet width', () => {
    expect(WORK_TRAVEL_QUERY).toMatch(/^\(prefers-reduced-motion: no-preference\) and \(/);
    expect(WORK_TRAVEL_QUERY.match(/\(width >= (\d+)rem\)/g)).toEqual(['(width >= 64rem)', '(width >= 48rem)']);
  });
});

describe('travelToReveal', () => {
  // Eight 400px panels behind a 48px gutter, in a 1440px viewport.
  const VIEW = 1440;
  const GUTTER = 48;
  const TRAVEL = 8 * 400 + 2 * GUTTER - VIEW;
  const panel = (index: number) => ({ left: GUTTER + index * 400, width: 400 });

  it('leaves the page alone when the panel is wholly on screen', () => {
    expect(travelToReveal(panel(0), 0, VIEW, TRAVEL, GUTTER)).toBeNull();
    expect(travelToReveal(panel(2), 0, VIEW, TRAVEL, GUTTER)).toBeNull();
    expect(travelToReveal(panel(7), TRAVEL, VIEW, TRAVEL, GUTTER)).toBeNull();
  });

  it('brings a panel that is cut off at the right edge to the gutter', () => {
    // Panel 04 spans 1248 to 1648: cut by the 1440px edge at rest.
    expect(travelToReveal(panel(3), 0, VIEW, TRAVEL, GUTTER)).toBe(1200);
  });

  it('brings a panel that has travelled off the left edge back to the gutter', () => {
    expect(travelToReveal(panel(1), TRAVEL, VIEW, TRAVEL, GUTTER)).toBe(400);
    expect(travelToReveal(panel(0), 900, VIEW, TRAVEL, GUTTER)).toBe(0);
  });

  it('stops at the end of the travel, where the last panels are whole', () => {
    expect(travelToReveal(panel(7), 0, VIEW, TRAVEL, GUTTER)).toBe(TRAVEL);
    expect(travelToReveal(panel(6), 0, VIEW, TRAVEL, GUTTER)).toBe(TRAVEL);
    // Every panel is whole at the answer given for it.
    for (let index = 0; index < 8; index += 1) {
      const target = travelToReveal(panel(index), index < 4 ? TRAVEL : 0, VIEW, TRAVEL, GUTTER);
      if (target === null) continue;
      expect(panel(index).left - target).toBeGreaterThanOrEqual(0);
      expect(panel(index).left + 400 - target).toBeLessThanOrEqual(VIEW);
    }
  });

  it('tolerates the half pixel between whole offsets and a fractional travel', () => {
    expect(travelToReveal(panel(7), TRAVEL - 0.4, VIEW, TRAVEL, GUTTER)).toBeNull();
  });
});

describe('the progress cue', () => {
  it('names the first panel at rest and the last at the end', () => {
    expect(panelAt(0, 8)).toBe(0);
    expect(panelAt(0.5, 8)).toBe(4);
    expect(panelAt(1, 8)).toBe(7);
    expect(panelAt(1.2, 8)).toBe(7);
    expect(panelAt(-0.1, 8)).toBe(0);
  });

  it('fills one panel’s share of the rail at rest and all of it at the end', () => {
    expect(railFill(0, 8)).toBe(1 / 8);
    expect(railFill(1, 8)).toBe(1);
    expect(railFill(2, 8)).toBe(1);
    expect(railFill(0.5, 8)).toBeCloseTo(4.5 / 8);
  });
});
