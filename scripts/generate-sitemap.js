/**
 * Sitemap Generator Script
 * Fetches blog posts from Sanity and generates a dynamic sitemap.xml
 * Run after vite build: node scripts/generate-sitemap.js
 */

import { writeFileSync, realpathSync, statSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { execSync } from 'child_process';
import { createBuildClient, SITE_URL } from './lib/sanity-build-client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');

// Fresh (useCdn: false) reads with a 15s timeout — see scripts/lib/sanity-build-client.js.
const client = createBuildClient();

// Static pages with their priorities and change frequencies.
//
// The bare route paths are exported as STATIC_ROUTES (single source of truth):
// scripts/prerender.js imports them so the prerender crawl set can never drift
// from the sitemap. This file owns the per-route SEO metadata (priority,
// changefreq); prerender only needs the paths.
//
// EXCLUDED from staticPages (and therefore from STATIC_ROUTES / the prerender
// crawl / the sitemap):
//   - /chat    — app-shell page, noIndex in routes.ts (VAL-AEO-008, VAL-SEO-010)
//   - /admin   — Cognito-gated, noIndex in routes.ts
//   - /blueprint — feature-flagged, noIndex in routes.ts (prerendered as an
//                  app-shell route in scripts/prerender.js so it returns 200)
//
// `contentFiles` names what determines each route's sitemap <lastmod>: its page
// component and the data files whose entries it lists. At build time we read
// their git commit dates (stable across builds — unlike fs.mtime which resets
// on every checkout) and take the newest, so two consecutive builds with no
// content change produce identical static-route lastmod values (VAL-SEO-003).
// No component directories: a styling commit is not a content change.
// `listsEssays` pages also move with the newest essay's publication date, since
// an essay is published in Sanity and rebuilt without a commit.
export const staticPages = [
  {
    url: '/',
    priority: '1.0',
    changefreq: 'weekly',
    contentFiles: ['src/pages/Home.tsx', 'src/data/generatedHomeLatest.json'],
    listsEssays: true,
  },
  {
    url: '/about',
    priority: '0.8',
    changefreq: 'monthly',
    contentFiles: ['src/pages/About.tsx', 'src/data/biography.ts', 'src/data/credentials.ts'],
  },
  { url: '/altivum', priority: '0.9', changefreq: 'weekly', contentFiles: ['src/pages/Altivum.tsx'] },
  { url: '/foundation', priority: '0.9', changefreq: 'weekly', contentFiles: ['src/pages/Foundation.tsx'] },
  {
    url: '/podcast',
    priority: '0.8',
    changefreq: 'weekly',
    contentFiles: ['src/pages/Podcast.tsx', 'src/data/generatedEpisodes.json', 'src/data/generatedPodcastGuests.json'],
  },
  {
    url: '/blog',
    priority: '0.8',
    changefreq: 'weekly',
    contentFiles: ['src/pages/Blog.tsx', 'src/data/generatedBlogPreviews.json'],
    listsEssays: true,
  },
  { url: '/contact', priority: '0.7', changefreq: 'monthly', contentFiles: ['src/pages/Contact.tsx'] },
  { url: '/links', priority: '0.7', changefreq: 'monthly', contentFiles: ['src/pages/Links.tsx'] },
  {
    url: '/beyond-the-assessment',
    priority: '0.7',
    changefreq: 'monthly',
    contentFiles: ['src/pages/BeyondTheAssessment.tsx'],
  },
  {
    url: '/aws',
    priority: '0.8',
    changefreq: 'monthly',
    contentFiles: ['src/pages/AWS.tsx', 'src/data/awsCertifications.ts', 'src/data/talks.ts'],
  },
  {
    url: '/claude',
    priority: '0.8',
    changefreq: 'monthly',
    contentFiles: ['src/pages/Claude.tsx', 'src/data/generatedClaudeChangelog.json'],
  },
  { url: '/privacy', priority: '0.3', changefreq: 'yearly', contentFiles: ['src/pages/Privacy.tsx'] },
];

/**
 * Bare static route paths, the single source of truth shared with
 * scripts/prerender.js (which imports this) so the prerender crawl set and the
 * sitemap never diverge. Derived from staticPages so adding a route in one
 * place updates both.
 */
export const STATIC_ROUTES = staticPages.map((page) => page.url);

/**
 * The published-post set itself: filter + ordering, with no projection.
 * Exported so every build artifact derived from the blog (sitemap, prerender
 * crawl, RSS feed) composes its projection onto the SAME set rather than
 * re-declaring the filter. Drift here silently ships a feed and a sitemap that
 * disagree about which posts exist, which is what VAL-SEO-009 exists to catch.
 * A post dated in the future is scheduled and stays out of all three until its
 * date: the guard is NOT_SCHEDULED in src/sanity/queries.ts, whose test holds
 * this copy to it.
 */
export const BLOG_POSTS_FILTER = `*[_type == "post" && defined(slug.current) && !(defined(publishedAt) && publishedAt > now())] | order(publishedAt desc)`;

/**
 * GROQ projection for every published blog slug, shared with
 * scripts/prerender.js. Sitemap also needs _updatedAt for <lastmod> and
 * publishedAt for the pages that list essays; prerender only reads .slug, so
 * the extra fields are harmless there.
 */
export const BLOG_SLUGS_QUERY = `${BLOG_POSTS_FILTER} {
    "slug": slug.current,
    "lastmod": _updatedAt,
    publishedAt
  }`;

/**
 * Fetch all published blog posts from Sanity
 */
async function fetchBlogPosts() {
  try {
    const posts = await client.fetch(BLOG_SLUGS_QUERY);
    return posts;
  } catch (error) {
    console.error('Error fetching posts from Sanity:', error);
    process.exit(1);
  }
}

/**
 * Format date to YYYY-MM-DD for sitemap
 */
function formatDate(dateString) {
  if (!dateString) return new Date().toISOString().split('T')[0];
  return new Date(dateString).toISOString().split('T')[0];
}

/**
 * True when this checkout is a shallow clone. In one, `git log -1 -- <file>`
 * stops at the grafted tip and returns that commit for every file, so every
 * static route would get the deploy date. CI checks out with `fetch-depth: 0`
 * for this reason; the warning below catches a checkout that loses it.
 */
function isShallowCheckout() {
  try {
    return (
      execSync('git rev-parse --is-shallow-repository', { cwd: REPO_ROOT, encoding: 'utf-8', timeout: 5000 }).trim() ===
      'true'
    );
  } catch {
    return false;
  }
}

let warnedShallow = false;

/**
 * Resolve the last content-change date for a static route's page component
 * using git commit history (VAL-SEO-003). Unlike fs.mtime (which resets on
 * every checkout), `git log` returns the date the file was last committed —
 * stable across builds as long as the content hasn't changed. Falls back to
 * the file's mtime when git is unavailable or the file is untracked, and to
 * today's date only when the file cannot be read at all.
 */
export function staticRouteLastmod(contentFile) {
  const absPath = join(REPO_ROOT, contentFile);
  try {
    // %cI = committer date in ISO 8601 format
    const iso = execSync(`git log -1 --format=%cI -- "${contentFile}"`, {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
      timeout: 5000,
    }).trim();
    if (iso) {
      if (!warnedShallow && isShallowCheckout()) {
        warnedShallow = true;
        console.warn(
          '[sitemap] WARN shallow git checkout: every static <lastmod> is the newest commit date. ' +
            'Check out with full history (actions/checkout fetch-depth: 0).',
        );
      }
      return formatDate(iso);
    }
  } catch {
    // git not available, or a timeout: fall through to the file's mtime.
  }
  try {
    return formatDate(statSync(absPath).mtime.toISOString());
  } catch {
    // The file is missing: fall through to today.
  }
  return formatDate(new Date().toISOString());
}

/**
 * The newest last-commit date among a page's content files and any dates its
 * data carries (ISO strings). A date that is missing, unreadable or later than
 * today is ignored.
 */
export function newestLastmod(files, dates = []) {
  const today = formatDate();
  const dataDates = dates
    .filter((date) => date && !Number.isNaN(Date.parse(date)))
    .map(formatDate)
    .filter((date) => date <= today);
  // YYYY-MM-DD sorts as text.
  return [...files.map(staticRouteLastmod), ...dataDates].sort().at(-1);
}

/**
 * Generate XML for a single URL entry
 */
function generateUrlEntry({ loc, lastmod, changefreq, priority }) {
  return `  <url>
    <loc>${loc}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`;
}

/**
 * Generate the complete sitemap XML
 */
async function generateSitemap() {
  console.log('Generating sitemap...');

  const posts = await fetchBlogPosts();
  console.log(`Found ${posts.length} blog posts`);
  // publishedAt, not _updatedAt: a typo fixed in an essay does not change the
  // pages that list it.
  const essayDates = posts.map((post) => post.publishedAt);

  // Generate static page entries. lastmod is derived from the page's content
  // (VAL-SEO-003), NOT new Date() at build time, so two consecutive builds with
  // no content change produce identical lastmod values.
  const staticEntries = staticPages.map((page) =>
    generateUrlEntry({
      loc: `${SITE_URL}${page.url}`,
      lastmod: newestLastmod(page.contentFiles, page.listsEssays ? essayDates : []),
      changefreq: page.changefreq,
      priority: page.priority,
    }),
  );

  const blogEntries = posts.map((post) =>
    generateUrlEntry({
      loc: `${SITE_URL}/blog/${post.slug}`,
      lastmod: formatDate(post.lastmod),
      changefreq: 'monthly',
      priority: '0.6',
    }),
  );

  // Combine all entries
  const allEntries = [...staticEntries, ...blogEntries];

  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${allEntries.join('\n')}
</urlset>
`;

  // Write to dist folder
  const outputPath = resolve(__dirname, '../dist/sitemap.xml');
  writeFileSync(outputPath, sitemap, 'utf-8');

  console.log(`Sitemap generated successfully at ${outputPath}`);
  console.log(`Total URLs: ${allEntries.length} (${staticPages.length} static + ${posts.length} blog posts)`);
}

// Run the generator only when executed directly (`node scripts/generate-sitemap.js`).
// Guarded so scripts/prerender.js can import STATIC_ROUTES / BLOG_SLUGS_QUERY
// without triggering a sitemap write as an import side effect. Compared via
// pathToFileURL(realpathSync(...)) so the match is robust to symlinked /
// realpath-differing invocations rather than the fragile `file://${argv[1]}` idiom.
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) {
  generateSitemap().catch((err) => {
    console.error('Sitemap generation failed:', err);
    process.exit(1);
  });
}
