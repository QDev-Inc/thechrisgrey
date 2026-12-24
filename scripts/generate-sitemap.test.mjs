import { execSync } from 'node:child_process';
import { existsSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { BLOG_SLUGS_QUERY, newestLastmod, staticPages, staticRouteLastmod } from './generate-sitemap.js';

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

describe('newestLastmod', () => {
  const probeDated = (iso) => {
    writeFileSync(join(REPO_ROOT, PROBE), 'probe');
    const mtime = new Date(iso);
    utimesSync(join(REPO_ROOT, PROBE), mtime, mtime);
  };

  it('takes the newest of several files, whatever their order', () => {
    probeDated('2020-01-02T12:00:00Z');
    const committed = staticRouteLastmod('package.json');
    expect(committed > '2020-01-02').toBe(true);
    expect(newestLastmod(['package.json', PROBE])).toBe(committed);
    expect(newestLastmod([PROBE, 'package.json'])).toBe(committed);
  });

  it('takes a data date newer than every file, and ignores an older one', () => {
    probeDated('2020-01-02T12:00:00Z');
    expect(newestLastmod([PROBE], ['2019-05-05', '2021-03-04T05:06:07Z', '2020-06-01'])).toBe('2021-03-04');
    expect(newestLastmod([PROBE], ['2019-05-05'])).toBe('2020-01-02');
  });

  it('ignores a future, invalid or missing data date', () => {
    probeDated('2020-01-02T12:00:00Z');
    expect(newestLastmod([PROBE], ['2999-01-01', 'not a date', '', null, undefined])).toBe('2020-01-02');
  });
});

describe('staticPages', () => {
  it.each(staticPages)('$url is dated by files that exist, its page component first', ({ contentFiles }) => {
    expect(contentFiles[0]).toMatch(/^src\/pages\/\w+\.tsx$/);
    for (const file of contentFiles) expect(existsSync(join(REPO_ROOT, file)), file).toBe(true);
  });
  it('dates the pages that list essays by the newest publishedAt, which the query fetches', () => {
    expect(staticPages.filter((page) => page.listsEssays).map((page) => page.url)).toEqual(['/', '/blog']);
    expect(BLOG_SLUGS_QUERY).toMatch(/\bpublishedAt\n\s*\}$/);
  });
});
