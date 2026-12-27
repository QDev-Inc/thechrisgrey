import { describe, expect, it } from 'vitest';
import {
  agentAccessSection,
  assembleManual,
  bookSection,
  buildLlmsFullTxt,
  pipelineLines,
  topologyLines,
  buildLlmsTxt,
  contactSection,
  describePages,
  describePosts,
  describePressKitFile,
  describeTranscripts,
  essayMarkdown,
  faqFromHtml,
  firstSentence,
  hasMarkdownAlternate,
  linkLabel,
  LLMS_POSTS_QUERY,
  mcpEndpointMismatch,
  pageUrl,
  podcastSection,
  pressKitSection,
} from './generate-llms.js';
import { BLOG_POSTS_FILTER, STATIC_ROUTES } from './generate-sitemap.js';
import { HOME_CONTEXT, ROUTES } from '../src/routes';
import { AEO_SUMMARIES } from '../src/data/aeoSummaries';
import * as agentAccess from '../src/data/agentAccess';
import { askToolName } from '../src/data/mcpEndpoint';
import { mcpToolsFor } from '../src/data/mcpTools';
import { CONTACT_FORM_ANCHOR, CONTACT_FORM_HREF, CONTACT_INTENTS } from '../src/data/contactIntents';
import { PODCAST_EPISODES } from '../src/data/podcastEpisodes';
import { episodeHref } from '../src/utils/episodeAnchor';
import { SOCIAL_LINKS } from '../src/constants/links';
import { buildBookSchema } from '../src/utils/schemas';

const SITE = 'https://thechrisgrey.com';

const titles = new Map([
  ['/', 'Home'],
  ['/about', 'Personal Biography'],
  ['/privacy', 'Privacy Policy'],
]);
const summaries = { '/': 'Christian Perez is a founder.', '/about': 'A former Green Beret.\nNow a founder.' };

const PRESS_KIT = {
  zipUrl: `${SITE}/press-kit.zip`,
  files: [describePressKitFile('headshots/Casual Headshot.png'), describePressKitFile('bios/bio-short.txt')],
};

/** What agentAccess.ts exports for either server, whichever the flag says is live. */
const server = (live) => ({
  MCP_ANONYMOUS_TOOL_CALLS_LIVE: live,
  MCP_TOOLS: mcpToolsFor(live),
  ASK_TOOL_NAME: askToolName(live),
});

/** The manual as the build assembles it, from the real modules. */
const realManual = (overrides = {}) =>
  assembleManual({
    agent: { ...agentAccess, ...overrides },
    intents: CONTACT_INTENTS,
    episodes: PODCAST_EPISODES,
    episodeHref,
    links: SOCIAL_LINKS,
    book: buildBookSchema(),
    pressKit: PRESS_KIT,
  });

const text = (lines) => lines.join('\n');

describe('describePages', () => {
  it('names each route from its page title and joins its summary onto one line', () => {
    expect(describePages(['/', '/about', '/privacy'], titles, summaries)).toEqual([
      { path: '/', url: `${SITE}/`, title: 'Home', summary: 'Christian Perez is a founder.' },
      {
        path: '/about',
        url: `${SITE}/about`,
        title: 'Personal Biography',
        summary: 'A former Green Beret. Now a founder.',
      },
      { path: '/privacy', url: `${SITE}/privacy`, title: 'Privacy Policy', summary: null },
    ]);
  });

  it('fails on a route with no page title rather than listing a nameless page', () => {
    expect(() => describePages(['/missing'], titles, summaries)).toThrow(/no page title for \/missing/);
  });

  it('resolves every indexable route from the real route table and summaries', () => {
    const real = new Map([[HOME_CONTEXT.path, HOME_CONTEXT.context.pageTitle]]);
    for (const route of ROUTES) real.set(route.path, route.context.pageTitle);
    const pages = describePages(STATIC_ROUTES, real, AEO_SUMMARIES);
    expect(pages.map((page) => page.path)).toEqual(STATIC_ROUTES);
    // Every content page opens with a direct-answer summary; only the policy page has none.
    expect(pages.filter((page) => !page.summary).map((page) => page.path)).toEqual(['/privacy']);
  });
});

describe('describePosts', () => {
  it('keeps posts with a slug and a title and links them and their Markdown copy under /blog', () => {
    const posts = describePosts([
      { title: 'On Selection', slug: 'on-selection', excerpt: 'What the  course\nteaches.', tags: ['A', null, ''] },
      { title: 'No slug', slug: null },
      { title: '  ', slug: 'blank-title' },
      { title: 'No excerpt', slug: 'no-excerpt' },
    ]);
    expect(posts.map(({ url, markdownUrl, title, excerpt }) => ({ url, markdownUrl, title, excerpt }))).toEqual([
      {
        url: `${SITE}/blog/on-selection`,
        markdownUrl: `${SITE}/blog/on-selection.md`,
        title: 'On Selection',
        excerpt: 'What the course teaches.',
      },
      { url: `${SITE}/blog/no-excerpt`, markdownUrl: `${SITE}/blog/no-excerpt.md`, title: 'No excerpt', excerpt: null },
    ]);
    expect(posts[0].tags).toEqual(['A']);
    expect(posts[1].body).toEqual([]);
  });

  it('refuses a slug that is not a safe file name', () => {
    expect(() => describePosts([{ title: 'Escape', slug: '../../index' }])).toThrow(/not a safe file name/);
  });

  it('reads the same post set as the sitemap, the crawl and the feed', () => {
    expect(LLMS_POSTS_QUERY.startsWith(BLOG_POSTS_FILTER)).toBe(true);
  });
});

describe('agentAccessSection', () => {
  it('says every tool call needs a session token while the server has no anonymous tiers', () => {
    const section = text(agentAccessSection(realManual(server(false)).access));
    expect(section).toContain(`- MCP server: ${agentAccess.MCP_ENDPOINT} (transport: streamable-http`);
    expect(section).toContain('`initialize`, `tools/list` and `ping` need no credentials.');
    expect(section).toContain(
      '- `tools/call` for `search_blog`, `get_blog_post`, `ask_alti` needs a session token. ' +
        `A person gets a session token, sent as \`Authorization: Bearer <token>\`, on ${SITE}/claude`,
    );
    expect(section).toContain('it lasts 30 minutes.');
    expect(section).toContain('60 requests per hour per IP address');
    expect(section).not.toContain('need no credentials: ');
    expect(section).not.toContain('ask_smee');
    expect(section.match(/Needs a session token\./g)).toHaveLength(3);
  });

  it('describes the open server when the one flag flips: its tools, no token, its own limits', () => {
    const section = text(agentAccessSection(realManual(server(true)).access));
    const names = mcpToolsFor(true).map((tool) => `\`${tool.name}\``);
    expect(section).toContain(`- Tool calls that need no credentials: ${names.join(', ')}.`);
    for (const name of names) expect(section).toContain(`  - ${name}: `);
    expect(section).toContain('- Tool calls also accept a session token.');
    expect(section).toContain('No token needed (120 calls per hour per IP address).');
    expect(section).toContain('A session token raises `ask_smee` to 60 calls per hour');
    expect(section).not.toContain('60 requests per hour');
    expect(section).not.toContain('Needs a session token.');
    expect(section).not.toContain('ask_alti');
  });

  it('offers the MCP actions under "Contact and actions" only when the server has them', () => {
    const actions = 'Over MCP, with no browser: `send_contact_message` and `subscribe_newsletter`.';
    expect(text(contactSection(realManual(server(true)).contact))).toContain(actions);
    expect(text(contactSection(realManual(server(false)).contact))).not.toContain('Over MCP, with no browser');
  });

  it('keeps a tool without an anonymous tier behind the token after the flip', () => {
    const tools = [
      { name: 'open_tool', summary: 'Open.', anonymousLimit: '5 calls per hour per IP address' },
      { name: 'gated_tool', summary: 'Gated.', anonymousLimit: null },
    ];
    const section = text(agentAccessSection({ ...realManual().access, anonymousLive: true, tools }));
    expect(section).toContain('- Tool calls that need no credentials: `open_tool`.');
    expect(section).toContain('- `tools/call` for `gated_tool` needs a session token.');
  });

  it('fails the build when there are no tools to list', () => {
    expect(() => agentAccessSection({ ...realManual().access, tools: [] })).toThrow(/no MCP tools/);
  });
});

describe('contactSection', () => {
  const section = text(contactSection(realManual().contact));

  it('gives the email addresses and phone number as plain links', () => {
    expect(section).toContain('- Email: [contact@thechrisgrey.com](mailto:contact@thechrisgrey.com)');
    expect(section).toContain('- Phone: [(615) 219-9425](tel:+16152199425)');
  });

  it('documents the prefill URL, its limits and the reply window', () => {
    expect(section).toContain(`The contact form is ${SITE}${CONTACT_FORM_HREF}.`);
    expect(section).toContain(
      `\`${SITE}/contact?intent=<intent>&subject=<subject>&message=<message>#${CONTACT_FORM_ANCHOR}\``,
    );
    expect(section).toContain('up to 200 characters and the message 10 to 5,000');
    expect(section).toContain('Replies come within 24-48 hours.');
    expect(section).toContain("browser's human-verification check");
  });

  it('gives an example link that fills the form in and opens at it', () => {
    const [, example] = section.match(/\(for example (\S+)\)\. /);
    const url = new URL(example);
    expect(url.origin + url.pathname).toBe(`${SITE}/contact`);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      intent: 'speaking',
      subject: 'Keynote request',
      message: 'Event, date and audience',
    });
    expect(url.hash).toBe(`#${CONTACT_FORM_ANCHOR}`);
    // Viewers that link bare URLs stop at trailing punctuation.
    expect(url.search).toMatch(/[a-z]$/);
  });

  it('lists every intent the /contact form accepts, and no other', () => {
    const listed = [...section.matchAll(/^- `([a-z]+)`: (.+)$/gm)].map((match) => ({
      value: match[1],
      label: match[2],
    }));
    expect(listed).toEqual(CONTACT_INTENTS.map(({ value, label }) => ({ value, label })));
  });

  it('describes the newsletter as double opt-in and points at the chat', () => {
    expect(section).toContain(`${SITE}/blog`);
    expect(section).toContain('confirmation email');
    expect(section).toContain(`${SITE}/chat`);
  });

  it('fails the build without intents, channels or the form anchor', () => {
    expect(() => contactSection({ ...realManual().contact, formAnchor: undefined })).toThrow(/no contact form anchor/);
    expect(() => contactSection({ ...realManual().contact, intents: [] })).toThrow(/no contact intents/);
    expect(() => contactSection({ ...realManual().contact, channels: [] })).toThrow(/no direct contact channels/);
  });
});

describe('podcastSection', () => {
  const podcast = realManual().podcast;

  it('lists every episode with its row on /podcast, date, length and YouTube link', () => {
    const section = text(podcastSection(podcast));
    expect(PODCAST_EPISODES.length).toBeGreaterThan(0);
    for (const episode of PODCAST_EPISODES) {
      expect(section).toContain(`](${SITE}${episodeHref(episode)}): ${episode.publishedAt}, ${episode.duration}.`);
      if (episode.links.youtube) expect(section).toContain(`Watch: ${episode.links.youtube}`);
    }
    expect(section).toContain(`[RSS](${SOCIAL_LINKS.podcastRSS})`);
  });

  it("gives each episode's full description in the full version", () => {
    const section = text(podcastSection(podcast, { full: true }));
    for (const episode of PODCAST_EPISODES) {
      expect(section).toContain(episode.description.replace(/\s+/g, ' ').trim());
    }
  });

  it('fails the build without episodes', () => {
    expect(() => podcastSection({ ...podcast, episodes: [] })).toThrow(/no podcast episodes/);
  });
});

describe('bookSection and pressKitSection', () => {
  it('links the book page and its Amazon listing', () => {
    const section = text(bookSection(realManual().book));
    expect(section).toContain(`- [Beyond the Assessment](${SITE}/beyond-the-assessment): `);
    expect(section).toContain(`Buy it on Amazon: ${SOCIAL_LINKS.amazonBook}`);
  });

  it('lists each press kit file by an encoded URL, and the archive', () => {
    const section = text(pressKitSection(PRESS_KIT));
    expect(section).toContain(
      `- [Casual Headshot](${SITE}/press-kit/headshots/Casual%20Headshot.png): headshot, PNG image`,
    );
    expect(section).toContain(`- [Bio Short](${SITE}/press-kit/bios/bio-short.txt): biography, plain text`);
    expect(section).toContain(`${SITE}/press-kit.zip`);
    expect(describePressKitFile('logos/@thechrisgrey.png').url).toBe(`${SITE}/press-kit/logos/%40thechrisgrey.png`);
  });

  it('fails the build with an empty press kit', () => {
    expect(() => pressKitSection({ zipUrl: null, files: [] })).toThrow(/no press kit files/);
  });
});

describe('buildLlmsTxt', () => {
  const pages = describePages(['/', '/about', '/privacy'], titles, summaries);
  const posts = describePosts([{ title: 'On [Selection]', slug: 'on-selection', excerpt: 'An essay.' }]);
  const manual = realManual();
  const llms = buildLlmsTxt({ pages, posts, manual });

  it('opens with an H1 and the home summary as a blockquote, as llmstxt.org specifies', () => {
    expect(llms.split('\n').slice(0, 3)).toEqual(['# Christian Perez', '', '> Christian Perez is a founder.']);
  });

  it('carries the manual sections in order, with Optional last', () => {
    const order = [
      '## Agent access',
      '## Contact and actions',
      '## Pages',
      '## Essays',
      '## Podcast episodes',
      '## Book',
      '## Press kit',
      '## Optional',
    ].map((heading) => llms.indexOf(`\n${heading}\n`));
    expect(order.every((index) => index > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('lists every page with its summary, and Home without repeating the blockquote', () => {
    expect(llms).toContain(`- [Home](${SITE}/)\n`);
    expect(llms).toContain(`- [Personal Biography](${SITE}/about): A former Green Beret. Now a founder.`);
    expect(llms).toContain(`- [Privacy Policy](${SITE}/privacy)\n`);
  });

  it('lists the essays with escaped link labels and their Markdown copies', () => {
    expect(llms).toContain(
      `## Essays\n\n- [On \\[Selection\\]](${SITE}/blog/on-selection): An essay. (Markdown: ${SITE}/blog/on-selection.md)`,
    );
  });

  it('points at the full version, the feeds and the sitemap', () => {
    expect(llms).toContain(`(${SITE}/llms-full.txt)`);
    expect(llms).toContain(`(${SITE}/rss.xml)`);
    expect(llms).toContain(`(${SOCIAL_LINKS.podcastRSS})`);
    expect(llms).toContain(`(${SITE}/sitemap.xml)`);
  });

  it('leaves the essays section out when there are none', () => {
    expect(buildLlmsTxt({ pages, posts: [], manual })).not.toContain('## Essays');
  });

  it('refuses to build without a home summary to open with', () => {
    expect(() => buildLlmsTxt({ pages: describePages(['/privacy'], titles, {}), posts: [], manual })).toThrow(
      /summary for \//,
    );
  });
});

describe('buildLlmsFullTxt', () => {
  const manual = realManual();
  const pages = describePages(['/', '/about'], titles, summaries);

  it("inlines each page's summary and FAQ answers", () => {
    const faqs = new Map([['/about', [{ question: 'Where did he serve?', answer: '1st Special Forces Group.' }]]]);
    const full = buildLlmsFullTxt({ pages, posts: [], faqs, manual });
    expect(full).toContain(
      `## Personal Biography\n\nURL: ${SITE}/about\n\nA former Green Beret. Now a founder.\n\n` +
        '### Frequently asked questions\n\n**Where did he serve?**\n\n1st Special Forces Group.\n',
    );
    expect(full).not.toContain('## Essays');
    expect(full).toContain('## Agent access');
    expect(full).toContain('## Contact and actions');
    expect(full).toContain('## Podcast episodes');
  });

  it('gives each essay in full, its headings nested under the essay title', () => {
    const posts = describePosts([
      {
        title: 'On Selection',
        slug: 'on-selection',
        excerpt: 'An essay.',
        publishedAt: '2026-01-15T12:00:00Z',
        category: 'Leadership',
        body: [
          { _type: 'block', style: 'h2', children: [{ _type: 'span', text: 'The course' }] },
          { _type: 'block', style: 'normal', children: [{ _type: 'span', text: 'It starts at dawn.' }] },
        ],
      },
    ]);
    const full = buildLlmsFullTxt({ pages, posts, faqs: new Map(), manual });
    expect(full).toContain(
      `### On Selection\n\nURL: ${SITE}/blog/on-selection\nMarkdown: ${SITE}/blog/on-selection.md\n` +
        'Published 2026-01-15 · Leadership\n\nAn essay.\n\n#### The course\n\nIt starts at dawn.\n',
    );
  });
});

describe('essayMarkdown', () => {
  const [post] = describePosts([
    {
      title: 'On "Selection"',
      slug: 'on-selection',
      excerpt: 'An essay.',
      publishedAt: '2026-01-15T12:00:00Z',
      _updatedAt: '2026-02-01T08:00:00Z',
      category: 'Leadership',
      tags: ['Army', 'Leadership'],
      image: 'https://cdn.sanity.io/images/x/y/cover.png',
      body: [
        { _type: 'block', style: 'h3', children: [{ _type: 'span', text: 'The course' }] },
        { _type: 'block', style: 'normal', children: [{ _type: 'span', text: 'It starts at dawn.' }] },
      ],
    },
  ]);
  const markdown = essayMarkdown(post);

  it('opens with YAML front matter naming the canonical page', () => {
    expect(markdown.split('\n').slice(0, 11)).toEqual([
      '---',
      'title: "On \\"Selection\\""',
      'description: "An essay."',
      'author: "Christian Perez"',
      'date: "2026-01-15T12:00:00Z"',
      'updated: "2026-02-01T08:00:00Z"',
      'category: "Leadership"',
      'tags: ["Army", "Leadership"]',
      `canonical: "${SITE}/blog/on-selection"`,
      'image: "https://cdn.sanity.io/images/x/y/cover.png"',
      '---',
    ]);
  });

  it('follows with the title, the excerpt and the body, its first heading level as h2', () => {
    expect(markdown).toContain('\n# On "Selection"\n\nAn essay.\n\n## The course\n\nIt starts at dawn.\n');
  });
});

describe('diagram text', () => {
  it("puts a page's diagram as text between its summary and its FAQ", () => {
    const pages = describePages(['/', '/about'], titles, summaries);
    const faqs = new Map([['/about', [{ question: 'Where did he serve?', answer: '1st Special Forces Group.' }]]]);
    const diagrams = new Map([['/about', { heading: 'Infrastructure topology', lines: ['- **Edge**'] }]]);
    const text = buildLlmsFullTxt({ pages, posts: [], faqs, manual: realManual(), diagrams });
    expect(text).toContain(
      'A former Green Beret. Now a founder.\n\n### Infrastructure topology\n\n- **Edge**\n\n### Frequently asked questions',
    );
  });

  it('lists each cluster, what it connects to and each service with its description', () => {
    const clusters = [
      {
        id: 'edge',
        label: 'CDN / Edge',
        connections: ['compute'],
        services: [{ name: 'Cloudflare Pages', type: 'Hosting', region: 'Global', description: 'Serves the site.' }],
      },
      { id: 'compute', label: 'Compute', connections: ['edge'], services: [] },
    ];
    expect(topologyLines(clusters)).toEqual([
      '- **CDN / Edge** (connects to Compute)',
      '  - Cloudflare Pages (Hosting, Global): Serves the site.',
      '- **Compute** (connects to CDN / Edge)',
    ]);
  });

  it('numbers each stage with its service, description, reasoning, configuration and next stage', () => {
    const nodes = [
      {
        id: 'a',
        label: 'User',
        sublabel: 'Input',
        service: 'React',
        description: 'Types a message.',
        reasoning: 'Validates early.',
        config: { 'Max Length': '4,000 characters' },
      },
      {
        id: 'b',
        label: 'Lambda',
        sublabel: 'Handler',
        service: 'AWS Lambda',
        description: 'Runs.',
        reasoning: 'Fast.',
        config: {},
      },
    ];
    expect(pipelineLines(nodes, [{ from: 'a', to: 'b', estimatedLatencyMs: '~1ms' }])).toEqual([
      '1. **User Input** (React): Types a message. Validates early. Configuration: Max Length: 4,000 characters. Next: Lambda Handler, ~1ms.',
      '2. **Lambda Handler** (AWS Lambda): Runs. Fast.',
    ]);
  });
});

describe('podcast transcripts', () => {
  const pages = describePages(['/', '/about'], titles, summaries);
  const transcripts = describeTranscripts([
    {
      id: 'yt-a',
      episodeNumber: 9,
      seasonNumber: 1,
      title: 'Service [Beyond]',
      path: '/podcast/transcripts/episode-9.txt',
    },
    {
      id: 'yt-b',
      episodeNumber: 1,
      seasonNumber: 2,
      title: 'A new season',
      path: '/podcast/transcripts/season-2-episode-1.txt',
    },
  ]);

  const manual = realManual();
  /** The transcript section of a guide, up to the next section. */
  const sectionOf = (text) => {
    const start = text.indexOf('## Podcast transcripts');
    return text.slice(start, text.indexOf('\n## ', start + 1) + 1);
  };

  it('lists each transcript by episode in llms.txt, saying it is automatic and unproofread', () => {
    const section = sectionOf(buildLlmsTxt({ pages, posts: [], manual, transcripts }));
    expect(section).toContain(`- [Episode 9: Service \\[Beyond\\]](${SITE}/podcast/transcripts/episode-9.txt)\n`);
    expect(section).toContain(
      `- [Season 2, Episode 1: A new season](${SITE}/podcast/transcripts/season-2-episode-1.txt)\n`,
    );
    expect(section).toMatch(/generated automatically .* not proofread/);
  });

  it('puts the transcripts right after the podcast episodes in both guides', () => {
    for (const text of [
      buildLlmsTxt({ pages, posts: [], manual, transcripts }),
      buildLlmsFullTxt({ pages, posts: [], faqs: new Map(), manual, transcripts }),
    ]) {
      const episodes = text.indexOf('## Podcast episodes');
      const list = text.indexOf('## Podcast transcripts');
      expect(episodes).toBeGreaterThan(-1);
      expect(list).toBeGreaterThan(episodes);
      expect(text.indexOf('\n## ', episodes + 1)).toBe(list - 1);
    }
  });

  it('lists them in llms-full.txt too', () => {
    const section = sectionOf(buildLlmsFullTxt({ pages, posts: [], faqs: new Map(), manual, transcripts }));
    expect(section).toContain(`(${SITE}/podcast/transcripts/episode-9.txt)`);
    expect(section).toContain(`(${SITE}/podcast/transcripts/season-2-episode-1.txt)`);
  });

  it('leaves the section out when there are none', () => {
    expect(buildLlmsTxt({ pages, posts: [], manual })).not.toContain('## Podcast transcripts');
    expect(buildLlmsFullTxt({ pages, posts: [], faqs: new Map(), manual })).not.toContain('## Podcast transcripts');
  });
});

describe('faqFromHtml', () => {
  const ld = (graph) => `<script type="application/ld+json">${JSON.stringify({ '@graph': graph })}</script>`;

  it('reads the FAQPage questions and answers from the page JSON-LD', () => {
    const html = ld([
      { '@type': 'Person', name: 'Christian Perez' },
      {
        '@type': 'FAQPage',
        mainEntity: [
          { '@type': 'Question', name: 'Q one?', acceptedAnswer: { '@type': 'Answer', text: 'A  one.' } },
          { '@type': 'Question', name: 'No answer?' },
        ],
      },
    ]);
    expect(faqFromHtml(html)).toEqual([{ question: 'Q one?', answer: 'A one.' }]);
  });

  it('returns nothing for a page without an FAQ or with unparsable JSON-LD', () => {
    expect(faqFromHtml(ld([{ '@type': 'Person' }]))).toEqual([]);
    expect(faqFromHtml('<script type="application/ld+json">{not json</script>')).toEqual([]);
  });
});

describe('hasMarkdownAlternate', () => {
  const url = `${SITE}/blog/on-selection.md`;

  it('finds the alternate link however its attributes are ordered', () => {
    expect(
      hasMarkdownAlternate(
        `<head><link rel="canonical" href="${SITE}/blog/on-selection"/>` +
          `<link rel="alternate" type="text/markdown" href="${url}" title="On Selection (Markdown)" data-page-head=""/></head>`,
        url,
      ),
    ).toBe(true);
    expect(
      hasMarkdownAlternate(`<link data-page-head="" href="${url}" type="text/markdown" rel="alternate">`, url),
    ).toBe(true);
  });

  it("does not accept another essay's copy or another type", () => {
    expect(hasMarkdownAlternate(`<link rel="alternate" type="text/markdown" href="${SITE}/blog/other.md">`, url)).toBe(
      false,
    );
    expect(hasMarkdownAlternate(`<link rel="alternate" type="application/rss+xml" href="${url}">`, url)).toBe(false);
  });
});

describe('mcpEndpointMismatch', () => {
  it('passes a local build without VITE_MCP_ENDPOINT and an equal value with or without a trailing slash', () => {
    expect(mcpEndpointMismatch(agentAccess.MCP_ENDPOINT, undefined)).toBeNull();
    expect(mcpEndpointMismatch(agentAccess.MCP_ENDPOINT, agentAccess.MCP_ENDPOINT.replace(/\/$/, ''))).toBeNull();
  });

  it('fails a build whose endpoint changed without agentAccess.ts', () => {
    expect(mcpEndpointMismatch(agentAccess.MCP_ENDPOINT, 'https://example.lambda-url.us-east-1.on.aws/')).toMatch(
      /agentAccess\.ts advertises/,
    );
  });
});

describe('helpers', () => {
  it('writes Home as the bare origin with a slash, like the sitemap', () => {
    expect(pageUrl('/')).toBe(`${SITE}/`);
    expect(pageUrl('/aws')).toBe(`${SITE}/aws`);
  });

  it('escapes brackets and backslashes in link labels', () => {
    expect(linkLabel('a [b] \\ c')).toBe('a \\[b\\] \\\\ c');
  });

  it('takes the first sentence, past abbreviations, cut at a word boundary', () => {
    expect(firstSentence('Dr. Sarah Mendoza explores AI. Then more.')).toBe('Dr. Sarah Mendoza explores AI.');
    expect(firstSentence('He met A. Leonard—U.S. Army veteran. Then more.')).toBe(
      'He met A. Leonard—U.S. Army veteran.',
    );
    expect(firstSentence('No full stop here')).toBe('No full stop here');
    expect(firstSentence('one two three four five.', 12)).toBe('one two…');
  });
});
