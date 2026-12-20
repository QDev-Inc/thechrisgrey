import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { buildHomeLatest, coverFor, generateHomeLatest } from './generate-home-latest.js';

const IMAGE = {
  asset: {
    _id: 'image-4c3a7e2f91b5754c1bbd09126ddd7d56a79d2b10-1600x900-jpg',
    url: 'https://cdn.sanity.io/images/k5950b3w/production/4c3a7e2f91b5754c1bbd09126ddd7d56a79d2b10-1600x900.jpg',
  },
  alt: null,
};

const post = (slug, publishedAt, extra = {}) => ({
  _id: `post-${slug}`,
  title: `Title ${slug}`,
  slug: { current: slug },
  excerpt: `Excerpt ${slug}`,
  category: 'Opinion',
  publishedAt,
  readingTime: 4,
  isFeatured: false,
  image: IMAGE,
  ...extra,
});

const episode = (n, publishedAt) => ({
  id: `yt-${n}`,
  title: `Episode ${n}`,
  publishedAt,
  duration: '40:12',
  episodeNumber: n,
  seasonNumber: 1,
  thumbnail: 'https://i.ytimg.com/vi/x/maxresdefault.jpg',
});

describe('buildHomeLatest', () => {
  it('picks the newest essay (featured or not) and the newest episode', () => {
    const latest = buildHomeLatest(
      [post('featured', '2026-01-22T16:21:12Z', { isFeatured: true }), post('newest', '2026-07-13T20:41:36Z')],
      { episodes: [episode(8, '2026-01-30'), episode(9, '2026-02-20')] },
    );

    expect(latest.essay).toMatchObject({
      title: 'Title newest',
      slug: 'newest',
      excerpt: 'Excerpt newest',
      category: 'Opinion',
      publishedAt: '2026-07-13T20:41:36Z',
      readingTime: 4,
    });
    expect(latest.episode).toEqual({
      title: 'Episode 9',
      episodeNumber: 9,
      seasonNumber: 1,
      duration: '40:12',
      publishedAt: '2026-02-20',
    });
  });

  it('never carries the YouTube thumbnail, which may be blocked', () => {
    const latest = buildHomeLatest([], { episodes: [episode(9, '2026-02-20')] });
    expect(JSON.stringify(latest)).not.toContain('ytimg');
  });

  it('skips an essay or episode dated after the build, which is scheduled rather than out', () => {
    const now = Date.parse('2026-08-01T00:00:00Z');
    const latest = buildHomeLatest(
      [post('scheduled', '2026-09-01T09:00:00Z'), post('out', '2026-07-13T20:41:36Z')],
      { episodes: [episode(10, '2026-08-15'), episode(9, '2026-02-20')] },
      now,
    );
    expect(latest.essay.slug).toBe('out');
    expect(latest.episode.episodeNumber).toBe(9);

    expect(buildHomeLatest([post('scheduled', '2026-09-01T09:00:00Z')], {}, now).essay).toBeNull();
  });

  it('leaves a half null when its list is empty', () => {
    expect(buildHomeLatest([], {})).toEqual({ essay: null, episode: null });
  });
});

describe('coverFor', () => {
  it('builds Sanity CDN URLs at the band shape', () => {
    const cover = coverFor(IMAGE);
    expect(Object.keys(cover).sort()).toEqual(['height', 'src', 'srcSet', 'width']);
    expect(cover.width).toBe(1280);
    expect(cover.height).toBe(720);
    expect(cover.src).toMatch(/^https:\/\/cdn\.sanity\.io\/images\/k5950b3w\/production\/4c3a7e2f.*\?.*w=720/);
    expect(cover.srcSet.split(', ')).toHaveLength(4);
    expect(cover.srcSet).toContain(' 480w');
    expect(cover.srcSet).toContain('h=270');
  });

  it('returns null for a missing or unparseable asset rather than throwing', () => {
    expect(coverFor(null)).toBeNull();
    expect(coverFor({ asset: { _id: 'not-an-image' } })).toBeNull();
  });
});

describe('generateHomeLatest', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'home-latest-'));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(dir, { recursive: true, force: true });
  });

  const paths = () => ({
    previewsPath: join(dir, 'previews.json'),
    episodesPath: join(dir, 'episodes.json'),
    outputPath: join(dir, 'latest.json'),
  });

  it('writes the band data from the two source files', () => {
    const p = paths();
    writeFileSync(p.previewsPath, JSON.stringify([post('a', '2026-07-13T20:41:36Z')]));
    writeFileSync(p.episodesPath, JSON.stringify({ episodes: [episode(9, '2026-02-20')] }));

    expect(generateHomeLatest(p).status).toBe('written');
    const written = JSON.parse(readFileSync(p.outputPath, 'utf-8'));
    expect(written.essay.slug).toBe('a');
    expect(written.episode.episodeNumber).toBe(9);
    expect(generateHomeLatest(p).status).toBe('unchanged');
  });

  it('keeps the committed file when both sources are empty', () => {
    const p = paths();
    writeFileSync(p.previewsPath, '[]');
    writeFileSync(p.outputPath, '{"essay":{"title":"kept"},"episode":null}\n');

    expect(generateHomeLatest(p).status).toBe('kept');
    expect(JSON.parse(readFileSync(p.outputPath, 'utf-8')).essay.title).toBe('kept');
  });

  it('bootstraps an empty band when nothing exists yet', () => {
    const p = paths();
    expect(generateHomeLatest(p).status).toBe('written');
    expect(existsSync(p.outputPath)).toBe(true);
    expect(JSON.parse(readFileSync(p.outputPath, 'utf-8'))).toEqual({ essay: null, episode: null });
  });
});
