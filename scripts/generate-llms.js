/**
 * llms.txt generator (https://llmstxt.org): the site's manual for AI agents.
 *
 * Writes, next to the sitemap:
 *
 *   dist/llms.txt         the site in one page: the home summary; how an agent
 *                         reaches the site (the MCP server, what needs a token)
 *                         and what it can do (contact, prefilled form, newsletter);
 *                         every indexable page with its direct-answer summary;
 *                         every essay with its excerpt and Markdown copy; every
 *                         podcast episode; the book; the press kit files
 *   dist/llms-full.txt    the same, with each page's FAQ answers, each essay's
 *                         full text and each episode's full description inlined
 *   dist/blog/<slug>.md   each essay as Markdown with YAML front matter, the
 *                         page's `rel="alternate" type="text/markdown"`
 *
 * Everything comes from the sources the pages themselves render, so the
 * manual cannot drift from the site:
 *   - the page set is STATIC_ROUTES (scripts/generate-sitemap.js), the same
 *     set the sitemap lists and the prerender crawls
 *   - each page's name is its `context.pageTitle` in src/routes.ts (Home's is
 *     HOME_CONTEXT), and each summary is AEO_SUMMARIES
 *     (src/data/aeoSummaries.ts), the text the page shows ahead of its first
 *     heading
 *   - agent access, the direct channels, the prefill limits and the reply
 *     window are src/data/agentAccess.ts; the intents are CONTACT_INTENTS
 *     (src/data/contactIntents.ts), the /contact select's own list
 *   - the episodes are PODCAST_EPISODES (src/data/podcastEpisodes.ts), linked
 *     to their rows by episodeHref (src/utils/episodeAnchor.ts); the podcast and
 *     book links are SOCIAL_LINKS and buildBookSchema, as the pages use them
 *   - the press kit is the files the build ships under dist/press-kit
 *   - the essays are BLOG_POSTS_FILTER, the post set the sitemap, the crawl
 *     and the RSS feed share, with bodies rendered by scripts/lib/portable-text.js
 *   - the /aws topology and /claude pipeline in llms-full.txt are the text
 *     versions printed under those diagrams, from the same TypeScript data
 *   - the FAQ answers in llms-full.txt are read from each prerendered page's
 *     FAQPage JSON-LD, which scripts/validate-prerender-seo.mjs holds to the
 *     FAQ the page shows. A page that was not prerendered (a degraded crawl)
 *     is listed without them.
 *   - the podcast transcripts are src/data/generatedPodcastTranscripts.json,
 *     the list the /podcast episode rows link from; each file must already be
 *     in dist/ (scripts/generate-podcast-transcripts.js --dist writes them).
 *
 * The TypeScript sources load through Vite's module runner.
 *
 * Runs after generate-sitemap in the build. Like the sitemap and the feed it is
 * fail-fast: an unreachable Sanity, a route with no page title, a section with
 * nothing in it, an MCP endpoint that disagrees with the build's
 * VITE_MCP_ENDPOINT, a prerendered essay without its Markdown alternate
 * link, or a listed podcast transcript missing from dist/ exits 1.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'fs';
import { dirname, join, relative, resolve, sep } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { createBuildClient, SITE_URL } from './lib/sanity-build-client.js';
import { portableTextToMarkdown } from './lib/portable-text.js';
import { BLOG_POSTS_FILTER, STATIC_ROUTES } from './generate-sitemap.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '..');
const DIST = join(REPO_ROOT, 'dist');
const TRANSCRIPTS_MANIFEST = join(REPO_ROOT, 'src/data/generatedPodcastTranscripts.json');

export const SITE_NAME = 'Christian Perez';
const AUTHOR = 'Christian Perez';

/**
 * The essays, as the sitemap and the feed list them. Only the projection is
 * local: what the listing, the front matter and the Markdown body need.
 */
export const LLMS_POSTS_QUERY = `${BLOG_POSTS_FILTER} {
    title,
    "slug": slug.current,
    excerpt,
    publishedAt,
    _updatedAt,
    "category": coalesce(category->title, category),
    "tags": tags[]->title,
    "image": image.asset->url,
    body[] {
      ...,
      _type == "image" => {
        ...,
        "asset": asset->{ url }
      }
    }
  }`;

/** A slug that is safe as a file name under dist/blog. */
const SAFE_SLUG = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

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

/** The URL of an essay's Markdown copy. */
export const essayMarkdownUrl = (slug) => `${SITE_URL}/blog/${slug}.md`;

/** Words whose full stop does not end a sentence. */
const ABBREVIATION = /(?:^|[^A-Za-z])(?:[A-Z]|Dr|Mr|Mrs|Ms|St|Jr|Sr|Prof|vs|etc|e\.g|i\.e|U\.S)$/;

/**
 * The first sentence of a description, for a one-line listing: up to the
 * first full stop, question or exclamation mark that ends a sentence (not
 * "Dr."), cut at a word boundary past `max` characters.
 */
export function firstSentence(text, max = 240) {
  const flat = oneLine(text);
  let sentence = flat;
  for (const match of flat.matchAll(/[.!?](?=\s|$)/g)) {
    const before = flat.slice(0, match.index);
    if (match[0] === '.' && ABBREVIATION.test(before)) continue;
    sentence = flat.slice(0, match.index + 1);
    break;
  }
  if (sentence.length <= max) return sentence;
  const cut = sentence.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${space > 0 ? cut.slice(0, space) : cut}…`;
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

/**
 * Posts with a slug and a title, as records the guides and the Markdown files
 * read. A slug that could not be a file name fails the build rather than
 * writing outside dist/blog.
 */
export function describePosts(posts) {
  return (posts ?? [])
    .filter((post) => post && typeof post.slug === 'string' && post.slug && oneLine(post.title))
    .map((post) => {
      if (!SAFE_SLUG.test(post.slug)) {
        throw new Error(`post slug ${JSON.stringify(post.slug)} is not a safe file name for its Markdown copy`);
      }
      return {
        slug: post.slug,
        url: `${SITE_URL}/blog/${post.slug}`,
        markdownUrl: essayMarkdownUrl(post.slug),
        title: oneLine(post.title),
        excerpt: post.excerpt ? oneLine(post.excerpt) : null,
        publishedAt: typeof post.publishedAt === 'string' ? post.publishedAt : null,
        updatedAt: typeof post._updatedAt === 'string' ? post._updatedAt : null,
        category: typeof post.category === 'string' && post.category.trim() ? oneLine(post.category) : null,
        tags: (Array.isArray(post.tags) ? post.tags : []).filter((tag) => typeof tag === 'string' && tag.trim()),
        image: typeof post.image === 'string' && /^https:\/\//.test(post.image) ? post.image : null,
        body: Array.isArray(post.body) ? post.body : [],
      };
    });
}

const listItem = (title, url, notes) => `- [${linkLabel(title)}](${url})${notes ? `: ${notes}` : ''}`;

/**
 * The published podcast transcripts, as Markdown-ready records.
 *
 * @param {{ episodeNumber: number, seasonNumber: number | null, title: string, path: string }[]} entries
 *   src/data/generatedPodcastTranscripts.json
 */
export function describeTranscripts(entries) {
  return (entries ?? []).map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    title:
      (entry.seasonNumber && entry.seasonNumber > 1
        ? `Season ${entry.seasonNumber}, Episode ${entry.episodeNumber}`
        : `Episode ${entry.episodeNumber}`) + `: ${oneLine(entry.title)}`,
  }));
}

const TRANSCRIPTS_INTRO =
  'Plain-text transcripts of The Vector Podcast episodes, each passage timestamped, with ' +
  'the YouTube URL and the episode page. They are generated automatically from the recordings and not proofread, ' +
  'so names can be misspelled; check a quotation against the recording.';

/** The transcript list both guides carry. */
function transcriptSection(transcripts) {
  if (transcripts.length === 0) return [];
  return [
    '## Podcast transcripts',
    '',
    TRANSCRIPTS_INTRO,
    '',
    ...transcripts.map((transcript) => listItem(transcript.title, transcript.url, null)),
    '',
  ];
}

/** The opening every guide shares: name, the home summary as its blockquote. */
function heading(pages) {
  const home = pages.find((page) => page.path === '/');
  if (!home?.summary) throw new Error('no summary for / in AEO_SUMMARIES: llms.txt opens with it');
  return [`# ${SITE_NAME}`, '', `> ${home.summary}`, ''];
}

/** Fail the build on a manual section with nothing in it. */
function requireEntries(entries, what) {
  if (!Array.isArray(entries) || entries.length === 0) throw new Error(`llms.txt: no ${what} to list`);
  return entries;
}

/* ------------------------------------------------------------------------ */
/* Manual sections                                                           */
/* ------------------------------------------------------------------------ */

/**
 * "## Agent access": the MCP server as deployed, and what needs a token.
 *
 * @param {{
 *   endpoint: string, transport: string, anonymousLive: boolean,
 *   tools: readonly { name: string, summary: string, anonymousLimit: string | null }[],
 *   sessionUrl: string, sessionMinutes: number, sessionHeader: string,
 *   requestsPerHourPerIp: number, askTool: string,
 * }} access
 */
export function agentAccessSection(access) {
  const tools = requireEntries(access.tools, 'MCP tools');
  const needsToken = (tool) => !(access.anonymousLive && tool.anonymousLimit !== null);
  const tokenTools = tools.filter(needsToken);
  const openTools = tools.filter((tool) => !needsToken(tool));
  const names = (list) => list.map((tool) => `\`${tool.name}\``).join(', ');
  const session =
    `A person gets a session token, sent as \`${access.sessionHeader}\`, on ${access.sessionUrl} ` +
    `("Generate session config") after the browser's human-verification check; it lasts ${access.sessionMinutes} minutes.`;

  const lines = [
    '## Agent access',
    '',
    'AI agents are welcome here. Every page listed below is prerendered HTML that reads without JavaScript, ' +
      'each essay is also published as Markdown, and the actions an agent can take are under "Contact and actions".',
    '',
    `- MCP server: ${access.endpoint} (transport: ${access.transport}; JSON-RPC 2.0 over HTTP POST). ` +
      '`initialize`, `tools/list` and `ping` need no credentials.',
  ];
  if (openTools.length > 0) lines.push(`- Tool calls that need no credentials: ${names(openTools)}.`);
  if (tokenTools.length > 0) lines.push(`- \`tools/call\` for ${names(tokenTools)} needs a session token. ${session}`);
  else lines.push(`- Tool calls also accept a session token. ${session}`);
  lines.push(
    openTools.length > 0
      ? `- Limits: each tool's own is given below. A session token raises \`${access.askTool}\` to ${access.requestsPerHourPerIp} calls per hour, ` +
          'and its calls share a site-wide usage budget. Over a limit the server answers HTTP 429 with a `Retry-After` header; ' +
          'a tool that sends an email answers with a tool result that names the limit and the wait.'
      : `- Limits: ${access.requestsPerHourPerIp} requests per hour per IP address (beyond that the server answers HTTP 429), ` +
          'and tool calls share a site-wide usage budget.',
    '- Tools:',
    ...tools.map((tool) => {
      const state = needsToken(tool) ? 'Needs a session token.' : `No token needed (${tool.anonymousLimit}).`;
      return `  - \`${tool.name}\`: ${oneLine(tool.summary)} ${state}`;
    }),
    '- Without any token, the same essays are in the Markdown files and the RSS feed below, and every page reads as plain HTML.',
    '',
  );
  return lines;
}

/**
 * "## Contact and actions": the direct channels, the /contact prefill and its
 * intents, the reply window, the newsletter and the chat.
 *
 * @param {{
 *   channels: readonly { title: string, detail: string, href: string }[],
 *   intents: readonly { value: string, label: string }[],
 *   prefillUrl: string, formAnchor: string,
 *   limits: { subject: { max: number }, message: { min: number, max: number } },
 *   replyWindow: string, newsletterUrl: string, chatUrl: string, askTool: string, mcpActions: readonly string[], blueprintUrl: string,
 * }} contact
 */
export function contactSection(contact) {
  const channels = requireEntries(contact.channels, 'direct contact channels');
  const intents = requireEntries(contact.intents, 'contact intents');
  if (!contact.formAnchor)
    throw new Error('generate-llms: no contact form anchor, so the prefilled link would miss it');
  const formFragment = `#${contact.formAnchor}`;
  // No punctuation at the end of the message: a Markdown viewer that links bare
  // URLs can stop at it, and would cut the fragment off.
  const example =
    `${contact.prefillUrl}?intent=${encodeURIComponent(intents.find((i) => i.value === 'speaking')?.value ?? intents[0].value)}` +
    `&subject=${encodeURIComponent('Keynote request')}&message=${encodeURIComponent('Event, date and audience')}${formFragment}`;
  const number = (n) => n.toLocaleString('en-US');
  return [
    '## Contact and actions',
    '',
    'These need no form and no verification:',
    '',
    ...channels.map((channel) => `- ${oneLine(channel.title)}: [${linkLabel(channel.detail)}](${channel.href})`),
    '',
    `The contact form is ${contact.prefillUrl}${formFragment}. An agent can hand a person the form already filled in: ` +
      // In backticks: a viewer reads a bare <intent> as an HTML tag and drops it.
      `\`${contact.prefillUrl}?intent=<intent>&subject=<subject>&message=<message>${formFragment}\`, each value URL-encoded ` +
      `(for example ${example}). Keep \`${formFragment}\` last, after the query: it opens the page at the form, and anything after it is not read. The subject takes up to ${number(contact.limits.subject.max)} characters and the message ` +
      `${number(contact.limits.message.min)} to ${number(contact.limits.message.max)}. ` +
      "The person adds their name and email, passes the browser's human-verification check and sends it. " +
      `Replies come within ${contact.replyWindow}.`,
    '',
    '`intent` is one of:',
    '',
    ...intents.map((intent) => `- \`${intent.value}\`: ${oneLine(intent.label)}`),
    '',
    'Other actions:',
    '',
    ...(contact.mcpActions.length > 0
      ? [
          `- Over MCP, with no browser: ${contact.mcpActions.map((name) => `\`${name}\``).join(' and ')}. ` +
            'The person confirms each one from their own inbox (see "Agent access").',
        ]
      : []),
    `- Newsletter: the sign-up form (for example on ${contact.newsletterUrl}) takes an email address after the same browser check. ` +
      "Nothing is subscribed until the address's owner follows the link in the confirmation email.",
    `- Blueprint waitlist: ${contact.blueprintUrl} is an architecture generator still in development. ` +
      'Its waitlist form takes an email address after the same browser check.',
    `- Chat with SMEE (subject matter expert entity), Christian's AI agent: ${contact.chatUrl}, in a browser after the same check. ` +
      `Agents can ask SMEE, formerly Alti, through the MCP server's \`${contact.askTool}\` tool (see "Agent access").`,
    '',
  ];
}

/**
 * "## Podcast episodes".
 *
 * @param {{
 *   pageUrl: string, spotify: string, apple: string, rss: string,
 *   episodes: readonly { label: string, url: string, publishedAt: string, duration: string,
 *                        youtube: string | null, description: string }[],
 * }} podcast
 * @param {{ full?: boolean }} [options]
 */
export function podcastSection(podcast, { full = false } = {}) {
  const episodes = requireEntries(podcast.episodes, 'podcast episodes');
  const lines = [
    '## Podcast episodes',
    '',
    `The Vector Podcast, hosted by Christian Perez. Every episode is on ${podcast.pageUrl}; listen on ` +
      `[Spotify](${podcast.spotify}), [Apple Podcasts](${podcast.apple}) or by [RSS](${podcast.rss}).`,
    '',
  ];
  for (const episode of episodes) {
    const facts = [episode.publishedAt, episode.duration].filter(Boolean).join(', ');
    if (full) {
      lines.push(`### ${episode.label}`, '', `URL: ${episode.url}`, '');
      if (facts) lines.push(`Published ${facts}.`, '');
      if (episode.youtube) lines.push(`Watch: ${episode.youtube}`, '');
      if (episode.description) lines.push(oneLine(episode.description), '');
    } else {
      const notes = [
        facts && `${facts}.`,
        episode.description && firstSentence(episode.description),
        episode.youtube && `Watch: ${episode.youtube}`,
      ];
      lines.push(listItem(episode.label, episode.url, notes.filter(Boolean).join(' ')));
    }
  }
  if (!full) lines.push('');
  return lines;
}

/**
 * "## Book".
 *
 * @param {{ title: string, url: string, description: string, publisher: string | null, buyUrl: string }} book
 */
export function bookSection(book) {
  if (!book?.title || !book.buyUrl) throw new Error('llms.txt: the book has no title or purchase link');
  const notes = [
    oneLine(book.description),
    book.publisher && `Published by ${book.publisher}.`,
    `Buy it on Amazon: ${book.buyUrl}`,
  ];
  return ['## Book', '', listItem(book.title, book.url, notes.filter(Boolean).join(' ')), ''];
}

/**
 * "## Press kit": each file the build ships under /press-kit.
 *
 * @param {{ zipUrl: string | null, files: readonly { label: string, url: string, kind: string }[] }} kit
 */
export function pressKitSection(kit) {
  const files = requireEntries(kit.files, 'press kit files');
  return [
    '## Press kit',
    '',
    'Approved photos, logos, bios and fact sheets for media and event organizers.' +
      (kit.zipUrl ? ` Every file in one archive: ${kit.zipUrl}` : ''),
    '',
    ...files.map((file) => listItem(file.label, file.url, file.kind)),
    '',
  ];
}

/** A press kit file's link label and kind, from its path under press-kit/. */
export function describePressKitFile(path) {
  const parts = path.split('/');
  const file = parts[parts.length - 1];
  const folder = parts.length > 1 ? parts[0] : '';
  const dot = file.lastIndexOf('.');
  const extension = dot > 0 ? file.slice(dot + 1).toLowerCase() : '';
  const words = (dot > 0 ? file.slice(0, dot) : file).replace(/[-_]+/g, ' ').trim();
  const name = words.replace(/(^|\s)([a-z])/g, (_, space, letter) => space + letter.toUpperCase());
  const type = {
    png: 'PNG image',
    jpg: 'JPEG image',
    jpeg: 'JPEG image',
    webp: 'WebP image',
    pdf: 'PDF',
    txt: 'plain text',
  };
  const what = { headshots: 'headshot', logos: 'logo', bios: 'biography' }[folder] ?? null;
  return {
    label: name,
    url: `${SITE_URL}/press-kit/${parts.map(encodeURIComponent).join('/')}`,
    kind: [what, type[extension] ?? extension.toUpperCase()].filter(Boolean).join(', '),
  };
}

/* ------------------------------------------------------------------------ */
/* Essays                                                                    */
/* ------------------------------------------------------------------------ */

const yamlString = (value) => JSON.stringify(String(value));

/**
 * An essay as a Markdown document: YAML front matter, the title, the excerpt
 * the page leads with, then the body.
 *
 * @param {ReturnType<typeof describePosts>[number]} post
 */
export function essayMarkdown(post) {
  const front = [
    '---',
    `title: ${yamlString(post.title)}`,
    post.excerpt && `description: ${yamlString(post.excerpt)}`,
    `author: ${yamlString(AUTHOR)}`,
    post.publishedAt && `date: ${yamlString(post.publishedAt)}`,
    post.updatedAt && `updated: ${yamlString(post.updatedAt)}`,
    post.category && `category: ${yamlString(post.category)}`,
    post.tags.length > 0 && `tags: [${post.tags.map(yamlString).join(', ')}]`,
    `canonical: ${yamlString(post.url)}`,
    post.image && `image: ${yamlString(post.image)}`,
    '---',
  ].filter(Boolean);
  const body = portableTextToMarkdown(post.body, { base: post.url, topLevel: 2 });
  return [...front, '', `# ${post.title}`, '', ...(post.excerpt ? [post.excerpt, ''] : []), body, ''].join('\n');
}

/* ------------------------------------------------------------------------ */
/* The two guides                                                            */
/* ------------------------------------------------------------------------ */

/**
 * dist/llms.txt.
 *
 * @param {{
 *   pages: ReturnType<typeof describePages>,
 *   posts: ReturnType<typeof describePosts>,
 *   manual: { access: any, contact: any, podcast: any, book: any, pressKit: any },
 *   transcripts?: ReturnType<typeof describeTranscripts>,
 * }} content
 */
export function buildLlmsTxt({ pages, posts, manual, transcripts = [] }) {
  const lines = [
    ...heading(pages),
    `This is the personal site of ${SITE_NAME} (@thechrisgrey). Each page below is listed with the summary it opens with. ` +
      `A longer version with every page's frequently asked questions, every essay in full and every episode's description ` +
      `is at ${SITE_URL}/llms-full.txt.`,
    '',
    ...agentAccessSection(manual.access),
    ...contactSection(manual.contact),
    '## Pages',
    '',
    ...pages.map((page) => listItem(page.title, page.url, page.path === '/' ? null : page.summary)),
    '',
  ];
  if (posts.length > 0) {
    lines.push(
      '## Essays',
      '',
      ...posts.map((post) =>
        listItem(post.title, post.url, [post.excerpt, `(Markdown: ${post.markdownUrl})`].filter(Boolean).join(' ')),
      ),
      '',
    );
  }
  lines.push(
    ...podcastSection(manual.podcast),
    ...transcriptSection(transcripts),
    ...bookSection(manual.book),
    ...pressKitSection(manual.pressKit),
    '## Optional',
    '',
    listItem(
      'Full text for language models',
      `${SITE_URL}/llms-full.txt`,
      'every page summary and FAQ answer, every essay and episode description',
    ),
    listItem('RSS feed', `${SITE_URL}/rss.xml`, 'new essays, with their full text'),
    listItem('Podcast RSS feed', manual.podcast.rss, 'The Vector Podcast'),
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
 * dist/llms-full.txt: the manual, one section per page with its summary, the
 * text version of its diagram (if it has one) and its FAQ answers, then every
 * essay in full, the episodes, the book and the press kit.
 *
 * @param {{
 *   pages: ReturnType<typeof describePages>,
 *   posts: ReturnType<typeof describePosts>,
 *   faqs: Map<string, { question: string, answer: string }[]>,
 *   manual: { access: any, contact: any, podcast: any, book: any, pressKit: any },
 *   diagrams?: Map<string, { heading: string, lines: string[] }>,
 *   transcripts?: ReturnType<typeof describeTranscripts>,
 * }} content
 */
export function buildLlmsFullTxt({ pages, posts, faqs, manual, diagrams = new Map(), transcripts = [] }) {
  const lines = [...heading(pages), ...agentAccessSection(manual.access), ...contactSection(manual.contact)];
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
      lines.push(`### ${post.title}`, '', `URL: ${post.url}`, `Markdown: ${post.markdownUrl}`);
      const facts = [post.publishedAt && `Published ${post.publishedAt.slice(0, 10)}`, post.category].filter(Boolean);
      if (facts.length > 0) lines.push(facts.join(' · '));
      lines.push('');
      if (post.excerpt) lines.push(post.excerpt, '');
      const body = portableTextToMarkdown(post.body, { base: post.url, topLevel: 4 });
      if (body) lines.push(body, '');
    }
  }
  lines.push(
    ...podcastSection(manual.podcast, { full: true }),
    ...transcriptSection(transcripts),
    ...bookSection(manual.book),
    ...pressKitSection(manual.pressKit),
  );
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

/**
 * Whether a prerendered essay names its Markdown copy in a
 * `<link rel="alternate" type="text/markdown">`, as BlogPost renders it.
 *
 * @param {string} html
 * @param {string} markdownUrl
 */
export function hasMarkdownAlternate(html, markdownUrl) {
  return [...html.matchAll(/<link\b[^>]*>/g)].some(([tag]) => {
    const attr = (name) => new RegExp(`\\s${name}="([^"]*)"`).exec(tag)?.[1];
    return attr('rel') === 'alternate' && attr('type') === 'text/markdown' && attr('href') === markdownUrl;
  });
}

/** The endpoint with one trailing slash, for comparing two spellings of a URL. */
const normalizeEndpoint = (url) => `${String(url).trim().replace(/\/+$/, '')}/`;

/**
 * Fail when the build's VITE_MCP_ENDPOINT (the deploy workflow sets it) is not
 * the endpoint agentAccess.ts advertises. Unset (a local build) passes.
 */
export function mcpEndpointMismatch(advertised, buildValue) {
  if (!buildValue) return null;
  return normalizeEndpoint(advertised) === normalizeEndpoint(buildValue)
    ? null
    : `src/data/agentAccess.ts advertises ${advertised} but the build's VITE_MCP_ENDPOINT is ${buildValue}`;
}

/* ------------------------------------------------------------------------ */
/* Build                                                                     */
/* ------------------------------------------------------------------------ */

/** The prerendered file of a route, as prerender.js writes it. */
function prerenderedFile(path) {
  return path === '/' ? join(DIST, 'index.html') : join(DIST, `${path.replace(/^\//, '')}.html`);
}

/** The transcripts the build published; a listed file missing from dist/ is fatal, as a dead link would be. */
function loadTranscripts() {
  if (!existsSync(TRANSCRIPTS_MANIFEST)) return [];
  const entries = JSON.parse(readFileSync(TRANSCRIPTS_MANIFEST, 'utf-8'));
  for (const { path } of entries) {
    if (!existsSync(join(DIST, ...path.split('/').filter(Boolean)))) {
      throw new Error(`${path} is listed but not in dist/: run node scripts/generate-podcast-transcripts.js --dist`);
    }
  }
  return describeTranscripts(entries);
}

/** Every file under a directory, as paths relative to it with forward slashes, sorted. */
function filesUnder(root) {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = join(dir, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(root, full).split(sep).join('/'));
    }
  };
  if (existsSync(root)) walk(root);
  return out.sort();
}

/**
 * The press kit as the build ships it. The README is left out: this list is
 * the kit's index, generated from the files themselves.
 */
function loadPressKit() {
  const files = filesUnder(join(DIST, 'press-kit'))
    .filter((path) => path !== 'README.txt' && !path.split('/').some((part) => part.startsWith('.')))
    .map(describePressKitFile);
  return { zipUrl: existsSync(join(DIST, 'press-kit.zip')) ? `${SITE_URL}/press-kit.zip` : null, files };
}

/**
 * The manual's sections from the modules the pages use: agentAccess.ts, the
 * contact intents, the podcast episodes and their anchors, SOCIAL_LINKS and the
 * Book JSON-LD, plus the press kit files.
 */
export function assembleManual({ agent, intents, episodes, episodeHref, links, book, pressKit }) {
  return {
    access: {
      endpoint: agent.MCP_ENDPOINT,
      transport: agent.MCP_TRANSPORT,
      anonymousLive: agent.MCP_ANONYMOUS_TOOL_CALLS_LIVE,
      tools: agent.MCP_TOOLS,
      sessionUrl: pageUrl(agent.MCP_SESSION.path),
      sessionMinutes: agent.MCP_SESSION.lifetimeMinutes,
      sessionHeader: agent.MCP_SESSION.header,
      requestsPerHourPerIp: agent.MCP_REQUESTS_PER_HOUR_PER_IP,
      askTool: agent.ASK_TOOL_NAME,
    },
    contact: {
      channels: agent.DIRECT_CHANNELS,
      intents,
      prefillUrl: pageUrl(agent.CONTACT_PREFILL.path),
      formAnchor: agent.CONTACT_PREFILL.anchor,
      limits: agent.CONTACT_PREFILL.limits,
      replyWindow: agent.CONTACT_REPLY_WINDOW,
      newsletterUrl: pageUrl(agent.NEWSLETTER_PATH),
      blueprintUrl: pageUrl(agent.BLUEPRINT_PATH),
      chatUrl: pageUrl(agent.CHAT_PATH),
      askTool: agent.ASK_TOOL_NAME,
      mcpActions: ['send_contact_message', 'subscribe_newsletter'].filter((name) =>
        agent.MCP_TOOLS.some((tool) => tool.name === name),
      ),
    },
    podcast: {
      pageUrl: pageUrl('/podcast'),
      spotify: links.podcastSpotify,
      apple: links.podcastApple,
      rss: links.podcastRSS,
      episodes: episodes.map((episode) => ({
        label: episode.episodeNumber ? `Episode ${episode.episodeNumber}: ${episode.title}` : episode.title,
        url: `${SITE_URL}${episodeHref(episode)}`,
        publishedAt: episode.publishedAt,
        duration: episode.duration,
        youtube: episode.links?.youtube ?? null,
        description: episode.description ?? '',
      })),
    },
    book: {
      title: book.name,
      url: pageUrl('/beyond-the-assessment'),
      description: book.description,
      publisher: book.publisher?.name ?? null,
      buyUrl: book.offers?.url ?? links.amazonBook,
    },
    pressKit,
  };
}

/** Page titles and summaries, and the manual's sources, from the TypeScript modules the pages use. */
async function loadSiteData() {
  // Vite is imported here, not at the top, so the test suite can import the
  // builders above without loading it.
  const { runnerImport } = await import('vite');
  const options = { configFile: false, logLevel: 'error' };
  const load = async (path) => (await runnerImport(join(REPO_ROOT, path), options)).module;
  const [routes, aeo, agent, intents, podcast, anchor, links, schemas, topology, pipeline] = await Promise.all([
    load('src/routes.ts'),
    load('src/data/aeoSummaries.ts'),
    load('src/data/agentAccess.ts'),
    load('src/data/contactIntents.ts'),
    load('src/data/podcastEpisodes.ts'),
    load('src/utils/episodeAnchor.ts'),
    load('src/constants/links.ts'),
    load('src/utils/schemas.ts'),
    load('src/data/infrastructureTopology.ts'),
    load('src/data/architectureNodes.ts'),
  ]);

  const titles = new Map([[routes.HOME_CONTEXT.path, routes.HOME_CONTEXT.context.pageTitle]]);
  for (const route of routes.ROUTES) titles.set(route.path, route.context.pageTitle);
  const diagrams = new Map([
    ['/aws', { heading: 'Infrastructure topology', lines: topologyLines(topology.clusters) }],
    [
      '/claude',
      { heading: 'SMEE chat pipeline', lines: pipelineLines(pipeline.pipelineNodes, pipeline.pipelineEdges) },
    ],
  ]);

  const manual = assembleManual({
    agent,
    intents: intents.CONTACT_INTENTS,
    episodes: podcast.PODCAST_EPISODES,
    episodeHref: anchor.episodeHref,
    links: links.SOCIAL_LINKS,
    book: schemas.buildBookSchema(),
    pressKit: loadPressKit(),
  });
  return { titles, summaries: aeo.AEO_SUMMARIES, manual, diagrams };
}

async function generate() {
  if (!existsSync(DIST)) throw new Error('dist/ not found: run the build first');
  const client = createBuildClient();
  const [{ titles, summaries, manual, diagrams }, rawPosts] = await Promise.all([
    loadSiteData(),
    client.fetch(LLMS_POSTS_QUERY),
  ]);

  const endpointError = mcpEndpointMismatch(manual.access.endpoint, process.env.VITE_MCP_ENDPOINT);
  if (endpointError) throw new Error(endpointError);

  const pages = describePages(STATIC_ROUTES, titles, summaries);
  const posts = describePosts(rawPosts);
  const transcripts = loadTranscripts();
  const faqs = new Map();
  for (const page of pages) {
    const file = prerenderedFile(page.path);
    if (existsSync(file)) faqs.set(page.path, faqFromHtml(readFileSync(file, 'utf-8')));
  }

  mkdirSync(join(DIST, 'blog'), { recursive: true });
  const missingAlternate = [];
  for (const post of posts) {
    writeFileSync(join(DIST, 'blog', `${post.slug}.md`), essayMarkdown(post), 'utf-8');
    const page = join(DIST, 'blog', `${post.slug}.html`);
    if (existsSync(page) && !hasMarkdownAlternate(readFileSync(page, 'utf-8'), post.markdownUrl)) {
      missingAlternate.push(post.slug);
    }
  }
  if (missingAlternate.length > 0) {
    throw new Error(
      `prerendered essays without <link rel="alternate" type="text/markdown"> to their Markdown copy: ${missingAlternate.join(', ')}`,
    );
  }

  writeFileSync(join(DIST, 'llms.txt'), buildLlmsTxt({ pages, posts, manual, transcripts }), 'utf-8');
  writeFileSync(
    join(DIST, 'llms-full.txt'),
    buildLlmsFullTxt({ pages, posts, faqs, manual, diagrams, transcripts }),
    'utf-8',
  );
  const faqCount = [...faqs.values()].reduce((n, entries) => n + entries.length, 0);
  console.log(
    `[llms] dist/llms.txt, dist/llms-full.txt and ${posts.length} dist/blog/*.md: ${pages.length} pages, ` +
      `${posts.length} essays, ${manual.podcast.episodes.length} episodes, ${transcripts.length} podcast transcripts, ` +
      `${manual.pressKit.files.length} press kit files, ${faqCount} FAQ answers from ${faqs.size} prerendered pages`,
  );
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) {
  generate().catch((err) => {
    console.error('[llms] generation failed:', err && err.message ? err.message : err);
    process.exit(1);
  });
}
