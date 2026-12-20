/**
 * Runner speed calibration for the build-performance check.
 *
 * GitHub's hosted runners are not all the same machine. Across CI runs of
 * unchanged code, lint, tsc and vite-build all slow down together by 40-55%
 * on some runners, so a step's wall time alone cannot say whether the code got
 * slower or the machine did. `measureRunnerSpeed()` times a fixed workload
 * that never changes with the repository; comparing two runs' calibrations
 * gives the machine-speed factor between them, which
 * `scripts/compare-build-performance.mjs` divides out before it calls a step
 * a regression.
 *
 * The workload mixes native hashing with plain JavaScript (object building,
 * JSON, sorting), the two kinds of work the build steps do. Each sample takes
 * roughly 50-150ms; the median of several samples resists a one-off stall.
 */

import { createHash } from 'node:crypto';

const HASH_INPUT = Buffer.alloc(1024 * 1024, 7);

function workload() {
  let digest = '';
  for (let i = 0; i < 64; i++) {
    digest = createHash('sha256').update(HASH_INPUT).update(digest).digest('hex');
  }
  const rows = [];
  for (let i = 0; i < 60000; i++) {
    rows.push({ id: i, key: `k${(i * 7919) % 60000}`, value: (i * 2654435761) % 1000003 });
  }
  const copy = JSON.parse(JSON.stringify(rows));
  copy.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.value - b.value));
  return digest.length + copy.length;
}

/**
 * Median duration in milliseconds of `samples` runs of the fixed workload,
 * after one untimed warm-up run. Lower is a faster machine.
 *
 * @param {{ samples?: number, now?: () => number }} [options]
 * @returns {number}
 */
export function measureRunnerSpeed({ samples = 7, now = () => performance.now() } = {}) {
  workload();
  const times = [];
  for (let i = 0; i < samples; i++) {
    const start = now();
    workload();
    times.push(now() - start);
  }
  times.sort((a, b) => a - b);
  return Math.round(times[Math.floor(times.length / 2)] * 10) / 10;
}
