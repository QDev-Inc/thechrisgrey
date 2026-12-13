import { describe, it, expect } from 'vitest';
import { parseChangelogFeed } from './generate-claude-changelog.js';

const item = ({ title, link, date }) =>
  `<item><title>${title}</title><link>${link}</link><guid>${link}</guid><pubDate>${date}</pubDate></item>`;
const feed = (...items) =>
  `<?xml version="1.0"?><rss version="2.0"><channel><title>Claude changelog</title>${items.join('')}</channel></rss>`;

describe('parseChangelogFeed', () => {
  it('returns title, url and ISO date, newest first', () => {
    const xml = feed(
      item({ title: 'Older', link: 'https://claude.com/changelog/older', date: 'Wed, 09 Dec 2026 10:00:00 GMT' }),
      item({ title: 'Newer', link: 'https://claude.com/changelog/newer', date: 'Thu, 10 Dec 2026 18:47:29 GMT' }),
    );
    expect(parseChangelogFeed(xml)).toEqual([
      { title: 'Newer', url: 'https://claude.com/changelog/newer', publishedAt: '2026-12-10T18:47:29.000Z' },
      { title: 'Older', url: 'https://claude.com/changelog/older', publishedAt: '2026-12-09T10:00:00.000Z' },
    ]);
  });

  it('decodes entities and CDATA and strips markup from titles', () => {
    const xml = feed(
      item({
        title: 'Research &amp; Tools',
        link: 'https://claude.com/changelog/a',
        date: 'Thu, 10 Dec 2026 01:00:00 GMT',
      }),
      item({
        title: '<![CDATA[Code <b>review</b> &#39;v2&#39;]]>',
        link: 'https://claude.com/changelog/b',
        date: 'Thu, 10 Dec 2026 02:00:00 GMT',
      }),
    );
    expect(parseChangelogFeed(xml).map((i) => i.title)).toEqual(["Code review 'v2'", 'Research & Tools']);
  });

  it('drops entries that link anywhere but the Claude changelog over https', () => {
    const date = 'Thu, 10 Dec 2026 01:00:00 GMT';
    const xml = feed(
      item({ title: 'Other host', link: 'https://evil.example/changelog/x', date }),
      item({ title: 'Lookalike host', link: 'https://claude.com.evil.example/changelog/x', date }),
      item({ title: 'Script link', link: 'javascript:alert(1)', date }),
      item({ title: 'Plain http', link: 'http://claude.com/changelog/x', date }),
      item({ title: 'Other path', link: 'https://claude.com/pricing', date }),
      item({ title: 'Good', link: 'https://claude.com/changelog/good', date }),
    );
    expect(parseChangelogFeed(xml).map((i) => i.title)).toEqual(['Good']);
  });

  it('drops entries with no title or an unparseable date', () => {
    const xml = feed(
      item({ title: '', link: 'https://claude.com/changelog/a', date: 'Thu, 10 Dec 2026 01:00:00 GMT' }),
      item({ title: 'No date', link: 'https://claude.com/changelog/b', date: 'not a date' }),
    );
    expect(parseChangelogFeed(xml)).toEqual([]);
  });

  it('caps the number of entries and the title length', () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      item({
        title: `T${i} ${'x'.repeat(300)}`,
        link: `https://claude.com/changelog/${i}`,
        date: `Thu, 10 Dec 2026 01:00:${String(i).padStart(2, '0')} GMT`,
      }),
    );
    const out = parseChangelogFeed(feed(...many), { maxItems: 5 });
    expect(out).toHaveLength(5);
    expect(out.every((i) => i.title.length <= 160)).toBe(true);
  });

  it('returns an empty list for input that is not a feed', () => {
    expect(parseChangelogFeed('<html><body>Not found</body></html>')).toEqual([]);
    expect(parseChangelogFeed(undefined)).toEqual([]);
  });
});
