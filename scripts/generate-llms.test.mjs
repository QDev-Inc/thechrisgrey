import { describe, expect, it } from 'vitest';
import {
  buildLlmsFullTxt,
  buildLlmsTxt,
  describePages,
  describePosts,
  describeTranscripts,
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

  it('lists each transcript by episode in llms.txt, saying it is automatic and unproofread', () => {
    const text = buildLlmsTxt({ pages, posts: [], transcripts });
    const section = text.slice(text.indexOf('## Podcast transcripts'), text.indexOf('## Optional'));
    expect(section).toContain(`- [Episode 9: Service \\[Beyond\\]](${SITE}/podcast/transcripts/episode-9.txt)\n`);
    expect(section).toContain(
      `- [Season 2, Episode 1: A new season](${SITE}/podcast/transcripts/season-2-episode-1.txt)\n`,
    );
    expect(section).toMatch(/generated automatically .* not proofread/);
  });

  it('lists them in llms-full.txt too', () => {
    const text = buildLlmsFullTxt({ pages, posts: [], faqs: new Map(), transcripts });
    expect(text).toContain('## Podcast transcripts');
    expect(text).toContain(`(${SITE}/podcast/transcripts/episode-9.txt)`);
  });

  it('leaves the section out when there are none', () => {
    expect(buildLlmsTxt({ pages, posts: [] })).not.toContain('## Podcast transcripts');
    expect(buildLlmsFullTxt({ pages, posts: [], faqs: new Map() })).not.toContain('## Podcast transcripts');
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
