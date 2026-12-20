/**
 * Build-time data for the homepage "Latest" band (UX-05).
 *
 * Derives the newest essay and the newest podcast episode from the two files
 * the earlier build steps write (src/data/generatedBlogPreviews.json and
 * src/data/generatedEpisodes.json) and writes the few fields the band shows to
 * `src/data/generatedHomeLatest.json`. The homepage is the site's critical
 * path, so it imports this small file rather than either full list, and it
 * never fetches: the band is in the prerendered HTML and hydrates as is.
 *
 * The essay's cover is written as ready-made Sanity CDN URLs (a srcset), built
 * here with @sanity/image-url, so the homepage needs neither the Sanity client
 * nor the URL builder in its bundle. Nothing is downloaded at build time.
 *
 * Reads only checked-in data, so it cannot fail for a network reason. If both
 * sources are empty the committed file is kept, like the generators it follows.
 *
 * Usage: node scripts/generate-home-latest.js (after generate-podcast-episodes.js
 * and generate-blog-previews.js)
 */
import { existsSync, readFileSync, writeFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createImageUrlBuilder } from '@sanity/image-url';
import { SANITY_BUILD_CONFIG } from './lib/sanity-build-client.js';
import { isEntryModule } from './lib/generated-data.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

export const PREVIEWS_PATH = resolve(__dirname, '../src/data/generatedBlogPreviews.json');
export const EPISODES_PATH = resolve(__dirname, '../src/data/generatedEpisodes.json');
export const LATEST_PATH = resolve(__dirname, '../src/data/generatedHomeLatest.json');

/** The cover's shape on the band, as on the blog's own cards. */
const COVER_ASPECT = 16 / 9;
const COVER_WIDTHS = [480, 720, 960, 1280];
const COVER_QUALITY = 75;

const imageBuilder = createImageUrlBuilder({
  projectId: SANITY_BUILD_CONFIG.projectId,
  dataset: SANITY_BUILD_CONFIG.dataset,
});

/** Same id form src/sanity/guards.ts accepts: the builder throws on anything else. */
const IMAGE_ID = /^image-[a-zA-Z0-9]+-\d+x\d+-[a-z0-9]+$/;

const time = (iso) => {
  const value = Date.parse(iso);
  return Number.isNaN(value) ? Number.NEGATIVE_INFINITY : value;
};

/**
 * The entry with the latest `publishedAt` no later than `now`, or null when
 * there is none. Something dated after the build is scheduled, not out yet
 * (the blog's NOT_SCHEDULED rule, src/sanity/queries.ts), and the band is not
 * rebuilt until the next deploy, so it must not lead with it.
 */
function newest(items, now) {
  return items
    .filter((item) => time(item.publishedAt) <= now)
    .reduce((best, item) => (best === null || time(item.publishedAt) > time(best.publishedAt) ? item : best), null);
}

/**
 * Ready-made cover URLs for a listing card's image, or null when it has none
 * usable. No alt text: on the band the cover sits beside the essay's title,
 * inside the same link, so it is decorative.
 */
export function coverFor(image) {
  const id = image?.asset?._id;
  if (typeof id !== 'string' || !IMAGE_ID.test(id)) return null;
  const url = (width) =>
    imageBuilder
      .image(image)
      .width(width)
      .height(Math.round(width / COVER_ASPECT))
      .auto('format')
      .quality(COVER_QUALITY)
      .url();
  const largest = COVER_WIDTHS[COVER_WIDTHS.length - 1];
  return {
    src: url(COVER_WIDTHS[1]),
    srcSet: COVER_WIDTHS.map((width) => `${url(width)} ${width}w`).join(', '),
    width: largest,
    height: Math.round(largest / COVER_ASPECT),
  };
}

/**
 * The band's data from the two lists. Each half is null when its list is empty.
 *
 * @param {object[]} posts generatedBlogPreviews.json
 * @param {{ episodes?: object[] }} episodesData generatedEpisodes.json
 * @param {number} [now] the build time, in epoch milliseconds
 */
export function buildHomeLatest(posts, episodesData, now = Date.now()) {
  const post = newest(Array.isArray(posts) ? posts : [], now);
  const episode = newest(Array.isArray(episodesData?.episodes) ? episodesData.episodes : [], now);
  return {
    essay: post && {
      title: post.title,
      slug: post.slug.current,
      excerpt: post.excerpt,
      category: post.category,
      publishedAt: post.publishedAt,
      readingTime: typeof post.readingTime === 'number' ? post.readingTime : null,
      cover: coverFor(post.image),
    },
    episode: episode && {
      title: episode.title,
      episodeNumber: typeof episode.episodeNumber === 'number' ? episode.episodeNumber : null,
      seasonNumber: typeof episode.seasonNumber === 'number' ? episode.seasonNumber : null,
      duration: typeof episode.duration === 'string' ? episode.duration : null,
      publishedAt: episode.publishedAt,
    },
  };
}

const readJson = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf-8')) : fallback);

export function generateHomeLatest({
  previewsPath = PREVIEWS_PATH,
  episodesPath = EPISODES_PATH,
  outputPath = LATEST_PATH,
} = {}) {
  const latest = buildHomeLatest(readJson(previewsPath, []), readJson(episodesPath, {}));
  if (!latest.essay && !latest.episode && existsSync(outputPath)) {
    console.warn(`[home-latest] WARN no essay or episode in the data — keeping ${outputPath}`);
    return { status: 'kept', latest: null };
  }
  const text = JSON.stringify(latest, null, 2) + '\n';
  if (existsSync(outputPath) && readFileSync(outputPath, 'utf-8') === text) {
    return { status: 'unchanged', latest };
  }
  writeFileSync(outputPath, text, 'utf-8');
  console.log(
    `[home-latest] Wrote ${outputPath}: essay "${latest.essay?.title ?? '(none)'}", episode "${latest.episode?.title ?? '(none)'}"`,
  );
  return { status: 'written', latest };
}

if (isEntryModule(import.meta.url)) {
  try {
    generateHomeLatest();
  } catch (err) {
    // A malformed source file or a failed write: keep the committed band data
    // and let the build continue, like the generators before it.
    console.warn('[home-latest] WARN failed (non-fatal):', err?.message ?? err);
  }
}
