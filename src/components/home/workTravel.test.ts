import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  WORK_TRAVEL_QUERY,
  outOfStep,
  panelAt,
  railFill,
  titleMeasure,
  travelStretch,
  travelToReveal,
} from './workTravel';

describe('WORK_TRAVEL_QUERY', () => {
  it('is the media query the "Work index" CSS sizes the hold with', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    // The page's height (CSS) and the scrubbed track (script) must switch together.
    expect(css).toContain(`@media screen and ${WORK_TRAVEL_QUERY} {\n  .motion-ok [data-work-band] {`);
  });

  it('never matches with reduced motion', () => {
    expect(WORK_TRAVEL_QUERY).toMatch(/^\(prefers-reduced-motion: no-preference\) and \(/);
  });

  it('covers desktops, tablets and upright phones, each with a height its hold needs', () => {
    expect(WORK_TRAVEL_QUERY.match(/\(\(width [^)]+\) and \(height >= \d+rem\)\)/g)).toEqual([
      '((width >= 64rem) and (height >= 40rem))',
      '((width >= 48rem) and (height >= 48rem))',
      // No phone on its side is 32rem tall.
      '((width < 48rem) and (height >= 32rem))',
    ]);
  });

  it('gives the phone its own hold inside that query: the row, not the stage', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    const block = css.slice(
      css.indexOf(`@media screen and ${WORK_TRAVEL_QUERY} {`),
      // The block runs to the next section of the stylesheet.
      css.indexOf('/* ── ChapterStory'),
    );
    const phone = block.slice(block.indexOf('@media (width < 48rem) {'));
    const wide = block.slice(block.indexOf('@media (width >= 48rem) {'), block.indexOf('@media (width < 48rem) {'));
    expect(wide).toMatch(/\.motion-ok \[data-work-stage\] \{\s+position: sticky;/);
    expect(phone).toMatch(/\.motion-ok \[data-work-row\] \{\s+position: sticky;/);
    expect(phone).not.toContain('[data-work-stage] {');
    // Small viewport units: a phone browser's bars must not resize the hold.
    expect(block).not.toMatch(/\d(dvh|lvh|vh)\b/);
  });

  it('leaves a pinch on the held row to the browser', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    // pan-y alone would refuse a two-finger zoom that starts on a panel.
    expect(css).toMatch(/\[data-travel\] \[data-work-viewport\] \{[^}]*touch-action: pan-y pinch-zoom;/);
  });

  it("narrows a short phone's panels so the row holds for under three screens", () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    const phone = css.slice(css.indexOf('@media (width < 48rem) {\n    .motion-ok [data-work-band] {'));
    const rest = Number(phone.match(/--work-rest: (\d+)svh;/)?.[1]);
    const budget = Number(
      phone.match(
        /max\(15rem, calc\(\((\d+)svh \+ 100vw - 2 \* var\(--work-gutter\)\) \/ var\(--work-count\)\)\)/,
      )?.[1],
    );
    expect(rest).toBeGreaterThan(0);
    expect(budget).toBeGreaterThan(0);
    // The band's phone values: 78vw panels between 15rem and 24rem, 1.25rem gutters, eight panels.
    expect(css).toContain('--work-panel-ideal: clamp(15rem, 78vw, 24rem);');
    const holdScreens = (width: number, height: number) => {
      const gutter = 20;
      const ideal = Math.min(384, Math.max(240, 0.78 * width));
      const capped = Math.max(240, ((budget / 100) * height + width - 2 * gutter) / 8);
      const panel = Math.min(ideal, width - 2 * gutter, capped);
      return (8 * panel + 2 * gutter - width + (rest / 100) * height) / height;
    };
    for (const [width, height] of [
      [320, 568],
      [360, 640],
      [375, 667],
      [390, 664],
      [390, 844],
      [393, 852],
      [412, 915],
      [430, 932],
    ]) {
      expect(holdScreens(width, height), `${width}x${height}`).toBeLessThan(3);
    }
  });

  it('never sets a panel wider than the screen between its gutters', () => {
    const css = readFileSync(resolve(__dirname, '../../index.css'), 'utf8');
    expect(css).toContain('--work-panel: min(var(--work-panel-ideal), calc(100vw - 2 * var(--work-gutter)));');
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

describe('travelStretch', () => {
  it('runs for exactly the travel, a third of the rest after the band arrives', () => {
    expect(travelStretch({ top: 2000, length: 2000 + 270 }, 2000)).toEqual({ start: 2090, end: 4090 });
  });

  it('starts with the band when the hold has no rest to give', () => {
    // A classic scrollbar: the measured travel is a little longer than the one CSS sized the band for.
    expect(travelStretch({ top: 2000, length: 1985 }, 2000)).toEqual({ start: 2000, end: 4000 });
  });

  it('never has a zero length, even when the track fits', () => {
    const { start, end } = travelStretch({ top: 500, length: 270 }, 0);
    expect(end).toBeGreaterThan(start);
  });
});

describe('outOfStep', () => {
  const now = { start: 2090, end: 4090 };

  it('agrees within a pixel', () => {
    expect(outOfStep({ start: 2090.4, end: 4089.5 }, now)).toBe(false);
  });

  it('notices a start that has moved, and an end that has moved alone', () => {
    expect(outOfStep({ start: 2050, end: 4050 }, now)).toBe(true);
    expect(outOfStep({ start: 2090, end: 4390 }, now)).toBe(true);
  });
});

describe('titleMeasure', () => {
  it('is the same column for every title whose words fit it', () => {
    for (const title of ['Claude', 'Personal Biography', 'Beyond the Assessment', 'The Altivum Foundation']) {
      expect(titleMeasure(title)).toBe(5.7);
    }
  });

  it('asks for more only for a longer word', () => {
    expect(titleMeasure('thechrisgrey Blueprint')).toBe(6.5);
  });
});
