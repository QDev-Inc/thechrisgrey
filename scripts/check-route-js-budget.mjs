#!/usr/bin/env node

/**
 * Per-route JavaScript budget for the prerendered pages.
 *
 * scripts/track-bundle-size.mjs budgets each chunk on its own, so a page that
 * starts preloading a chunk it never needed (an existing chunk, already within
 * its budget) passes every check. What a visitor pays for is the sum: the entry
 * script plus every `<link rel="modulepreload">` the page's HTML carries, which
 * the browser fetches at once, in competition with the hero image. This script
 * reads each prerendered page in dist/, adds up the gzipped size of those
 * scripts (each file counted once per page), and fails when a page goes over
 * its budget in bundle-size-budgets.json (`routeJs`).
 *
 * A page is named by its route: dist/index.html is '/', dist/about.html is
 * '/about', dist/blog/<slug>.html is a '/blog/:slug' post, dist/404.html is
 * '404'. The directory form of a route (dist/about/index.html) is the same
 * markup and is skipped. A route with no budget of its own takes `default`.
 *
 * Usage:
 *   node scripts/check-route-js-budget.mjs            # check (exit 1 when over budget)
 *   node scripts/check-route-js-budget.mjs --summary  # also append a table to $GITHUB_STEP_SUMMARY
 *
 * Run after the build's prerender step (`npm run build`), so the HTML carries
 * the preloads the crawl saw.
 */

import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const DIST = join(REPO_ROOT, 'dist');
const BUDGETS_PATH = join(REPO_ROOT, 'bundle-size-budgets.json');

/** The route a prerendered HTML file (relative to dist/, '/'-separated) serves, or null to skip it. */
export function routeForFile(file) {
  if (file === 'index.html') return '/';
  if (file === '404.html') return '404';
  if (file.endsWith('/index.html')) return null; // directory form of a route written as <route>.html too
  if (!file.endsWith('.html')) return null;
  const path = `/${file.slice(0, -'.html'.length)}`;
  return /^\/blog\/[^/]+$/.test(path) ? '/blog/:slug' : path;
}

/**
 * Same-origin script URLs a page fetches at boot: its module entry scripts and
 * its modulepreload links, each once, in document order.
 */
export function bootScripts(html) {
  const urls = [];
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) ?? [];
  for (const tag of tags) {
    const isEntry = /^<script\b/i.test(tag) && /\btype="module"/i.test(tag);
    const isPreload = /^<link\b/i.test(tag) && /\brel="modulepreload"/i.test(tag);
    if (!isEntry && !isPreload) continue;
    const url = tag.match(/\b(?:src|href)="([^"]+)"/i)?.[1];
    if (url && url.startsWith('/') && !url.startsWith('//') && !urls.includes(url)) urls.push(url);
  }
  return urls;
}

/**
 * Per-route results: the boot scripts' gzipped total against the budget.
 *
 * @param {{ route: string, file: string, scripts: string[] }[]} pages
 * @param {(url: string) => number | null} gzipSizeOf gzipped bytes of a script URL, null when missing
 * @param {{ default: number, routes?: Record<string, number> }} budgets KB
 */
export function evaluateRoutes(pages, gzipSizeOf, budgets) {
  const byRoute = new Map();
  for (const page of pages) {
    const missing = page.scripts.filter((url) => gzipSizeOf(url) === null);
    const gzipBytes = page.scripts.reduce((sum, url) => sum + (gzipSizeOf(url) ?? 0), 0);
    const budgetKB = budgets.routes?.[page.route] ?? budgets.default;
    const result = {
      route: page.route,
      file: page.file,
      scriptCount: page.scripts.length,
      gzipBytes,
      budgetKB,
      missing,
      overBudget: gzipBytes > budgetKB * 1024,
    };
    // One row per route: for the many '/blog/:slug' posts, keep the heaviest.
    const seen = byRoute.get(page.route);
    if (!seen || result.gzipBytes > seen.gzipBytes || result.missing.length > 0) byRoute.set(page.route, result);
  }
  return [...byRoute.values()].sort((a, b) => a.route.localeCompare(b.route));
}

function htmlFiles(dir, prefix = '') {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      if (entry.name !== 'assets') out.push(...htmlFiles(join(dir, entry.name), rel));
    } else if (entry.name.endsWith('.html')) out.push(rel);
  }
  return out.sort();
}

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`;

function main() {
  const args = process.argv.slice(2);
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('[route-js] dist/index.html not found: run the build first.');
    process.exit(1);
  }
  const budgets = JSON.parse(readFileSync(BUDGETS_PATH, 'utf-8')).routeJs;
  if (!budgets || typeof budgets.default !== 'number') {
    console.error('[route-js] bundle-size-budgets.json has no routeJs.default budget.');
    process.exit(1);
  }

  const pages = htmlFiles(DIST)
    .map((file) => ({ file, route: routeForFile(file) }))
    .filter((page) => page.route !== null)
    .map((page) => ({ ...page, scripts: bootScripts(readFileSync(join(DIST, ...page.file.split('/')), 'utf-8')) }));

  const sizes = new Map();
  const gzipSizeOf = (url) => {
    if (!sizes.has(url)) {
      const file = join(DIST, ...url.split('?')[0].split('/').filter(Boolean));
      sizes.set(
        url,
        file.startsWith(DIST + sep) && existsSync(file) ? gzipSync(readFileSync(file), { level: 9 }).length : null,
      );
    }
    return sizes.get(url);
  };

  const results = evaluateRoutes(pages, gzipSizeOf, budgets);
  const lines = [
    '## Boot JavaScript per route',
    '',
    '| Route | Scripts | Gzip | Budget | Status |',
    '|-------|---------|------|--------|--------|',
    ...results.map(
      (r) =>
        `| ${r.route} | ${r.scriptCount} | ${kb(r.gzipBytes)} | ${r.budgetKB} KB | ${
          r.missing.length ? 'MISSING SCRIPT' : r.overBudget ? 'OVER BUDGET' : 'ok'
        } |`,
    ),
    '',
  ];
  const table = lines.join('\n');
  console.log(table);
  if (args.includes('--summary') && process.env.GITHUB_STEP_SUMMARY) {
    writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${table}\n`, { flag: 'a' });
  }

  const problems = results.filter((r) => r.overBudget || r.missing.length > 0);
  for (const r of problems) {
    if (r.missing.length) console.error(`[route-js] ${r.file} references missing script(s): ${r.missing.join(', ')}`);
    if (r.overBudget) {
      console.error(
        `[route-js] ${r.route} (${r.file}) boots ${kb(r.gzipBytes)} of JavaScript; budget ${r.budgetKB} KB`,
      );
    }
  }
  if (problems.length > 0) {
    console.error(
      '[route-js] Find which chunk a page newly preloads (diff its <link rel="modulepreload"> tags). ' +
        'Raise the budget in bundle-size-budgets.json only for growth the page needs at boot.',
    );
    process.exit(1);
  }
  console.log(`[route-js] ${results.length} routes within their boot JavaScript budgets.`);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) main();
