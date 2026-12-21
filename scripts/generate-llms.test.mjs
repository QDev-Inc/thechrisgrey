import { describe, expect, it } from 'vitest';
import {
  buildLlmsFullTxt,
  pipelineLines,
  topologyLines,
  buildLlmsTxt,
  describePages,
  describePosts,
  faqFromHtml,
  linkLabel,
  LLMS_POSTS_QUERY,
  pageUrl,
} from './generate-llms.js';
import { BLOG_POSTS_FILTER, STATIC_ROUTES } from './generate-sitemap.js';
import { HOME_CONTEXT, ROUTES } from '../src/routes';
import { AEO_SUMMARIES } from '../src/data/aeoSummaries';

const SITE = 'https://thechrisgrey.com';

const titles = new Map([
  ['/', 'Home'],
  ['/about', 'Personal Biography'],
  ['/privacy', 'Privacy Policy'],
]);
const summaries = { '/': 'Christian Perez is a founder.', '/about': 'A former Green Beret.\nNow a founder.' };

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
  it('keeps posts with a slug and a title and links them under /blog', () => {
    expect(
      describePosts([
        { title: 'On Selection', slug: 'on-selection', excerpt: 'What the  course\nteaches.' },
        { title: 'No slug', slug: null },
        { title: '  ', slug: 'blank-title' },
        { title: 'No excerpt', slug: 'no-excerpt' },
      ]),
    ).toEqual([
      { url: `${SITE}/blog/on-selection`, title: 'On Selection', excerpt: 'What the course teaches.' },
      { url: `${SITE}/blog/no-excerpt`, title: 'No excerpt', excerpt: null },
    ]);
  });

  it('reads the same post set as the sitemap, the crawl and the feed', () => {
    expect(LLMS_POSTS_QUERY.startsWith(BLOG_POSTS_FILTER)).toBe(true);
  });
});

describe('buildLlmsTxt', () => {
  const pages = describePages(['/', '/about', '/privacy'], titles, summaries);
  const posts = describePosts([{ title: 'On [Selection]', slug: 'on-selection', excerpt: 'An essay.' }]);
  const text = buildLlmsTxt({ pages, posts });

  it('opens with an H1 and the home summary as a blockquote, as llmstxt.org specifies', () => {
    expect(text.split('\n').slice(0, 3)).toEqual(['# Christian Perez', '', '> Christian Perez is a founder.']);
  });

  it('lists every page with its summary, and Home without repeating the blockquote', () => {
    expect(text).toContain(`- [Home](${SITE}/)\n`);
    expect(text).toContain(`- [Personal Biography](${SITE}/about): A former Green Beret. Now a founder.`);
    expect(text).toContain(`- [Privacy Policy](${SITE}/privacy)\n`);
  });

  it('lists the essays with escaped link labels', () => {
    expect(text).toContain(`## Essays\n\n- [On \\[Selection\\]](${SITE}/blog/on-selection): An essay.`);
  });

  it('points at the full version, the feed and the sitemap', () => {
    expect(text).toContain(`(${SITE}/llms-full.txt)`);
    expect(text).toContain(`(${SITE}/rss.xml)`);
    expect(text).toContain(`(${SITE}/sitemap.xml)`);
  });

  it('leaves the essays section out when there are none', () => {
    expect(buildLlmsTxt({ pages, posts: [] })).not.toContain('## Essays');
  });

  it('refuses to build without a home summary to open with', () => {
    expect(() => buildLlmsTxt({ pages: describePages(['/privacy'], titles, {}), posts: [] })).toThrow(/summary for \//);
  });
});

describe('buildLlmsFullTxt', () => {
  it("inlines each page's summary and FAQ answers", () => {
    const pages = describePages(['/', '/about'], titles, summaries);
    const faqs = new Map([['/about', [{ question: 'Where did he serve?', answer: '1st Special Forces Group.' }]]]);
    const text = buildLlmsFullTxt({ pages, posts: [], faqs });
    expect(text).toContain(
      `## Personal Biography\n\nURL: ${SITE}/about\n\nA former Green Beret. Now a founder.\n\n` +
        '### Frequently asked questions\n\n**Where did he serve?**\n\n1st Special Forces Group.\n',
    );
    expect(text).not.toContain('## Essays');
  });

  it("puts a page's diagram as text between its summary and its FAQ", () => {
    const pages = describePages(['/', '/about'], titles, summaries);
    const faqs = new Map([['/about', [{ question: 'Where did he serve?', answer: '1st Special Forces Group.' }]]]);
    const diagrams = new Map([['/about', { heading: 'Infrastructure topology', lines: ['- **Edge**'] }]]);
    const text = buildLlmsFullTxt({ pages, posts: [], faqs, diagrams });
    expect(text).toContain(
      'A former Green Beret. Now a founder.\n\n### Infrastructure topology\n\n- **Edge**\n\n### Frequently asked questions',
    );
  });
});

describe('diagram text', () => {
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

describe('helpers', () => {
  it('writes Home as the bare origin with a slash, like the sitemap', () => {
    expect(pageUrl('/')).toBe(`${SITE}/`);
    expect(pageUrl('/aws')).toBe(`${SITE}/aws`);
  });

  it('escapes brackets and backslashes in link labels', () => {
    expect(linkLabel('a [b] \\ c')).toBe('a \\[b\\] \\\\ c');
  });
});
