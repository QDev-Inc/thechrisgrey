/**
 * llms.txt generator (https://llmstxt.org).
 *
 * Writes two plain-text guides to the site for language models and answer
 * engines, next to the sitemap:
 *
 *   dist/llms.txt       the site in one page: the home summary, every
 *                       indexable page with its direct-answer summary, and
 *                       every published essay with its excerpt
 *   dist/llms-full.txt  the same, with each page's FAQ answers inlined
 *
 * Everything comes from the sources the pages themselves render, so the guide
 * cannot drift from the site:
 *   - the page set is STATIC_ROUTES (scripts/generate-sitemap.js), the same
 *     set the sitemap lists and the prerender crawls
 *   - each page's name is its `context.pageTitle` in src/routes.ts (Home's is
 *     HOME_CONTEXT), loaded through Vite's module runner because both files
 *     are TypeScript
 *   - each summary is AEO_SUMMARIES (src/data/aeoSummaries.ts), the text the
 *     page shows ahead of its first heading
 *   - the essays are BLOG_POSTS_FILTER, the post set the sitemap, the crawl
 *     and the RSS feed share
 *   - the /aws topology and /claude pipeline in llms-full.txt are the text
 *     versions printed under those diagrams, from the same TypeScript data
 *   - the FAQ answers in llms-full.txt are read from each prerendered page's
 *     FAQPage JSON-LD, which scripts/validate-prerender-seo.mjs holds to the
 *     FAQ the page shows. A page that was not prerendered (a degraded crawl)
 *     is listed without them.
 *
 * Runs after generate-sitemap in the build. Like the sitemap and the feed it is
 * fail-fast: an unreachable Sanity, or a route with no page title, exits 1.
 */

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'fs';
import { dirname, join, resolve } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createBuildClient, SITE_URL } from './lib/sanity-build-client.js';
import { BLOG_POSTS_FILTER, STATIC_ROUTES } from './generate-sitemap.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const DIST = join(REPO_ROOT, 'dist');

export const SITE_NAME = 'Christian Perez';

/** The essays, as the sitemap and the feed list them. Only the projection is local. */
export const LLMS_POSTS_QUERY = `${BLOG_POSTS_FILTER} {
    title,
    "slug": slug.current,
    excerpt
  }`;

/** Collapse whitespace (line breaks included) to single spaces. */
export function oneLine(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Text safe inside a Markdown link label. */
export function linkLabel(text) {
  return oneLine(text).replace(/([\\[\]])/g, '\\$1');
}

/** Absolute URL of a site path. Home is the bare origin, as in the sitemap. */
export function pageUrl(path) {
  return path === '/' ? `${SITE_URL}/` : `${SITE_URL}${path}`;
}

/**
 * The pages the guide lists, in sitemap order, each with its name and summary.
 *
 * @param {readonly string[]} routes indexable route paths (STATIC_ROUTES)
 * @param {Map<string, string>} titles route path -> page title
 * @param {Record<string, string>} summaries route path -> direct-answer summary
 * @returns {{ path: string, url: string, title: string, summary: string | null }[]}
 */
export function describePages(routes, titles, summaries) {
  return routes.map((path) => {
    const title = titles.get(path);
    if (!title) {
      throw new Error(`no page title for ${path}: give it a ROUTES entry with context.pageTitle in src/routes.ts`);
    }
    const summary = summaries[path] ? oneLine(summaries[path]) : null;
    return { path, url: pageUrl(path), title: oneLine(title), summary };
  });
}

/** Posts with a slug and a title, as Markdown-ready records. */
export function describePosts(posts) {
  return (posts ?? [])
    .filter((post) => post && typeof post.slug === 'string' && post.slug && oneLine(post.title))
    .map((post) => ({
      url: `${SITE_URL}/blog/${post.slug}`,
      title: oneLine(post.title),
      excerpt: post.excerpt ? oneLine(post.excerpt) : null,
    }));
}

const listItem = (title, url, notes) => `- [${linkLabel(title)}](${url})${notes ? `: ${notes}` : ''}`;

/** The opening every guide shares: name, the home summary as its blockquote. */
function heading(pages) {
  const home = pages.find((page) => page.path === '/');
  if (!home?.summary) throw new Error('no summary for / in AEO_SUMMARIES: llms.txt opens with it');
  return [`# ${SITE_NAME}`, '', `> ${home.summary}`, ''];
}

/**
 * dist/llms.txt.
 *
 * @param {{ pages: ReturnType<typeof describePages>, posts: ReturnType<typeof describePosts> }} content
 */
export function buildLlmsTxt({ pages, posts }) {
  const lines = [
    ...heading(pages),
    `This is the personal site of ${SITE_NAME} (@thechrisgrey). Each page below is listed with the summary it opens with. ` +
      `A longer version with every page's frequently asked questions is at ${SITE_URL}/llms-full.txt.`,
    '',
    '## Pages',
    '',
    ...pages.map((page) => listItem(page.title, page.url, page.path === '/' ? null : page.summary)),
    '',
  ];
  if (posts.length > 0) {
    lines.push('## Essays', '', ...posts.map((post) => listItem(post.title, post.url, post.excerpt)), '');
  }
  lines.push(
    '## Optional',
    '',
    listItem('Full text for language models', `${SITE_URL}/llms-full.txt`, 'every page summary and FAQ answer'),
    listItem('RSS feed', `${SITE_URL}/rss.xml`, 'new essays'),
    listItem('Sitemap', `${SITE_URL}/sitemap.xml`, null),
    '',
  );
  return lines.join('\n');
}

/**
 * The /aws infrastructure topology as Markdown lines: each cluster, what it
 * connects to, and each service with its type, region and description, as the
 * text version under the diagram prints them (src/components/aws/TopologyText.tsx).
 *
 * @param {{ id: string, label: string, connections: string[], services: { name: string, type: string, region: string, description: string }[] }[]} clusters
 */
export function topologyLines(clusters) {
  const labelOf = (id) => clusters.find((cluster) => cluster.id === id)?.label ?? id;
  return clusters.flatMap((cluster) => [
    `- **${oneLine(cluster.label)}** (connects to ${cluster.connections.map(labelOf).join(', ')})`,
    ...cluster.services.map(
      (service) =>
        `  - ${oneLine(service.name)} (${oneLine(service.type)}, ${oneLine(service.region)}): ${oneLine(service.description)}`,
    ),
  ]);
}

/**
 * The /claude chat pipeline as Markdown lines: each stage in order with its
 * service, description, reasoning, configuration and the time to the next
 * stage, as src/components/claude/PipelineText.tsx prints them.
 *
 * @param {{ id: string, label: string, sublabel: string, service: string, description: string, reasoning: string, config: Record<string, string> }[]} nodes
 * @param {{ from: string, to: string, estimatedLatencyMs: string }[]} edges
 */
export function pipelineLines(nodes, edges) {
  return nodes.map((node, index) => {
    const next = edges.find((edge) => edge.from === node.id);
    const nextNode = next && nodes.find((candidate) => candidate.id === next.to);
    const config = Object.entries(node.config)
      .map(([key, value]) => `${oneLine(key)}: ${oneLine(value)}`)
      .join('; ');
    return [
      `${index + 1}. **${oneLine(`${node.label} ${node.sublabel}`)}** (${oneLine(node.service)}): ${oneLine(node.description)}`,
      oneLine(node.reasoning),
      config ? `Configuration: ${config}.` : '',
      nextNode ? `Next: ${oneLine(`${nextNode.label} ${nextNode.sublabel}`)}, ${next.estimatedLatencyMs}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
  });
}

/**
 * dist/llms-full.txt: one section per page with its summary, the text version
 * of its diagram (if it has one) and its FAQ answers, then the essays.
 *
 * @param {{
 *   pages: ReturnType<typeof describePages>,
 *   posts: ReturnType<typeof describePosts>,
 *   faqs: Map<string, { question: string, answer: string }[]>,
 *   diagrams?: Map<string, { heading: string, lines: string[] }>,
 * }} content
 */
export function buildLlmsFullTxt({ pages, posts, faqs, diagrams = new Map() }) {
  const lines = [...heading(pages)];
  for (const page of pages) {
    lines.push(`## ${page.title}`, '', `URL: ${page.url}`, '');
    if (page.summary) lines.push(page.summary, '');
    const diagram = diagrams.get(page.path);
    if (diagram && diagram.lines.length > 0) lines.push(`### ${diagram.heading}`, '', ...diagram.lines, '');
    const entries = faqs.get(page.path) ?? [];
    if (entries.length > 0) {
      lines.push('### Frequently asked questions', '');
      for (const { question, answer } of entries) lines.push(`**${question}**`, '', answer, '');
    }
  }
  if (posts.length > 0) {
    lines.push('## Essays', '');
    for (const post of posts) {
      lines.push(`### ${post.title}`, '', `URL: ${post.url}`, '');
      if (post.excerpt) lines.push(post.excerpt, '');
    }
  }
  return lines.join('\n');
}

/**
 * The question and answer pairs of the FAQPage node in a page's JSON-LD, or []
 * when it has none (or the block does not parse).
 *
 * @param {string} html a prerendered page
 */
export function faqFromHtml(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const [, json] of blocks) {
    let data;
    try {
      data = JSON.parse(json);
    } catch {
      continue;
    }
    const nodes = Array.isArray(data?.['@graph']) ? data['@graph'] : [data];
    const faq = nodes.find((node) => node?.['@type'] === 'FAQPage');
    if (!faq) continue;
    return (Array.isArray(faq.mainEntity) ? faq.mainEntity : [])
      .map((entry) => ({ question: oneLine(entry?.name), answer: oneLine(entry?.acceptedAnswer?.text) }))
      .filter((entry) => entry.question && entry.answer);
  }
  return [];
}

/** The prerendered file of a route, as prerender.js writes it. */
function prerenderedFile(path) {
  return path === '/' ? join(DIST, 'index.html') : join(DIST, `${path.replace(/^\//, '')}.html`);
}

/**
 * Page titles (ROUTES and HOME_CONTEXT, keyed by path), the AEO summaries, and
 * the text versions of the /aws and /claude diagrams.
 */
async function loadPageData() {
  // Vite is imported here, not at the top, so the test suite can import the
  // builders above without loading it.
  const { runnerImport } = await import('vite');
  const options = { configFile: false, logLevel: 'error' };
  const [{ module: routes }, { module: aeo }, { module: topology }, { module: pipeline }] = await Promise.all([
    runnerImport(join(REPO_ROOT, 'src/routes.ts'), options),
    runnerImport(join(REPO_ROOT, 'src/data/aeoSummaries.ts'), options),
    runnerImport(join(REPO_ROOT, 'src/data/infrastructureTopology.ts'), options),
    runnerImport(join(REPO_ROOT, 'src/data/architectureNodes.ts'), options),
  ]);
  const titles = new Map([[routes.HOME_CONTEXT.path, routes.HOME_CONTEXT.context.pageTitle]]);
  for (const route of routes.ROUTES) titles.set(route.path, route.context.pageTitle);
  const diagrams = new Map([
    ['/aws', { heading: 'Infrastructure topology', lines: topologyLines(topology.clusters) }],
    [
      '/claude',
      { heading: 'Alti chat pipeline', lines: pipelineLines(pipeline.pipelineNodes, pipeline.pipelineEdges) },
    ],
  ]);
  return { titles, summaries: aeo.AEO_SUMMARIES, diagrams };
}

async function generate() {
  if (!existsSync(DIST)) throw new Error('dist/ not found: run the build first');
  const client = createBuildClient();
  const [{ titles, summaries, diagrams }, rawPosts] = await Promise.all([
    loadPageData(),
    client.fetch(LLMS_POSTS_QUERY),
  ]);

  const pages = describePages(STATIC_ROUTES, titles, summaries);
  const posts = describePosts(rawPosts);
  const faqs = new Map();
  for (const page of pages) {
    const file = prerenderedFile(page.path);
    if (existsSync(file)) faqs.set(page.path, faqFromHtml(readFileSync(file, 'utf-8')));
  }

  writeFileSync(join(DIST, 'llms.txt'), buildLlmsTxt({ pages, posts }), 'utf-8');
  writeFileSync(join(DIST, 'llms-full.txt'), buildLlmsFullTxt({ pages, posts, faqs, diagrams }), 'utf-8');
  const faqCount = [...faqs.values()].reduce((n, entries) => n + entries.length, 0);
  console.log(
    `[llms] dist/llms.txt and dist/llms-full.txt: ${pages.length} pages, ${posts.length} essays, ` +
      `${faqCount} FAQ answers from ${faqs.size} prerendered pages`,
  );
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) {
  generate().catch((err) => {
    console.error('[llms] generation failed:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
