import { describe, it, expect } from 'vitest';
import {
  aeoViolations,
  blogListingLinkViolations,
  diagramTextViolations,
  emptyCodeBlockViolations,
  episodeRowId,
  headingInLinkViolations,
  homeChunkPreloadViolations,
  isBareShell,
  mainContent,
  notFoundPageViolations,
  notFoundShipViolations,
  podcastEpisodeViolations,
  prerenderChunkViolations,
  schemaImageFileViolations,
  schemaViolations,
  seoMetaViolations,
  transcriptLinkViolations,
} from './validate-prerender-seo.mjs';

// A minimal prerendered HTML fixture with a valid direct-answer summary,
// question-based H2/H3 with slug ids, and a visible FAQ section matching the
// JSON-LD. Used as the "passing" baseline; each test below mutates one piece.
const SUMMARY_45_WORDS =
  'Christian Perez is a former U.S. Army Special Forces Medic and Green Beret who served with 1st Special Forces Group. Today he is the Founder and CEO of Altivum Inc., host of The Vector Podcast, and author of Beyond the Assessment.';

const faqs = [
  {
    question: 'What is Christian Perez\u2019s military background?',
    answer: 'Christian Perez served as a Special Forces Medic (18D) with the U.S. Army, earning his Green Beret.',
  },
];

function fixture({
  summary = SUMMARY_45_WORDS,
  summaryAfterH2 = false,
  headingIdMissing = false,
  faqVisible = true,
} = {}) {
  const h2Id = headingIdMissing ? '' : ' id="who-is-christian-perez"';
  const summaryBlock = `<p data-aio-summary="">${summary}</p>`;
  const h2Block = `<h2${h2Id}>Who is Christian Perez?</h2>`;
  const order = summaryAfterH2 ? `${h2Block}${summaryBlock}` : `${summaryBlock}${h2Block}`;
  const faqSection = faqVisible
    ? `<section data-aio-faq=""><h2 id="frequently-asked-questions">Frequently Asked Questions</h2><ul><li><h3 id="what-is-christian-perezs-military-background">${faqs[0].question}</h3><p data-aio-answer="">${faqs[0].answer}</p></li></ul></section>`
    : '';
  const faqJsonLd = {
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: { '@type': 'Answer', text: f.answer },
    })),
  };
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [{ '@type': 'Person', '@id': 'https://thechrisgrey.com/#person', name: 'Christian Perez' }, faqJsonLd],
  };
  return `<html><head><script type="application/ld+json">${JSON.stringify(graph)}</script></head><body>${order}${faqSection}</body></html>`;
}

describe('aeoViolations', () => {
  it('returns no violations for a well-formed content route fixture', () => {
    expect(aeoViolations(fixture(), '/about')).toEqual([]);
  });

  it('returns no violations for non-content routes (e.g. /admin)', () => {
    expect(aeoViolations('<html></html>', '/admin')).toEqual([]);
  });

  it('does not require a direct-answer summary on /privacy (policy page)', () => {
    // /privacy is in HEADING_ID_ROUTES but not CONTENT_ROUTES, so the
    // VAL-AEO-001 summary check must not fire even with no summary present.
    const html = '<html><body><h2 id="introduction">Introduction</h2></body></html>';
    expect(aeoViolations(html, '/privacy')).toEqual([]);
  });

  it('flags an H2 without an id on /privacy (VAL-AEO-005)', () => {
    const html = '<html><body><h2>Introduction</h2></body></html>';
    const v = aeoViolations(html, '/privacy');
    expect(v.some((x) => x.includes('<h2> without an id'))).toBe(true);
  });

  it('flags an H3 with a non-slug id on /privacy (VAL-AEO-005)', () => {
    const html = '<html><body><h3 id="Information You Provide">Information You Provide</h3></body></html>';
    const v = aeoViolations(html, '/privacy');
    expect(v.some((x) => x.includes('not slug-form'))).toBe(true);
  });

  it('flags a missing [data-aio-summary] element (VAL-AEO-001)', () => {
    const html = fixture().replace(/data-aio-summary=""/, 'data-other=""');
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('missing [data-aio-summary]'))).toBe(true);
  });

  it('flags an empty summary text (VAL-AEO-001)', () => {
    const html = fixture({ summary: '   ' });
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('empty text'))).toBe(true);
  });

  it('flags a summary that is too short (VAL-AEO-001)', () => {
    const html = fixture({ summary: 'Christian Perez is the founder of Altivum.' });
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('words; expected 40-80'))).toBe(true);
  });

  it('flags a summary that appears after the first H2 (VAL-AEO-002)', () => {
    const html = fixture({ summaryAfterH2: true });
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('AFTER the first <h2>'))).toBe(true);
  });

  it('flags an H2 without an id (VAL-AEO-005)', () => {
    const html = fixture({ headingIdMissing: true });
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('<h2> without an id'))).toBe(true);
  });

  it('flags an H2 with a non-slug id (VAL-AEO-005)', () => {
    const html = fixture().replace('id="who-is-christian-perez"', 'id="Who Is Christian?"');
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('not slug-form'))).toBe(true);
  });

  it('flags a FAQPage JSON-LD with no visible [data-aio-faq] section (VAL-AEO-004)', () => {
    const html = fixture({ faqVisible: false });
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('no visible [data-aio-faq]'))).toBe(true);
  });

  it('flags a visible FAQ whose question text does not match the JSON-LD (VAL-AEO-004)', () => {
    const html = fixture().replace(faqs[0].question, 'A different question entirely?');
    const v = aeoViolations(html, '/about');
    expect(v.some((x) => x.includes('not visible in DOM'))).toBe(true);
  });
});

// Helper to build an HTML fixture with a given @graph array.
function graphFixture(graph) {
  const fullGraph = { '@context': 'https://schema.org', '@graph': graph };
  return `<html><head><script type="application/ld+json">${JSON.stringify(fullGraph)}</script></head><body></body></html>`;
}

const website = {
  '@type': 'WebSite',
  '@id': 'https://thechrisgrey.com/#website',
  url: 'https://thechrisgrey.com',
  name: 'Christian Perez - thechrisgrey',
};

const episodeNode = {
  '@type': 'PodcastEpisode',
  '@id': 'https://thechrisgrey.com/podcast#episode-1',
  name: 'Ep 1',
  datePublished: '2026-01-01',
  duration: 'PT40M',
  partOfSeries: { '@id': 'https://thechrisgrey.com/podcast#podcast' },
};

describe('schemaViolations', () => {
  it('returns no violations when all expected per-route types are present', () => {
    const html = graphFixture([
      { '@type': 'Person', '@id': 'https://thechrisgrey.com/#person', name: 'Christian Perez' },
      { '@type': 'Corporation', '@id': 'https://thechrisgrey.com/altivum/#organization', name: 'Altivum Inc.' },
      website,
      {
        '@type': 'CollectionPage',
        '@id': 'https://thechrisgrey.com/blog/#collectionpage',
        url: 'https://thechrisgrey.com/blog',
        name: 'Blog',
        hasPart: [
          {
            '@type': 'BlogPosting',
            '@id': 'https://thechrisgrey.com/blog/foo/#article',
            headline: 'Foo',
            url: 'https://thechrisgrey.com/blog/foo',
          },
        ],
      },
    ]);
    expect(schemaViolations(html, '/blog')).toEqual([]);
  });

  it('flags a missing CollectionPage on /blog (VAL-SD-004)', () => {
    const html = graphFixture([website]);
    const v = schemaViolations(html, '/blog');
    expect(v.some((x) => x.includes('"CollectionPage" missing'))).toBe(true);
  });

  it('flags a CollectionPage on /blog with no hasPart references (VAL-SD-004)', () => {
    const html = graphFixture([
      website,
      {
        '@type': 'CollectionPage',
        '@id': 'https://thechrisgrey.com/blog/#collectionpage',
        url: 'https://thechrisgrey.com/blog',
        name: 'Blog',
      },
    ]);
    const v = schemaViolations(html, '/blog');
    expect(v.some((x) => x.includes('missing hasPart'))).toBe(true);
  });

  it('flags a missing PodcastEpisode on /podcast (VAL-SD-005)', () => {
    const html = graphFixture([
      website,
      { '@type': 'PodcastSeries', name: 'The Vector Podcast', url: 'https://thechrisgrey.com/podcast' },
    ]);
    const v = schemaViolations(html, '/podcast');
    expect(v.some((x) => x.includes('"PodcastEpisode" missing'))).toBe(true);
  });

  it('passes /podcast when both PodcastSeries and PodcastEpisode are present', () => {
    const html = graphFixture([
      website,
      { '@type': 'PodcastSeries', name: 'The Vector Podcast', url: 'https://thechrisgrey.com/podcast' },
      episodeNode,
    ]);
    expect(schemaViolations(html, '/podcast')).toEqual([]);
  });

  it('flags a PodcastEpisode named by its YouTube URL instead of its /podcast anchor (VAL-SD-005)', () => {
    const html = graphFixture([
      website,
      { '@type': 'PodcastSeries', name: 'The Vector Podcast', url: 'https://thechrisgrey.com/podcast' },
      { ...episodeNode, '@id': 'https://www.youtube.com/watch?v=ndX9SkIY7Mc/#episode' },
    ]);
    const v = schemaViolations(html, '/podcast');
    expect(v.some((x) => x.includes('/podcast# anchor'))).toBe(true);
    expect(v.some((x) => x.includes('not a clean absolute https URL'))).toBe(true);
  });

  it('flags a relative or malformed @id anywhere in the graph', () => {
    const html = graphFixture([website, { '@type': 'Person', '@id': '/#person', worksFor: [{ '@id': 'not a url' }] }]);
    const v = schemaViolations(html, '/about');
    expect(v.filter((x) => x.includes('not a clean absolute https URL'))).toHaveLength(2);
  });

  it('flags a breadcrumb trail named after anything but its own page', () => {
    const trail = (id) => ({ '@type': 'BreadcrumbList', '@id': id, itemListElement: [] });
    const page = (id) => ({ '@type': 'WebPage', breadcrumb: { '@id': id } });
    const violations = (...nodes) =>
      schemaViolations(graphFixture(nodes), '/privacy').filter((x) => x.includes('breadcrumb trail'));
    const own = 'https://thechrisgrey.com/privacy/#breadcrumb';
    const shared = 'https://thechrisgrey.com/#breadcrumb';

    expect(violations(trail(own), page(own))).toEqual([]);
    expect(violations(trail(shared), page(shared))).toHaveLength(2);
    // A page node pointing at another trail than the one the page carries.
    expect(violations(trail(own), page(shared))).toEqual([expect.stringContaining('WebPage')]);
  });

  it('flags missing EducationalOccupationalCredential and FAQPage on /aws (VAL-SD-006, VAL-SD-007)', () => {
    const html = graphFixture([website]);
    const v = schemaViolations(html, '/aws');
    expect(v.some((x) => x.includes('"EducationalOccupationalCredential" missing'))).toBe(true);
    expect(v.some((x) => x.includes('"FAQPage" missing'))).toBe(true);
  });

  it('flags an EducationalOccupationalCredential on /aws missing the url field (VAL-SD-006)', () => {
    const html = graphFixture([
      website,
      {
        '@type': 'EducationalOccupationalCredential',
        name: 'AWS Community Builder',
        credentialCategory: 'Community Program Membership',
        recognizedBy: { '@type': 'Organization', name: 'Amazon Web Services' },
      },
      { '@type': 'FAQPage', mainEntity: [] },
    ]);
    const v = schemaViolations(html, '/aws');
    expect(v.some((x) => x.includes('missing url field'))).toBe(true);
  });

  it('passes /aws when the EducationalOccupationalCredential has a url (VAL-SD-006)', () => {
    const html = graphFixture([
      website,
      {
        '@type': 'EducationalOccupationalCredential',
        name: 'AWS Community Builder',
        credentialCategory: 'Community Program Membership',
        recognizedBy: { '@type': 'Organization', name: 'Amazon Web Services' },
        url: 'https://aws.amazon.com/developer/community/community-builders/',
      },
      { '@type': 'FAQPage', mainEntity: [] },
    ]);
    expect(schemaViolations(html, '/aws')).toEqual([]);
  });

  it('flags a missing FAQPage on /links (VAL-SD-007)', () => {
    const html = graphFixture([website]);
    const v = schemaViolations(html, '/links');
    expect(v.some((x) => x.includes('"FAQPage" missing'))).toBe(true);
  });

  it('flags a WebSite node that declares a SearchAction (VAL-SD-009)', () => {
    const html = graphFixture([
      {
        ...website,
        potentialAction: {
          '@type': 'SearchAction',
          target: { '@type': 'EntryPoint', urlTemplate: 'https://thechrisgrey.com/blog?q={search_term_string}' },
          'query-input': 'required name=search_term_string',
        },
      },
    ]);
    const v = schemaViolations(html, '/');
    expect(v.some((x) => x.includes('SearchAction'))).toBe(true);
  });

  it('returns no violations for routes with no per-route schema requirements', () => {
    const html = graphFixture([website]);
    expect(schemaViolations(html, '/about')).toEqual([]);
  });

  it('returns no violations when the JSON-LD block is missing (handled by the caller)', () => {
    expect(schemaViolations('<html></html>', '/aws')).toEqual([]);
  });
});

// --- seoMetaViolations tests (VAL-SEO-001/004/006/007/008/009/010/011) ---

// Helper: build a well-formed HTML fixture with all required SEO meta tags.
// Each test mutates one piece to assert the validator catches it.
function seoFixture({
  title = 'About | Christian Perez',
  description = 'A descriptive meta description that is long enough to pass the 70-160 character minimum threshold check.',
  h1 = 'About Christian Perez',
  skipH1 = false,
  ogTags = true,
  twitterTags = true,
  hreflang = false,
  robotsMeta = null, // null = no robots meta; 'noindex, nofollow' = noindex
  rssLink = true,
  htmlLang = 'en',
  ogLocale = 'en_US',
  images = [], // array of { alt, decorative }
} = {}) {
  const headParts = [`<title>${title}</title>`, `<meta name="description" content="${description}" />`];
  if (robotsMeta) {
    headParts.push(`<meta name="robots" content="${robotsMeta}" />`);
  }
  headParts.push(`<link rel="canonical" href="https://thechrisgrey.com/about" />`);
  if (rssLink) {
    headParts.push(
      `<link rel="alternate" type="application/rss+xml" title="Christian Perez - Blog" href="https://thechrisgrey.com/rss.xml" />`,
    );
  }
  if (hreflang) {
    headParts.push(`<link rel="alternate" hreflang="en-US" href="https://thechrisgrey.com/about" />`);
  }
  if (ogTags) {
    headParts.push(
      `<meta property="og:title" content="${title}" />`,
      `<meta property="og:description" content="${description}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:url" content="https://thechrisgrey.com/about" />`,
      `<meta property="og:image" content="https://thechrisgrey.com/og/about-poster.jpg" />`,
      `<meta property="og:image:alt" content="About page hero" />`,
      `<meta property="og:locale" content="${ogLocale}" />`,
    );
  }
  if (twitterTags) {
    headParts.push(
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${title}" />`,
      `<meta name="twitter:description" content="${description}" />`,
      `<meta name="twitter:image" content="https://thechrisgrey.com/og/about-poster.jpg" />`,
      `<meta name="twitter:creator" content="@thechrisgrey" />`,
      `<meta name="twitter:site" content="@thechrisgrey" />`,
    );
  }
  const bodyParts = [];
  if (!skipH1) {
    bodyParts.push(`<h1>${h1}</h1>`);
  }
  for (const img of images) {
    if (img.decorative) {
      bodyParts.push(`<img src="/test.jpg" alt="" role="presentation" />`);
    } else {
      bodyParts.push(`<img src="/test.jpg" alt="${img.alt}" />`);
    }
  }
  return `<html lang="${htmlLang}"><head>${headParts.join('')}</head><body>${bodyParts.join('')}</body></html>`;
}

describe('seoMetaViolations', () => {
  it('returns no violations for a well-formed fixture', () => {
    expect(seoMetaViolations(seoFixture(), '/about')).toEqual([]);
  });

  it('flags a missing <title> (VAL-SEO-006)', () => {
    const html = seoFixture({ title: '' }).replace(/<title><\/title>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('expected exactly 1 per-page <title>'))).toBe(true);
  });

  it('flags a <title> that does not end with "| Christian Perez" (VAL-SEO-006)', () => {
    const html = seoFixture({ title: 'About Page' });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('does not end with "| Christian Perez"'))).toBe(true);
  });

  it('flags a <title> over 70 chars (VAL-SEO-006)', () => {
    const longTitle = 'A'.repeat(60) + ' | Christian Perez';
    const html = seoFixture({ title: longTitle });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('chars; expected <= 70'))).toBe(true);
  });

  it('flags a missing <meta name="description"> (VAL-SEO-006)', () => {
    const html = seoFixture().replace(/<meta name="description"[^>]*>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('expected exactly 1 <meta name="description">'))).toBe(true);
  });

  it('flags a description under 70 chars (VAL-SEO-006)', () => {
    const html = seoFixture({ description: 'Short description.' });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('chars; expected 70-160'))).toBe(true);
  });

  it('flags a description over 160 chars (VAL-SEO-006)', () => {
    const longDesc = 'A'.repeat(161);
    const html = seoFixture({ description: longDesc });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('chars; expected 70-160'))).toBe(true);
  });

  it('flags a missing <h1> (VAL-SEO-006)', () => {
    const html = seoFixture({ skipH1: true });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('expected exactly 1 <h1>'))).toBe(true);
  });

  it('flags multiple <h1> tags (VAL-SEO-006)', () => {
    const html = seoFixture().replace('<h1>About Christian Perez</h1>', '<h1>First</h1><h1>Second</h1>');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('expected exactly 1 <h1>'))).toBe(true);
  });

  it('ignores the static shell title and validates only the per-page title (VAL-SEO-006)', () => {
    const html = seoFixture() + '<title>Christian Perez - thechrisgrey</title>';
    const v = seoMetaViolations(html, '/about');
    expect(v.filter((x) => x.includes('<title>'))).toEqual([]);
  });

  it('flags missing og:title (VAL-SEO-007)', () => {
    const html = seoFixture().replace(/<meta property="og:title"[^>]*>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing og:title'))).toBe(true);
  });

  it('flags missing twitter:card (VAL-SEO-008)', () => {
    const html = seoFixture().replace(/<meta name="twitter:card"[^>]*>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing twitter:card'))).toBe(true);
  });

  it('flags missing twitter:site (VAL-SEO-008)', () => {
    const html = seoFixture().replace(/<meta name="twitter:site"[^>]*>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing twitter:site'))).toBe(true);
  });

  it('flags wrong twitter:card value (VAL-SEO-008)', () => {
    const html = seoFixture().replace('content="summary_large_image"', 'content="summary"');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('expected "summary_large_image"'))).toBe(true);
  });

  it('flags hreflang tags on a single-language site (VAL-SEO-004)', () => {
    const html = seoFixture({ hreflang: true });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('hreflang link tag'))).toBe(true);
  });

  it('flags missing <html lang> attribute (VAL-SEO-004)', () => {
    const html = seoFixture({ htmlLang: null }).replace(/<html[^>]*>/, '<html>');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing lang attribute'))).toBe(true);
  });

  it('flags missing og:locale (VAL-SEO-004)', () => {
    const html = seoFixture().replace(/<meta property="og:locale"[^>]*>/, '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing og:locale'))).toBe(true);
  });

  it('flags a noindex robots meta on an indexable route (VAL-SEO-010)', () => {
    const html = seoFixture({ robotsMeta: 'noindex, nofollow' });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('indexable but carries robots noindex'))).toBe(true);
  });

  it('flags a missing RSS feed link on an indexable page (VAL-SEO-009)', () => {
    const html = seoFixture({ rssLink: false });
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing RSS'))).toBe(true);
  });

  it('flags an <img> missing alt attribute (VAL-SEO-011)', () => {
    const html = seoFixture({ images: [{ alt: null }] }).replace('alt="null"', '');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('missing alt attribute'))).toBe(true);
  });

  it('flags an <img> with empty alt but no decorative marker (VAL-SEO-011)', () => {
    const html = `<html lang="en"><head><title>About | Christian Perez</title><meta name="description" content="${'A'.repeat(80)}" /><link rel="canonical" href="https://thechrisgrey.com/about" /><link rel="alternate" type="application/rss+xml" title="X" href="https://thechrisgrey.com/rss.xml" /><meta property="og:title" content="X" /><meta property="og:description" content="X" /><meta property="og:type" content="website" /><meta property="og:url" content="X" /><meta property="og:image" content="X" /><meta property="og:image:alt" content="X" /><meta property="og:locale" content="en_US" /><meta name="twitter:card" content="summary_large_image" /><meta name="twitter:title" content="X" /><meta name="twitter:description" content="X" /><meta name="twitter:image" content="X" /><meta name="twitter:creator" content="@thechrisgrey" /><meta name="twitter:site" content="@thechrisgrey" /></head><body><h1>About</h1><img src="/test.jpg" alt="" /></body></html>`;
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('empty alt lacks'))).toBe(true);
  });

  it('does not flag an <img> with empty alt and role="presentation" (VAL-SEO-011)', () => {
    const html = seoFixture({ images: [{ alt: '', decorative: true }] });
    const v = seoMetaViolations(html, '/about');
    expect(v.filter((x) => x.includes('VAL-SEO-011'))).toEqual([]);
  });

  it('does not flag an <img> with non-empty alt (VAL-SEO-011)', () => {
    const html = seoFixture({ images: [{ alt: 'A descriptive alt' }] });
    const v = seoMetaViolations(html, '/about');
    expect(v.filter((x) => x.includes('VAL-SEO-011'))).toEqual([]);
  });

  it('flags og:type that is not "website" on a static route (VAL-SEO-007)', () => {
    const html = seoFixture().replace('content="website"', 'content="profile"');
    const v = seoMetaViolations(html, '/about');
    expect(v.some((x) => x.includes('og:type is "profile"'))).toBe(true);
  });

  /** seoFixture() (og:image: the /about card) with a JSON-LD graph of these nodes. */
  const withGraph = (...nodes) =>
    `${seoFixture()}<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': nodes })}</script>`;
  const personWith = (image) => ({
    '@type': 'Person',
    '@id': 'https://thechrisgrey.com/#person',
    name: 'Christian Perez',
    image,
  });
  const SITE_CARD = 'https://thechrisgrey.com/og/christian-perez-poster.jpg';
  const ABOUT_CARD = 'https://thechrisgrey.com/og/about-poster.jpg';

  it('flags a Person.image that is not the site card, even when it is the og:image (VAL-SD-010)', () => {
    const v = seoMetaViolations(withGraph(personWith(ABOUT_CARD)), '/about');
    expect(v.some((x) => x.includes('Person.image') && x.includes('VAL-SD-010'))).toBe(true);
  });

  it('accepts the site card as Person.image whatever the og:image is (VAL-SD-010)', () => {
    const v = seoMetaViolations(withGraph(personWith(SITE_CARD)), '/about');
    expect(v.filter((x) => x.includes('VAL-SD-010'))).toEqual([]);
  });

  it.each(['BlogPosting', 'PodcastSeries', 'WebPage', 'CollectionPage', 'ProfilePage'])(
    'holds a %s image to the og:image, and does not ask for one (VAL-SD-010)',
    (type) => {
      const matches = (node) =>
        seoMetaViolations(withGraph(personWith(SITE_CARD), node), '/about').filter((x) => x.includes('VAL-SD-010'));
      expect(matches({ '@type': type, image: SITE_CARD })).toEqual([expect.stringContaining(`${type}.image`)]);
      expect(matches({ '@type': type, image: ABOUT_CARD })).toEqual([]);
      expect(matches({ '@type': type })).toEqual([]);
    },
  );

  // The prerendered blog posts are part of the checked route set, and they are
  // the one route kind that is genuinely an article.
  it('accepts og:type="article" on a blog post route (VAL-SEO-007)', () => {
    const html = seoFixture().replace('content="website"', 'content="article"');
    const v = seoMetaViolations(html, '/blog/some-post');
    expect(v.filter((x) => x.includes('og:type'))).toEqual([]);
  });

  it('flags og:type="website" on a blog post route (VAL-SEO-007)', () => {
    const v = seoMetaViolations(seoFixture(), '/blog/some-post');
    expect(v.some((x) => x.includes('og:type is "website"') && x.includes('expected "article"'))).toBe(true);
  });

  // A blog post only renders a noindex robots meta from BlogPost's
  // "Article Not Found" path, so on a post URL it means a degraded snapshot.
  it('flags a robots noindex meta on a blog post route (VAL-SEO-010)', () => {
    const html = seoFixture({ robotsMeta: 'noindex, nofollow' }).replace('content="website"', 'content="article"');
    const v = seoMetaViolations(html, '/blog/some-post');
    expect(v.some((x) => x.includes('noindex') && x.includes('VAL-SEO-010'))).toBe(true);
  });

  // Sanity og:image URLs carry a query string, so the serialized attribute has
  // `&amp;` where the JSON-LD value (already JSON-parsed) has a bare `&`.
  // Comparing them raw reported every blog post as a mismatch.
  it('does not flag an og:image whose only difference is HTML entity encoding (VAL-SD-010)', () => {
    const imageUrl = 'https://cdn.sanity.io/images/k5950b3w/production/abc-1200x675.png?w=1200&h=630&q=85';
    const html = withGraph(personWith(SITE_CARD), { '@type': 'BlogPosting', image: imageUrl }).replace(
      `<meta property="og:image" content="${ABOUT_CARD}" />`,
      `<meta property="og:image" content="${imageUrl.replace(/&/g, '&amp;')}" />`,
    );
    const v = seoMetaViolations(html, '/blog/some-post');
    expect(v.filter((x) => x.includes('VAL-SD-010'))).toEqual([]);
  });
});

describe('schemaImageFileViolations', () => {
  const ld = (graph) =>
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })}</script>`;
  const shipped = new Set(['/og/the-vector-podcast-color.jpg', '/og/christian-perez-poster.jpg']);
  const exists = (rel) => shipped.has(rel);

  it('passes when every same-origin schema image is a shipped file', () => {
    const html = ld([
      { '@type': 'Person', image: 'https://thechrisgrey.com/og/christian-perez-poster.jpg' },
      { '@type': 'PodcastSeries', image: 'https://thechrisgrey.com/og/the-vector-podcast-color.jpg' },
    ]);
    expect(schemaImageFileViolations(html, exists)).toEqual([]);
  });

  it('flags a schema image that names a retired card', () => {
    const html = ld([{ '@type': 'PodcastSeries', image: 'https://thechrisgrey.com/og/podcast.png' }]);
    expect(schemaImageFileViolations(html, exists)).toEqual(['JSON-LD image /og/podcast.png does not exist in dist/']);
  });

  it('reads nested ImageObjects and arrays, and ignores other origins', () => {
    const html = ld([
      {
        '@type': 'Article',
        image: [{ '@type': 'ImageObject', url: 'https://thechrisgrey.com/og/gone.jpg' }, 'https://cdn.sanity.io/x.jpg'],
        publisher: { '@type': 'Organization', logo: 'https://altivum.ai/logo.png' },
      },
    ]);
    expect(schemaImageFileViolations(html, exists)).toEqual(['JSON-LD image /og/gone.jpg does not exist in dist/']);
  });
});

describe('prerenderChunkViolations', () => {
  const assets = ['index-Ab12.js', 'vendor-Cd34.js', 'renderStatic-TCxePQ5j.js', 'index-Ef56.css'];
  const head = (links) => `<!doctype html><html><head>${links}</head><body><div id="root"></div></body></html>`;

  it('passes pages that do not reference the prerender chunk', () => {
    const pages = [
      { file: 'dist/index.html', html: head('<link rel="modulepreload" href="/assets/vendor-Cd34.js">') },
      { file: 'dist/404.html', html: head('') },
    ];
    expect(prerenderChunkViolations(assets, pages)).toEqual([]);
  });

  it('reports every page that preloads it', () => {
    const preload = '<link rel="modulepreload" as="script" crossorigin="" href="/assets/renderStatic-TCxePQ5j.js">';
    const pages = [
      { file: 'dist/index.html', html: head(preload) },
      { file: 'dist/about.html', html: head('') },
      { file: 'dist/blog/post/index.html', html: head(preload) },
    ];
    expect(prerenderChunkViolations(assets, pages)).toEqual([
      'dist/index.html references the prerender-only chunk renderStatic-TCxePQ5j.js',
      'dist/blog/post/index.html references the prerender-only chunk renderStatic-TCxePQ5j.js',
    ]);
  });

  it('reports a script tag as well as a preload', () => {
    const pages = [
      { file: 'dist/index.html', html: head('<script type="module" src="/assets/renderStatic-TCxePQ5j.js"></script>') },
    ];
    expect(prerenderChunkViolations(assets, pages)).toHaveLength(1);
  });

  it('refuses to pass when it cannot find the prerender chunk', () => {
    expect(prerenderChunkViolations(['index-Ab12.js'], [{ file: 'dist/index.html', html: head('') }])).toEqual([
      expect.stringMatching(/no renderStatic chunk/),
    ]);
  });
});

describe('homeChunkPreloadViolations (always fatal)', () => {
  const assets = ['index-Ab12.js', 'Home-C_d-34xY.js', 'HomeHelper.css', 'About-Ef56.js'];
  const page = (links) =>
    `<!doctype html><html><head>${links}</head><body><div id="root"><h1>x</h1></div></body></html>`;

  it('passes a homepage that preloads the Home chunk, whatever the attribute order', () => {
    const asSaved = '<link rel="modulepreload" as="script" crossorigin="" href="/assets/Home-C_d-34xY.js">';
    const reordered = '<link href="/assets/Home-C_d-34xY.js" rel="modulepreload">';
    expect(homeChunkPreloadViolations(assets, page(asSaved))).toEqual([]);
    expect(homeChunkPreloadViolations(assets, page(reordered))).toEqual([]);
  });

  it('reports a homepage that preloads only the other chunks, or only prefetches Home', () => {
    const others = '<link rel="modulepreload" href="/assets/About-Ef56.js">';
    const prefetch = '<link rel="prefetch" href="/assets/Home-C_d-34xY.js">';
    for (const links of [others, prefetch, '']) {
      expect(homeChunkPreloadViolations(assets, page(links))).toEqual([
        'dist/index.html does not modulepreload the Home chunk (Home-C_d-34xY.js)',
      ]);
    }
  });

  it('refuses to pass when Home has no chunk of its own', () => {
    expect(homeChunkPreloadViolations(['index-Ab12.js'], page(''))).toEqual([
      expect.stringMatching(/no Home chunk in dist\/assets/),
    ]);
  });
});

describe('headingInLinkViolations (always fatal)', () => {
  it('passes a card whose link is its title, inside the heading', () => {
    const html =
      '<main><article class="group relative"><span>01</span><h3 id="phone"><a href="tel:+16152199425" class="stretched-link">Phone</a></h3><p>(615) 219-9425</p></article></main>';
    expect(headingInLinkViolations(html)).toEqual([]);
  });

  it('reports every heading level inside a link, with the link and the heading text', () => {
    const html =
      '<a href="/blog/the-imperative"><span>01</span><h3 id="the-imperative">The Imperative</h3><p>Excerpt</p></a>' +
      '<a href="https://quantumdev.io" target="_blank"><h2 id="qdev-inc">QDEV <em>INC</em></h2></a>' +
      '<A HREF="x"><H6>Shout</H6></A>';
    expect(headingInLinkViolations(html)).toEqual([
      '<h3> "The Imperative" is inside <a href="/blog/the-imperative">',
      '<h2> "QDEV INC" is inside <a href="https://quantumdev.io">',
      '<h6> "Shout" is inside <a href="x">',
    ]);
  });

  it('ignores headings after a link closes, and tags that only start with a or h', () => {
    const html =
      '<a href="/about">About</a><h2 id="x">After</h2><aside><abbr>X</abbr><header><h3 id="y">Header</h3></header></aside>';
    expect(headingInLinkViolations(html)).toEqual([]);
  });

  it('skips script, style and template contents', () => {
    const html =
      '<script type="application/ld+json">{"x":"<a href=\'/\'><h2>JSON</h2></a>"}</script><style>a h3{}</style><template><a href="/"><h3>T</h3></a></template>';
    expect(headingInLinkViolations(html)).toEqual([]);
  });
});

describe('blogListingLinkViolations', () => {
  const page = (main, outside = '') =>
    `<!doctype html><html><head></head><body><div id="root"><nav>${outside}</nav><main id="main-content">${main}</main></div></body></html>`;
  const card = (slug) => `<article><h3><a href="/blog/${slug}">Title</a></h3></article>`;

  it('passes when <main> links to every build-time post', () => {
    expect(blogListingLinkViolations(page(card('a') + card('b')), ['a', 'b'])).toEqual([]);
  });

  it('flags a listing that rendered no cards (a loading skeleton or an error state)', () => {
    const [violation] = blogListingLinkViolations(page('<div class="animate-pulse"></div>'), ['a', 'b']);
    expect(violation).toMatch(/^2 of 2 build-time posts have no card link in <main>: a, b$/);
  });

  it('does not count links outside <main>', () => {
    expect(blogListingLinkViolations(page(card('a'), card('b')), ['a', 'b'])).toEqual([
      '1 of 2 build-time posts have no card link in <main>: b',
    ]);
  });

  it('does not take a filtered or tag link for the post itself', () => {
    expect(
      blogListingLinkViolations(page('<a href="/blog/a?tag=x">x</a><a href="/blog/a/">y</a>'), ['a']),
    ).toHaveLength(1);
  });

  it('lists at most five missing slugs', () => {
    const slugs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    expect(blogListingLinkViolations(page(''), slugs)[0]).toMatch(/: a, b, c, d, e, \.\.\.$/);
  });

  it('flags a page without a <main> landmark', () => {
    expect(blogListingLinkViolations('<html><body></body></html>', ['a'])).toEqual([
      'no <main> landmark, so no post cards',
    ]);
  });

  it('asserts nothing when the build-time listing is empty', () => {
    expect(blogListingLinkViolations('<html></html>', [])).toEqual([]);
  });

  it('reads the content of the main landmark', () => {
    expect(mainContent(page('<p>x</p>'))).toBe('<p>x</p>');
    expect(mainContent('<div></div>')).toBeNull();
  });
});

describe('podcastEpisodeViolations', () => {
  const page = (main) =>
    `<!doctype html><html><head></head><body><div id="root"><main id="main-content">${main}</main></div></body></html>`;
  const episode = (n, overrides = {}) => ({
    title: `Episode ${n} & "friends"`,
    description: `What we talked about in episode ${n}, with Brittinie's notes.`,
    episodeNumber: n,
    seasonNumber: 1,
    links: { youtube: `https://www.youtube.com/watch?v=v${n}&t=1` },
    ...overrides,
  });
  // As React renders it: the panel closed (hidden), entities escaped.
  const row = (n, { panel = true } = {}) =>
    `<article id="episode-${n}" data-row-reveal="true"><div class="group relative"><h3 id="episode-${n}-title">Episode ${n} &amp; &quot;friends&quot;</h3><button aria-controls="episode-${n}-panel"></button></div>` +
    (panel
      ? `<div id="episode-${n}-panel" hidden=""><p>What we talked about in episode ${n}, with Brittinie&#x27;s notes.</p><a href="https://www.youtube.com/watch?v=v${n}&amp;t=1">YouTube</a></div>`
      : '') +
    '</article>';

  it('passes when every episode has its row, title, notes and YouTube link', () => {
    expect(podcastEpisodeViolations(page(row(2) + row(1)), [episode(2), episode(1)])).toEqual([]);
  });

  it('flags an episode whose row is not in the markup (a list sliced behind a button)', () => {
    expect(podcastEpisodeViolations(page(row(2)), [episode(2), episode(1)])).toEqual([
      'episode 1 has no row (<article id="episode-1">) in <main>',
    ]);
  });

  it('flags a row whose panel renders only when open', () => {
    expect(podcastEpisodeViolations(page(row(1, { panel: false })), [episode(1)])).toEqual([
      'episode 1 lacks its description, YouTube link in its row',
    ]);
  });

  it('does not let the notes elsewhere on the page stand in for the row', () => {
    const hero = `<h2>Episode 1</h2><p>${episode(1).description.replace("'", '&#x27;')}</p>`;
    expect(podcastEpisodeViolations(page(hero + row(1, { panel: false })), [episode(1)])).toHaveLength(1);
  });

  it('names a later season the way episodeAnchor.ts does', () => {
    expect(episodeRowId({ episodeNumber: 3, seasonNumber: 2 })).toBe('season-2-episode-3');
    expect(episodeRowId({ episodeNumber: 3, seasonNumber: 1 })).toBe('episode-3');
    expect(episodeRowId({ episodeNumber: null })).toBeNull();
  });

  it('flags a page without a <main> landmark, and asserts nothing without episodes', () => {
    expect(podcastEpisodeViolations('<html></html>', [episode(1)])).toEqual(['no <main> landmark, so no episode rows']);
    expect(podcastEpisodeViolations('<html></html>', [])).toEqual([]);
  });
});

describe('diagramTextViolations', () => {
  const page = (main) => `<html><body><main id="main-content">${main}</main></body></html>`;
  const texts = ['Serves the prerendered site & its assets.', "Edge-caches what's built."];

  it('passes when <main> carries every description, as React escapes it', () => {
    const html = page(
      '<details data-diagram-text="true"><summary>Read</summary><ul><li><span>Pages</span> (Hosting, Global): Serves the prerendered site &amp; its assets.</li>' +
        '<li><span>CDN</span><!-- --> (CDN, Global): Edge-caches what&#x27;s built.</li></ul></details>',
    );
    expect(diagramTextViolations(html, texts)).toEqual([]);
  });

  it('flags descriptions that are only in a script or not on the page at all', () => {
    const html = page(`<script type="application/json">${JSON.stringify(texts)}</script><p>Diagram</p>`);
    expect(diagramTextViolations(html, texts)).toEqual([
      expect.stringMatching(/^2 of 2 diagram descriptions are not in <main>: "Serves the prerendered/),
    ]);
  });

  it('flags a page without a <main> landmark, and asserts nothing without texts', () => {
    expect(diagramTextViolations('<html></html>', texts)).toEqual(['no <main> landmark, so no diagram text']);
    expect(diagramTextViolations('<html></html>', [])).toEqual([]);
  });
});

// --- dist/404.html (the prerendered NotFound page) ---

describe('emptyCodeBlockViolations (always fatal)', () => {
  // The frame as HighlightedCodeBlock renders it into the crawl's snapshot.
  const frame = (code, caption = '') =>
    `<div data-code-block="true" class="band-ink my-8 border border-ink/20">${caption}` +
    `<div class="overflow-x-auto"><pre class="w-max min-w-full p-4"><code>${code}</code></pre></div></div>`;
  const page = (main, after = '') =>
    `<!doctype html><html><body><div id="root"><main id="main-content"><article>${main}</article></main></div>${after}</body></html>`;

  it('passes plain and highlighted code blocks, and a page with none', () => {
    const highlighted =
      '<div data-code-block="true"><div class="overflow-x-auto"><pre class="shiki github-dark"><code>' +
      '<span class="line"><span style="color:#B392F0">kiro-cli</span><span style="color:#79B8FF"> --version</span></span>' +
      '</code></pre></div></div>';
    expect(
      emptyCodeBlockViolations(page(frame('curl -fsSL https://cli.kiro.dev/install | bash') + highlighted)),
    ).toEqual([]);
    expect(
      emptyCodeBlockViolations(page('<p>Prose with <code>inline</code> code and an empty <code></code>.</p>')),
    ).toEqual([]);
  });

  it('reports the frames whose <code> is empty, by their place on the page', () => {
    const caption = '<div class="label-mono"><span></span><span>bash</span></div>';
    const html = page(frame('', caption) + '<p>Then run it.</p>' + frame('kiro-cli') + frame(''));
    expect(emptyCodeBlockViolations(html)).toEqual(['2 of 3 code blocks have no source (block 1, 3 in page order)']);
  });

  it('counts whitespace, entities for whitespace and empty highlight spans as no source', () => {
    expect(emptyCodeBlockViolations(page(frame(' \n ')))).toHaveLength(1);
    expect(
      emptyCodeBlockViolations(page(frame('<span class="line"></span>\n<span class="line"> </span>'))),
    ).toHaveLength(1);
    expect(emptyCodeBlockViolations(page(frame('&lt;')))).toEqual([]);
  });

  it('reports a frame that holds no <code> at all', () => {
    expect(emptyCodeBlockViolations(page('<div data-code-block="true"><div></div></div>' + frame('ls')))).toEqual([
      '1 of 2 code blocks have no source (block 1 in page order)',
    ]);
  });

  it('skips the embedded post and other scripts', () => {
    const embedded =
      '<script type="application/json" id="__post-data" data-slug="x">{"body":"<div data-code-block=\\"true\\"><code></code></div>"}</script>';
    expect(emptyCodeBlockViolations(page(frame('ls'), embedded))).toEqual([]);
  });
});

describe('notFoundPageViolations', () => {
  const page = ({
    title = 'Page Not Found | Christian Perez',
    robots = 'noindex, nofollow',
    h1 = '<h1 class="type-display">Page Not Found</h1>',
    root = '<div id="root">',
  } = {}) =>
    '<!doctype html><html lang="en"><head>' +
    (title ? `<title>${title}</title>` : '') +
    (robots ? `<meta name="robots" content="${robots}">` : '') +
    `</head><body>${root}<main>${h1}</main></div></body></html>`;

  it('passes the NotFound page with its title, heading and noindex meta', () => {
    expect(notFoundPageViolations(page())).toEqual([]);
  });

  it('flags a missing title', () => {
    expect(notFoundPageViolations(page({ title: null })).join(' ')).toMatch(/<title>/);
  });

  it('flags a missing or indexable robots meta', () => {
    expect(notFoundPageViolations(page({ robots: null })).join(' ')).toMatch(/noindex/);
    expect(notFoundPageViolations(page({ robots: 'index, follow' })).join(' ')).toMatch(/noindex/);
  });

  it('flags a missing heading', () => {
    expect(notFoundPageViolations(page({ h1: '' })).join(' ')).toMatch(/<h1>/);
  });
});

describe('notFoundShipViolations (always fatal)', () => {
  const page = ({
    head = '<meta name="tcg-app-routes" content="^(?:/+|/admin/*)$"><script src="/theme-init.js"></script>',
    root = '<div id="root">',
    marked = true,
  } = {}) =>
    `<!doctype html><html lang="en"><head>${head}</head><body>${root}` +
    `<div${marked ? ' data-not-found-snapshot=""' : ''}><main><h1>Page Not Found</h1></main></div></div></body></html>`;

  it('passes a 404 snapshot theme-init.js can hide on paths the app routes', () => {
    expect(notFoundShipViolations(page())).toEqual([]);
  });

  it('flags markup marked for hydration', () => {
    const violations = notFoundShipViolations(
      page({ root: '<div id="root" data-ssr="hydrate" data-ssr-path="/404">' }),
    );
    expect(violations.join(' ')).toMatch(/createRoot/);
  });

  it('flags a snapshot that would show "Page Not Found" on /admin or a post published after the build', () => {
    expect(notFoundShipViolations(page({ head: '<script src="/theme-init.js"></script>' })).join(' ')).toMatch(
      /tcg-app-routes/,
    );
    expect(
      notFoundShipViolations(
        page({ head: '<script src="/theme-init.js"></script><meta name="tcg-app-routes" content="^/$">' }),
      ).join(' '),
    ).toMatch(/ahead of theme-init/);
    expect(notFoundShipViolations(page({ marked: false })).join(' ')).toMatch(/data-not-found-snapshot/);
  });
});

describe('isBareShell', () => {
  it('recognises the SPA shell, which a degraded crawl leaves as 404.html', () => {
    expect(isBareShell('<body>\n    <div id="root"></div>\n</body>')).toBe(true);
    expect(isBareShell('<body><div id="root"><main><h1>Page Not Found</h1></main></div></body>')).toBe(false);
  });
});

describe('transcriptLinkViolations (always fatal)', () => {
  const written = new Set(['/podcast/transcripts/episode-9.txt', '/podcast/transcripts/episode-8.txt']);
  const exists = (path) => written.has(path);
  const podcast = (hrefs) => ({
    file: 'dist/podcast.html',
    html: `<main>${hrefs.map((href) => `<a href="${href}">Transcript</a>`).join('')}</main>`,
  });

  it('passes when every listed and linked transcript was written', () => {
    expect(
      transcriptLinkViolations(
        [podcast(['/podcast/transcripts/episode-9.txt', '/podcast#episode-9'])],
        ['/podcast/transcripts/episode-9.txt', '/podcast/transcripts/episode-8.txt'],
        exists,
      ),
    ).toEqual([]);
  });

  it('reports a page that links a transcript with no file behind it', () => {
    expect(transcriptLinkViolations([podcast(['/podcast/transcripts/episode-10.txt'])], [], exists)).toEqual([
      'dist/podcast.html links /podcast/transcripts/episode-10.txt, which is not in dist/',
    ]);
  });

  it('reports a listed transcript that was not written, even when no prerendered row links it', () => {
    expect(transcriptLinkViolations([podcast([])], ['/podcast/transcripts/episode-1.txt'], exists)).toEqual([
      'listed transcript /podcast/transcripts/episode-1.txt was not written to dist/',
    ]);
  });
});
