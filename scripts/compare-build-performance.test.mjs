import { describe, it, expect } from 'vitest';
import {
  runnerSpeedFactor,
  compareReports,
  applyBudgets,
  findProblems,
  generateMarkdown,
} from './compare-build-performance.mjs';
import { measureRunnerSpeed } from './lib/runner-speed.mjs';

const report = (calibrationMs, durations) => ({
  startTime: '2026-12-20T00:00:00.000Z',
  nodeVersion: 'v22.0.0',
  stepCount: Object.keys(durations).length,
  successCount: Object.keys(durations).length,
  calibrationMs,
  totalDurationMs: Object.values(durations).reduce((a, b) => a + b, 0),
  steps: Object.entries(durations).map(([name, durationMs]) => ({ name, durationMs, success: true })),
});

// Timings from CI on the same code: main 12a13a1 on a fast runner, then
// a5b404f (no build-relevant change) on a slow one.
const FAST = { lint: 9500, tsc: 7800, 'vite-build': 57000 };
const SLOW = { lint: 14700, tsc: 11500, 'vite-build': 81000 };
const BUDGETS = { totalBudgetMs: 180000, steps: { lint: 20000, tsc: 20000, 'vite-build': 100000 } };

describe('runnerSpeedFactor', () => {
  it('is the ratio of the two calibrations', () => {
    expect(runnerSpeedFactor(report(150, FAST), report(100, FAST))).toBeCloseTo(1.5);
  });

  it('is null when either report has no calibration (reports from before this change)', () => {
    expect(runnerSpeedFactor(report(150, FAST), report(undefined, FAST))).toBeNull();
    expect(runnerSpeedFactor(report(undefined, FAST), report(100, FAST))).toBeNull();
  });

  it('is null for zero, negative or implausible ratios', () => {
    expect(runnerSpeedFactor(report(0, FAST), report(100, FAST))).toBeNull();
    expect(runnerSpeedFactor(report(150, FAST), report(-1, FAST))).toBeNull();
    expect(runnerSpeedFactor(report(1000, FAST), report(100, FAST))).toBeNull();
  });
});

describe('compareReports', () => {
  it('does not call unchanged code on a slower runner a regression', () => {
    const comparison = compareReports(report(145, SLOW), report(100, FAST));
    expect(comparison.speedFactor).toBeCloseTo(1.45);
    expect(comparison.steps.map((s) => s.status)).toEqual(['same', 'same', 'same']);
    expect(findProblems(comparison, applyBudgets(comparison, report(145, SLOW), BUDGETS))).toEqual([]);
  });

  it('still catches a step that slowed down beyond the runner difference', () => {
    // A runner 30% slower explains 74.1s; 95s is 28% beyond that.
    const slower = { lint: 12350, tsc: 10140, 'vite-build': 95000 };
    const comparison = compareReports(report(130, slower), report(100, FAST));
    const vite = comparison.steps.find((s) => s.name === 'vite-build');
    expect(vite.status).toBe('regression');
    expect(vite.adjustedPctChange).toBeGreaterThan(20);
    expect(findProblems(comparison, applyBudgets(comparison, report(130, slower), BUDGETS))).toEqual([
      '1 regression(s)',
    ]);
  });

  it('does not hide a real slowdown behind a faster runner', () => {
    const comparison = compareReports(report(70, SLOW), report(100, FAST));
    expect(comparison.steps.every((s) => s.status === 'regression')).toBe(true);
  });

  it('ignores jitter in a short step that is under 5s slower', () => {
    // PR #280's re-run of unchanged code: prerender 12.2s -> 15.4s (+26%).
    const comparison = compareReports(report(100, { prerender: 15400 }), report(100, { prerender: 12200 }));
    expect(comparison.steps[0].status).toBe('same');
  });

  it('compares raw times when the previous report has no calibration', () => {
    const comparison = compareReports(report(145, SLOW), report(undefined, FAST));
    expect(comparison.speedFactor).toBeNull();
    expect(comparison.steps.find((s) => s.name === 'vite-build').status).toBe('regression');
  });

  it('marks every step new without a previous report', () => {
    const comparison = compareReports(report(100, FAST), null);
    expect(comparison.hasPrevious).toBe(false);
    expect(comparison.steps.every((s) => s.status === 'new')).toBe(true);
  });
});

describe('budgets', () => {
  it('passes the slow-runner build under the 100s vite-build budget', () => {
    const current = report(145, SLOW);
    const comparison = compareReports(current, null);
    expect(findProblems(comparison, applyBudgets(comparison, current, BUDGETS))).toEqual([]);
  });

  it('fails a step over its wall-clock budget whatever the runner speed', () => {
    const current = report(145, { ...SLOW, 'vite-build': 101000 });
    const comparison = compareReports(current, report(145, { ...SLOW, 'vite-build': 101000 }));
    expect(findProblems(comparison, applyBudgets(comparison, current, BUDGETS))).toEqual(['1 step(s) over budget']);
  });
});

describe('generateMarkdown', () => {
  it('states the runner difference that was removed', () => {
    const current = report(145, SLOW);
    const comparison = compareReports(current, report(100, FAST));
    const markdown = generateMarkdown(current, comparison, applyBudgets(comparison, current, BUDGETS));
    expect(markdown).toContain('this runner is 45% slower than the previous one (calibration 145ms)');
  });

  it('says when raw times were compared', () => {
    const current = report(145, SLOW);
    const comparison = compareReports(current, report(undefined, FAST));
    const markdown = generateMarkdown(current, comparison, applyBudgets(comparison, current, BUDGETS));
    expect(markdown).toContain('raw times are compared');
  });
});

describe('measureRunnerSpeed', () => {
  it('returns the median sample', () => {
    const ticks = [0, 30, 100, 110, 200, 250];
    let i = 0;
    // Samples take 30, 10 and 50 ms; the median is 30.
    expect(measureRunnerSpeed({ samples: 3, now: () => ticks[i++] })).toBe(30);
  });
});
