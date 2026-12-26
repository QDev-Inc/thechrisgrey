import { describe, expect, it } from 'vitest';
import {
  absoluteHref,
  codeBlockSource,
  escapeMarkdown,
  headingShift,
  portableTextToHtml,
  portableTextToMarkdown,
} from './portable-text.js';

const BASE = 'https://thechrisgrey.com/blog/on-selection';

let key = 0;
const span = (text, marks = []) => ({ _type: 'span', _key: `s${key++}`, text, marks });
const block = (children, extra = {}) => ({
  _type: 'block',
  _key: `b${key++}`,
  style: 'normal',
  markDefs: [],
  children: typeof children === 'string' ? [span(children)] : children,
  ...extra,
});
const link = (_key, href) => ({ _type: 'link', _key, href });

const md = (blocks, options) => portableTextToMarkdown(blocks, { base: BASE, ...options });
const html = (blocks) => portableTextToHtml(blocks, { base: BASE });

describe('absoluteHref', () => {
  it('keeps the schemes the page links and writes site paths as absolute URLs', () => {
    expect(absoluteHref('https://example.com/a')).toBe('https://example.com/a');
    expect(absoluteHref('mailto:christian.perez@altivum.ai')).toBe('mailto:christian.perez@altivum.ai');
    expect(absoluteHref('tel:+16152199425')).toBe('tel:+16152199425');
    expect(absoluteHref('/blog/other', BASE)).toBe('https://thechrisgrey.com/blog/other');
    expect(absoluteHref('#part-two', BASE)).toBe(`${BASE}#part-two`);
  });

  it('drops what the page would not link', () => {
    expect(absoluteHref('javascript:alert(1)')).toBeNull();
    expect(absoluteHref('data:text/html,x')).toBeNull();
    expect(absoluteHref('//evil.example')).toBeNull();
    expect(absoluteHref('')).toBeNull();
    expect(absoluteHref(undefined)).toBeNull();
  });
});

describe('headingShift', () => {
  it('moves the first heading level present to h2', () => {
    expect(headingShift([block('a', { style: 'h3' }), block('b', { style: 'h4' })])).toBe(-1);
    expect(headingShift([block('a', { style: 'h2' })])).toBe(0);
    expect(headingShift([block('a')])).toBe(0);
  });
});

describe('portableTextToMarkdown', () => {
  it('renders paragraphs and headings, nesting a body that starts at h3 under the title', () => {
    expect(
      md([block('The course', { style: 'h3' }), block('It starts at dawn.'), block('Day one', { style: 'h4' })]),
    ).toBe('## The course\n\nIt starts at dawn.\n\n### Day one');
  });

  it('places the body under a deeper level when asked', () => {
    expect(md([block('The course', { style: 'h2' })], { topLevel: 4 })).toBe('#### The course');
  });

  it('nests marks and keeps edge whitespace outside the delimiters', () => {
    const marked = block([span('Plain '), span('bold ', ['strong']), span('both', ['strong', 'em']), span(' after')], {
      markDefs: [],
    });
    expect(md([marked])).toBe('Plain **bold *both*** after');
  });

  it('writes links with absolute URLs and keeps the text of a link it may not render', () => {
    const linked = block([span('See '), span('the post', ['l1']), span(' and '), span('this', ['l2'])], {
      markDefs: [link('l1', '/blog/other'), link('l2', 'javascript:alert(1)')],
    });
    expect(md([linked])).toBe('See [the post](https://thechrisgrey.com/blog/other) and this');
  });

  it('writes code spans without escaping their contents, and survives backticks', () => {
    expect(md([block([span('Run '), span('npm run *build*', ['code'])])])).toBe('Run `npm run *build*`');
    expect(md([block([span('a`b', ['code'])])])).toBe('``a`b``');
  });

  it('escapes prose that would read as Markdown', () => {
    expect(escapeMarkdown('a *star* [link] <tag> snake_case _lead')).toBe(
      'a \\*star\\* \\[link\\] \\<tag> snake_case \\_lead',
    );
    expect(md([block('# not a heading')])).toBe('\\# not a heading');
    expect(md([block('1. not a list')])).toBe('1\\. not a list');
  });

  it('renders nested bullet and numbered lists', () => {
    const items = [
      block('First', { listItem: 'number', level: 1 }),
      block('Inner', { listItem: 'bullet', level: 2 }),
      block('Second', { listItem: 'number', level: 1 }),
    ];
    expect(md(items)).toBe('1. First\n   - Inner\n2. Second');
  });

  it('renders blockquotes, line breaks, images, code blocks and the custom types', () => {
    const out = md([
      block('Quoted', { style: 'blockquote' }),
      block('line one\nline two'),
      { _type: 'image', _key: 'i', alt: 'A chart', caption: 'Figure 1', asset: { url: 'https://cdn.sanity.io/i.png' } },
      { _type: 'codeBlock', _key: 'c', filename: 'run.py', code: { code: 'print("```")\n', language: 'python' } },
      { _type: 'callout', _key: 'k', type: 'warning', text: 'Mind the gap.' },
      { _type: 'youtube', _key: 'y', url: 'https://www.youtube.com/watch?v=abc', caption: 'The talk' },
      { _type: 'divider', _key: 'd', style: 'line' },
      { _type: 'divider', _key: 'e', style: 'space' },
      { _type: 'pullQuote', _key: 'p', quote: 'Make it exist.', attribution: 'Christian' },
      { _type: 'bookReference', _key: 'r', title: 'Team of Teams', author: 'McChrystal', link: 'https://a.co/x' },
      { _type: 'somethingNew', _key: 'n' },
    ]);
    expect(out).toBe(
      [
        '> Quoted',
        'line one\\\nline two',
        '![A chart](https://cdn.sanity.io/i.png)\n\n*Figure 1*',
        '`run.py`\n\n````python\nprint("```")\n````',
        '> **Warning:** Mind the gap.',
        '[Video: The talk](https://www.youtube.com/watch?v=abc)',
        '---',
        '> “Make it exist.”\n>\n> — Christian',
        '**Recommended reading:** [Team of Teams](https://a.co/x) by McChrystal',
      ].join('\n\n'),
    );
  });

  it('writes a fence for a code block stored flat, as for one stored nested', () => {
    const nested = { _type: 'codeBlock', _key: 'n', code: { _type: 'code', code: 'x = 1\n', language: 'python' } };
    const flat = { _type: 'codeBlock', _key: 'f', code: 'kiro-cli --version', language: 'bash' };
    const named = { _type: 'codeBlock', _key: 'm', code: { _type: 'code', code: 'ls', filename: 'run.sh' } };
    expect(md([nested, flat, named])).toBe(
      ['```python\nx = 1\n```', '```bash\nkiro-cli --version\n```', '`run.sh`\n\n```\nls\n```'].join('\n\n'),
    );
  });

  it('leaves out a code block that stores no source', () => {
    expect(
      md([
        { _type: 'codeBlock', _key: 'e' },
        { _type: 'codeBlock', _key: 'w', code: '  \n' },
      ]),
    ).toBe('');
  });

  it('returns nothing for a missing body', () => {
    expect(portableTextToMarkdown(undefined)).toBe('');
  });
});

describe('codeBlockSource', () => {
  // Keep these cases in step with the same block in src/sanity/PortableTextComponents.test.tsx:
  // the two readers must agree on every stored shape.
  it('reads the nested shape the Studio stores', () => {
    const block = {
      _type: 'codeBlock',
      _key: 'a',
      code: { _type: 'code', code: 'print("hi")', language: 'python', filename: 'hello.py' },
    };
    expect(codeBlockSource(block)).toEqual({ code: 'print("hi")', language: 'python', filename: 'hello.py' });
  });

  it('reads the flat shape, with the source and language on the block itself', () => {
    const block = { _type: 'codeBlock', _key: 'b', code: 'kiro-cli --version', language: 'bash' };
    expect(codeBlockSource(block)).toEqual({ code: 'kiro-cli --version', language: 'bash', filename: undefined });
  });

  it('takes the block’s own filename ahead of the nested one, in either shape', () => {
    expect(
      codeBlockSource({
        _type: 'codeBlock',
        _key: 'c',
        filename: 'run.sh',
        code: { _type: 'code', code: 'ls', filename: 'other.sh' },
      }).filename,
    ).toBe('run.sh');
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'd', filename: 'run.sh', code: 'ls' }).filename).toBe('run.sh');
  });

  it('gives an empty source, never a throw, for a block that stores none', () => {
    const empty = { code: '', language: undefined, filename: undefined };
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'e' })).toEqual(empty);
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'f', code: null })).toEqual(empty);
    expect(codeBlockSource({ _type: 'codeBlock', _key: 'g', code: { _type: 'code' } })).toEqual(empty);
  });
});

describe('portableTextToHtml', () => {
  it('escapes text and renders marks, links and headings', () => {
    const out = html([
      block('Part <one>', { style: 'h3' }),
      block([span('Read '), span('this & that', ['strong', 'l1'])], { markDefs: [link('l1', '/blog/x')] }),
    ]);
    expect(out).toBe(
      '<h2>Part &lt;one&gt;</h2>\n<p>Read <strong><a href="https://thechrisgrey.com/blog/x">this &amp; that</a></strong></p>',
    );
  });

  it('nests lists and changes list type at the same level', () => {
    const out = html([
      block('a', { listItem: 'bullet', level: 1 }),
      block('b', { listItem: 'bullet', level: 2 }),
      block('c', { listItem: 'bullet', level: 1 }),
      block('d', { listItem: 'number', level: 1 }),
    ]);
    expect(out).toBe('<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul><ol><li>d</li></ol>');
  });

  it('renders images and code blocks, dropping unsafe hrefs', () => {
    const out = html([
      { _type: 'image', _key: 'i', alt: 'A "chart"', asset: { url: 'https://cdn.sanity.io/i.png' } },
      { _type: 'codeBlock', _key: 'c', code: { code: '<b>&</b>', language: 'html' } },
      { _type: 'youtube', _key: 'y', url: 'javascript:alert(1)' },
    ]);
    expect(out).toBe(
      '<figure><img src="https://cdn.sanity.io/i.png" alt="A &quot;chart&quot;"></figure>\n' +
        '<pre><code class="language-html">&lt;b&gt;&amp;&lt;/b&gt;</code></pre>',
    );
  });

  it('renders a code block stored flat, as one stored nested', () => {
    const out = html([
      { _type: 'codeBlock', _key: 'f', code: 'echo "a" > b\n', language: 'bash' },
      { _type: 'codeBlock', _key: 'n', code: { _type: 'code', code: 'ls', filename: 'run.sh' } },
      { _type: 'codeBlock', _key: 'e' },
    ]);
    expect(out).toBe(
      '<pre><code class="language-bash">echo &quot;a&quot; &gt; b</code></pre>\n' +
        '<p><code>run.sh</code></p><pre><code>ls</code></pre>',
    );
  });
});
