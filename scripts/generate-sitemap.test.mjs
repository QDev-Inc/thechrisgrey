import { execSync } from 'node:child_process';
import { rmSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { staticRouteLastmod } from './generate-sitemap.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PROBE = 'scripts/.sitemap-lastmod-probe.txt';

afterEach(() => {
  rmSync(join(REPO_ROOT, PROBE), { force: true });
});

describe('staticRouteLastmod', () => {
  it("uses the date of the file's last commit", () => {
    const committed = execSync('git log -1 --format=%cI -- package.json', { cwd: REPO_ROOT, encoding: 'utf-8' }).trim();
    expect(staticRouteLastmod('package.json')).toBe(new Date(committed).toISOString().slice(0, 10));
  });

  it('falls back to the modification time of a file git does not track, on any platform', () => {
    writeFileSync(join(REPO_ROOT, PROBE), 'probe');
    const mtime = new Date('2020-01-02T12:00:00Z');
    utimesSync(join(REPO_ROOT, PROBE), mtime, mtime);
    expect(staticRouteLastmod(PROBE)).toBe('2020-01-02');
  });

  it('falls back to today for a file that does not exist', () => {
    expect(staticRouteLastmod('scripts/no-such-file.txt')).toBe(new Date().toISOString().slice(0, 10));
  });
});
