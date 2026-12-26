/**
 * Portable Text to Markdown and to HTML, for the build's text exports of the
 * essays: the Markdown alternates and llms-full.txt (scripts/generate-llms.js)
 * and the RSS feed's <content:encoded> (scripts/generate-rss.js).
 *
 * It renders what the site renders (src/sanity/PortableTextComponents.tsx):
 * paragraphs, headings, blockquotes, bullet and numbered lists, the strong,
 * em, underline, strike-through and code decorators, link annotations, and the
 * image, codeBlock, callout, youtube, divider, pullQuote and bookReference
 * types. A type it does not know is left out, as the page leaves it out.
 *
 * Two rules follow the page:
 *   - an authored href becomes a link only under the scheme allowlist of
 *     src/sanity/href.ts (http, https, mailto, tel, or a path on this site);
 *     anything else keeps its text and loses the link. Paths on this site are
 *     written as absolute URLs, since the output is read away from the page.
 *   - the body's first heading level is the document's second level (the
 *     title is the first), and deeper headings keep their relative depth, so a
 *     post whose body starts at h3 still nests under its title.
 *
 * No dependency: the block set is small and fixed, and a build step should
 * not take a runtime package to walk it.
 */

const SITE_ORIGIN = 'https://thechrisgrey.com';
const ALLOWED_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

/** Decorators this module renders. A mark it does not know keeps its text and loses the mark. */
const DECORATORS = new Set(['strong', 'em', 'underline', 'strike-through', 'code']);

const CALLOUT_LABELS = { note: 'Note', tip: 'Tip', warning: 'Warning', important: 'Important' };

/**
 * An authored href as an absolute URL, or null when the page would not render
 * it as a link. Relative hrefs (`/blog/x`, `?series=y`, `#part`) resolve
 * against `base`, the page the text came from.
 *
 * @param {unknown} href
 * @param {string} [base]
 * @returns {string | null}
 */
export function absoluteHref(href, base = `${SITE_ORIGIN}/`) {
  if (typeof href !== 'string' || !href.trim()) return null;
  const value = href.trim();
  // Protocol-relative (`//host`) is never an in-app path on the page either.
  if (value.startsWith('//')) return null;
  try {
    const url = new URL(value, base);
    return ALLOWED_SCHEMES.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

const nonEmptyString = (value) => (typeof value === 'string' && value ? value : undefined);

/**
 * The source, language and filename of a codeBlock. The dataset holds two
 * shapes: the Studio's, with the source nested (`code.code`, `code.language`),
 * and a flat one written by an import, with the source and language on the
 * block itself (`code` is the string). Reading only the nested one left every
 * code block of a flat-shaped essay out of its Markdown, the feed and
 * llms-full.txt. This is the build scripts' copy of `codeBlockSource` in
 * src/sanity/PortableTextComponents.tsx (scripts cannot import TypeScript): the
 * two must behave alike, and each side tests both shapes.
 *
 * @param {any} block
 * @returns {{ code: string, language: string | undefined, filename: string | undefined }}
 */
export function codeBlockSource(block) {
  const stored = block?.code;
  const nested = typeof stored === 'object' && stored !== null ? stored : undefined;
  return {
    code: nonEmptyString(nested ? nested.code : stored) ?? '',
    language: nonEmptyString(nested?.language) ?? nonEmptyString(block?.language),
    filename: nonEmptyString(block?.filename) ?? nonEmptyString(nested?.filename),
  };
}

/**
 * How far the body's headings move so the first level present lands on h2.
 *
 * @param {readonly any[]} blocks
 */
export function headingShift(blocks) {
  const levels = [];
  for (const block of blocks ?? []) {
    const match = block?._type === 'block' ? /^h([1-6])$/.exec(block.style ?? '') : null;
    if (match) levels.push(Number(match[1]));
  }
  return levels.length > 0 ? 2 - Math.min(...levels) : 0;
}

const clampLevel = (level) => Math.min(6, Math.max(1, level));

/* ------------------------------------------------------------------------ */
/* Inline content                                                            */
/* ------------------------------------------------------------------------ */

const sameMarks = (a, b) => a.length === b.length && a.every((mark) => b.includes(mark));

/**
 * A block's spans as `{ text, marks }` runs, with the marks this module can
 * render (known decorators, links with an allowed href), whitespace-only runs
 * taking only the marks their neighbours share (so no delimiter ever wraps
 * nothing), and neighbours with the same marks merged.
 */
function inlineRuns(block, base) {
  const links = new Map();
  for (const def of block?.markDefs ?? []) {
    if (def?._type === 'link' && typeof def._key === 'string') {
      const href = absoluteHref(def.href, base);
      if (href) links.set(def._key, href);
    }
  }
  const runs = [];
  for (const child of block?.children ?? []) {
    if (child?._type !== 'span' || typeof child.text !== 'string' || child.text === '') continue;
    const marks = (Array.isArray(child.marks) ? child.marks : []).filter(
      (mark, index, all) => (DECORATORS.has(mark) || links.has(mark)) && all.indexOf(mark) === index,
    );
    runs.push({ text: child.text, marks });
  }
  runs.forEach((run, index) => {
    if (run.text.trim() !== '') return;
    const before = runs[index - 1]?.marks ?? [];
    const after = runs[index + 1]?.marks ?? [];
    run.marks = run.marks.filter((mark) => before.includes(mark) && after.includes(mark));
  });
  const merged = [];
  for (const run of runs) {
    const last = merged[merged.length - 1];
    if (last && sameMarks(last.marks, run.marks)) last.text += run.text;
    else merged.push({ text: run.text, marks: [...run.marks] });
  }
  return { runs: merged, links };
}

/** How many runs from `index` on carry `mark`: the longest-running mark opens outermost. */
function runLength(runs, index, mark) {
  let length = 0;
  while (index + length < runs.length && runs[index + length].marks.includes(mark)) length += 1;
  return length;
}

/**
 * Render a block's inline content. Marks nest properly: a mark that ends
 * before an enclosing one closes and reopens it as needed, and whitespace at
 * the edges of a marked run sits outside its delimiters (Markdown does not
 * read `** bold**` as bold). `code` is always innermost and wraps its text in
 * one go, because nothing inside a code span is markup.
 *
 * @param {any} block
 * @param {{ open: (mark: string, links: Map<string, string>) => string,
 *           close: (mark: string, links: Map<string, string>) => string,
 *           text: (text: string) => string, code: (text: string) => string }} format
 * @param {string} base
 */
function renderInline(block, format, base) {
  const { runs, links } = inlineRuns(block, base);
  const stack = [];
  let out = '';
  let held = '';
  runs.forEach((run, index) => {
    const marks = run.marks.filter((mark) => mark !== 'code');
    let keep = 0;
    while (keep < stack.length && marks.includes(stack[keep])) keep += 1;
    while (stack.length > keep) out += format.close(stack.pop(), links);
    out += held;
    const lead = /^\s*/.exec(run.text)[0];
    const body = run.text.slice(lead.length);
    const trail = /\s*$/.exec(body)[0];
    const core = body.slice(0, body.length - trail.length);
    out += lead;
    const opening = marks
      .filter((mark) => !stack.includes(mark))
      .sort((a, b) => runLength(runs, index, b) - runLength(runs, index, a));
    for (const mark of opening) {
      out += format.open(mark, links);
      stack.push(mark);
    }
    out += run.marks.includes('code') ? format.code(core) : format.text(core);
    held = trail;
  });
  while (stack.length > 0) out += format.close(stack.pop(), links);
  return (out + held).trim();
}

/* ------------------------------------------------------------------------ */
/* Markdown                                                                  */
/* ------------------------------------------------------------------------ */

/** Markdown-escape prose. Underscores only where they could start or end emphasis. */
export function escapeMarkdown(text) {
  return String(text ?? '')
    .replace(/[\\`*[\]<]/g, '\\$&')
    .replace(/(^|\W)_|_(?=\W|$)/g, (match) => match.replace('_', '\\_'));
}

/** A line that Markdown would read as a heading, quote, list item or rule, kept as text. */
function escapeLineStart(line) {
  return line
    .replace(/^(\s*)(#{1,6}(?:\s|$)|>|[-+](?:\s|$)|=+\s*$)/, '$1\\$2')
    .replace(/^(\s*\d+)([.)])(?=\s|$)/, '$1\\$2');
}

/** An inline code span that survives backticks in its text. */
function markdownCode(text) {
  if (text === '') return '';
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad = text.startsWith('`') || text.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${text}${pad}${fence}`;
}

/** A URL inside Markdown link syntax: no spaces or parentheses to end it early. */
const markdownUrl = (url) => url.replace(/[ ()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

const MARKDOWN_MARKS = {
  strong: ['**', '**'],
  em: ['*', '*'],
  'strike-through': ['~~', '~~'],
  // Markdown has no underline; the text stays, unmarked.
  underline: ['', ''],
};

/** @type {Parameters<typeof renderInline>[1]} */
const MARKDOWN_FORMAT = {
  open: (mark, links) => (links.has(mark) ? '[' : (MARKDOWN_MARKS[mark]?.[0] ?? '')),
  close: (mark, links) => (links.has(mark) ? `](${markdownUrl(links.get(mark))})` : (MARKDOWN_MARKS[mark]?.[1] ?? '')),
  text: escapeMarkdown,
  code: markdownCode,
};

/** A block's inline content as Markdown, with line breaks kept as hard breaks. */
function markdownText(block, base) {
  return renderInline(block, MARKDOWN_FORMAT, base)
    .split('\n')
    .map((line) => line.trim())
    .join('\\\n');
}

/** A fenced code block whose fence is longer than any backtick run in the code. */
function markdownFence(code, language) {
  const longest = Math.max(2, ...(code.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const info = /^[\w+#.-]+$/.test(language ?? '') ? language : '';
  return `${fence}${info}\n${code.replace(/\n+$/, '')}\n${fence}`;
}

const quote = (text) =>
  text
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');

/** Consecutive list items as one Markdown list, nested by level. */
function markdownList(items, base) {
  const levels = [];
  const lines = [];
  for (const item of items) {
    const level = Math.max(1, Number(item.level) || 1);
    const ordered = item.listItem === 'number';
    levels.length = Math.min(levels.length, level);
    let current = levels[level - 1];
    if (!current || current.ordered !== ordered) {
      current = { ordered, count: 0, indent: 0 };
      levels[level - 1] = current;
    }
    const parentIndent = level > 1 ? (levels[level - 2]?.indent ?? 2 * (level - 1)) : 0;
    current.count += 1;
    const marker = ordered ? `${current.count}.` : '-';
    current.indent = parentIndent + marker.length + 1;
    const pad = ' '.repeat(current.indent);
    const text = markdownText(item, base).replace(/\\\n/g, `\\\n${pad}`);
    lines.push(`${' '.repeat(parentIndent)}${marker} ${text}`);
  }
  return lines.join('\n');
}

/**
 * A Portable Text body as Markdown.
 *
 * @param {readonly any[]} blocks
 * @param {{ base?: string, topLevel?: number }} [options]
 *   base: the page URL relative hrefs resolve against.
 *   topLevel: the level the body's first heading level renders at (2 under a
 *   document title; deeper when the body sits under further headings).
 */
export function portableTextToMarkdown(blocks, { base = `${SITE_ORIGIN}/`, topLevel = 2 } = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  const shift = headingShift(list) + (topLevel - 2);
  const parts = [];
  for (let i = 0; i < list.length; i += 1) {
    const block = list[i];
    if (!block || typeof block !== 'object') continue;
    if (block._type === 'block' && block.listItem) {
      const items = [];
      while (i < list.length && list[i]?._type === 'block' && list[i].listItem) items.push(list[i++]);
      i -= 1;
      const rendered = markdownList(items, base);
      if (rendered.trim()) parts.push(rendered);
      continue;
    }
    const rendered = markdownBlock(block, base, shift);
    if (rendered) parts.push(rendered);
  }
  return parts.join('\n\n');
}

function markdownBlock(block, base, shift) {
  switch (block._type) {
    case 'block': {
      const text = markdownText(block, base);
      if (!text) return '';
      const heading = /^h([1-6])$/.exec(block.style ?? '');
      if (heading) return `${'#'.repeat(clampLevel(Number(heading[1]) + shift))} ${text.replace(/\\\n/g, ' ')}`;
      if (block.style === 'blockquote') return quote(text.replace(/\\\n/g, '\n'));
      return text
        .split('\n')
        .map((line, index) => (index === 0 ? escapeLineStart(line) : line))
        .join('\n');
    }
    case 'image': {
      const url = absoluteHref(block.asset?.url);
      if (!url) return '';
      const image = `![${escapeMarkdown(oneLine(block.alt))}](${markdownUrl(url)})`;
      return block.caption ? `${image}\n\n*${escapeMarkdown(oneLine(block.caption))}*` : image;
    }
    case 'codeBlock': {
      const { code, language, filename } = codeBlockSource(block);
      if (!code.trim()) return '';
      const fence = markdownFence(code, language);
      return filename ? `${markdownCode(oneLine(filename))}\n\n${fence}` : fence;
    }
    case 'callout': {
      const text = oneLine(block.text);
      if (!text) return '';
      const label = CALLOUT_LABELS[block.type] ?? CALLOUT_LABELS.note;
      return `> **${label}:** ${escapeMarkdown(text)}`;
    }
    case 'youtube': {
      const url = absoluteHref(block.url);
      if (!url) return '';
      const caption = oneLine(block.caption);
      return `[Video${caption ? `: ${escapeMarkdown(caption)}` : ''}](${markdownUrl(url)})`;
    }
    case 'divider':
      return block.style === 'space' ? '' : '---';
    case 'pullQuote': {
      const text = oneLine(block.quote);
      if (!text) return '';
      const attribution = oneLine(block.attribution);
      return quote(`“${escapeMarkdown(text)}”${attribution ? `\n\n— ${escapeMarkdown(attribution)}` : ''}`);
    }
    case 'bookReference': {
      const title = oneLine(block.title);
      if (!title) return '';
      const link = absoluteHref(block.link);
      const name = link ? `[${escapeMarkdown(title)}](${markdownUrl(link)})` : `*${escapeMarkdown(title)}*`;
      const author = oneLine(block.author);
      const description = oneLine(block.description);
      return (
        `**Recommended reading:** ${name}${author ? ` by ${escapeMarkdown(author)}` : ''}` +
        (description ? `. ${escapeMarkdown(description)}` : '')
      );
    }
    default:
      return '';
  }
}

/* ------------------------------------------------------------------------ */
/* HTML                                                                      */
/* ------------------------------------------------------------------------ */

/** Escape text and attribute values for HTML. */
export function escapeHtml(text) {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const HTML_MARKS = {
  strong: ['<strong>', '</strong>'],
  em: ['<em>', '</em>'],
  underline: ['<u>', '</u>'],
  'strike-through': ['<s>', '</s>'],
};

/** @type {Parameters<typeof renderInline>[1]} */
const HTML_FORMAT = {
  open: (mark, links) =>
    links.has(mark) ? `<a href="${escapeHtml(links.get(mark))}">` : (HTML_MARKS[mark]?.[0] ?? ''),
  close: (mark, links) => (links.has(mark) ? '</a>' : (HTML_MARKS[mark]?.[1] ?? '')),
  text: (text) => escapeHtml(text).replace(/\n/g, '<br>'),
  code: (text) => (text ? `<code>${escapeHtml(text)}</code>` : ''),
};

/** Consecutive list items as nested <ul>/<ol>. */
function htmlList(items, base) {
  const stack = [];
  let html = '';
  for (const item of items) {
    const level = Math.max(1, Number(item.level) || 1);
    const tag = item.listItem === 'number' ? 'ol' : 'ul';
    while (stack.length > level) html += `</li></${stack.pop()}>`;
    if (stack.length === level) {
      if (stack[level - 1] === tag) html += '</li>';
      else html += `</li></${stack.pop()}>`;
    }
    while (stack.length < level) {
      html += `<${tag}>`;
      stack.push(tag);
      if (stack.length < level) html += '<li>';
    }
    html += `<li>${renderInline(item, HTML_FORMAT, base)}`;
  }
  while (stack.length > 0) html += `</li></${stack.pop()}>`;
  return html;
}

/**
 * A Portable Text body as HTML (a fragment: no wrapper element).
 *
 * @param {readonly any[]} blocks
 * @param {{ base?: string }} [options] base: the page URL relative hrefs resolve against.
 */
export function portableTextToHtml(blocks, { base = `${SITE_ORIGIN}/` } = {}) {
  const list = Array.isArray(blocks) ? blocks : [];
  const shift = headingShift(list);
  const parts = [];
  for (let i = 0; i < list.length; i += 1) {
    const block = list[i];
    if (!block || typeof block !== 'object') continue;
    if (block._type === 'block' && block.listItem) {
      const items = [];
      while (i < list.length && list[i]?._type === 'block' && list[i].listItem) items.push(list[i++]);
      i -= 1;
      parts.push(htmlList(items, base));
      continue;
    }
    const rendered = htmlBlock(block, base, shift);
    if (rendered) parts.push(rendered);
  }
  return parts.join('\n');
}

function htmlBlock(block, base, shift) {
  switch (block._type) {
    case 'block': {
      const text = renderInline(block, HTML_FORMAT, base);
      if (!text) return '';
      const heading = /^h([1-6])$/.exec(block.style ?? '');
      if (heading) {
        const level = clampLevel(Number(heading[1]) + shift);
        return `<h${level}>${text}</h${level}>`;
      }
      if (block.style === 'blockquote') return `<blockquote><p>${text}</p></blockquote>`;
      return `<p>${text}</p>`;
    }
    case 'image': {
      const url = absoluteHref(block.asset?.url);
      if (!url) return '';
      const caption = oneLine(block.caption);
      const image = `<img src="${escapeHtml(url)}" alt="${escapeHtml(oneLine(block.alt))}">`;
      return `<figure>${image}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
    }
    case 'codeBlock': {
      const source = codeBlockSource(block);
      if (!source.code.trim()) return '';
      const language = /^[\w+#.-]+$/.test(source.language ?? '') ? source.language : '';
      const filename = oneLine(source.filename);
      return (
        (filename ? `<p><code>${escapeHtml(filename)}</code></p>` : '') +
        `<pre><code${language ? ` class="language-${escapeHtml(language)}"` : ''}>${escapeHtml(source.code.replace(/\n+$/, ''))}</code></pre>`
      );
    }
    case 'callout': {
      const text = oneLine(block.text);
      if (!text) return '';
      const label = CALLOUT_LABELS[block.type] ?? CALLOUT_LABELS.note;
      return `<blockquote><p><strong>${label}:</strong> ${escapeHtml(text)}</p></blockquote>`;
    }
    case 'youtube': {
      const url = absoluteHref(block.url);
      if (!url) return '';
      const caption = oneLine(block.caption);
      return `<p><a href="${escapeHtml(url)}">Video${caption ? `: ${escapeHtml(caption)}` : ''}</a></p>`;
    }
    case 'divider':
      return block.style === 'space' ? '' : '<hr>';
    case 'pullQuote': {
      const text = oneLine(block.quote);
      if (!text) return '';
      const attribution = oneLine(block.attribution);
      return `<blockquote><p>“${escapeHtml(text)}”</p>${attribution ? `<p>— ${escapeHtml(attribution)}</p>` : ''}</blockquote>`;
    }
    case 'bookReference': {
      const title = oneLine(block.title);
      if (!title) return '';
      const link = absoluteHref(block.link);
      const name = link
        ? `<a href="${escapeHtml(link)}">${escapeHtml(title)}</a>`
        : `<cite>${escapeHtml(title)}</cite>`;
      const author = oneLine(block.author);
      const description = oneLine(block.description);
      return (
        `<p><strong>Recommended reading:</strong> ${name}${author ? ` by ${escapeHtml(author)}` : ''}` +
        `${description ? `. ${escapeHtml(description)}` : ''}</p>`
      );
    }
    default:
      return '';
  }
}

function oneLine(text) {
  return String(text ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}
