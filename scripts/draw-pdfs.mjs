/* global document -- fitWords and the overflow check run inside the headless page (page.evaluate). */
/**
 * Draws the PDFs the site serves: the press kit's speaking topics and fact
 * sheet, and the two essays under /assets/documents. Each is set in headless
 * Chrome from the site's own fonts, colours and black-and-white pictures (the
 * same ones the share cards use), so a downloaded page looks like the site it
 * came from. The words are in scripts/pdf-content/.
 *
 *   node scripts/draw-pdfs.mjs
 *
 * A deliberate, attended step, never part of the build: the PDFs are
 * committed. Read every sheet before committing (`pdftoppm -r 80 -png`), then
 * run `node scripts/build-press-kit-zip.mjs` and commit press-kit.zip with
 * them. Every run also writes pdf-content/drawn.json, which records what each
 * PDF was drawn from; pdf-documents.test.mjs fails when the words change and
 * the PDF does not.
 */
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  FONTS,
  TOKENS,
  assertFontsLoaded,
  escapeHtml,
  fontFaceCss,
  pictureUri,
  titleHtml,
} from './generate-og-images.mjs';
import { CONTACT, ESSAYS, FACT_SHEET, SPEAKING } from './pdf-content/documents.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CONTENT_DIR = join(ROOT, 'scripts', 'pdf-content');
const DRAWN_FILE = join(CONTENT_DIR, 'drawn.json');

// Chrome writes its user agent into each file's properties as the program that made it.
const CREATOR = 'thechrisgrey.com';

/** US Letter at 96 px to the inch, the size Chrome lays a printed page out in. */
const SHEET = { width: 816, height: 1056 };

/** band-paper's roles (src/index.css), the ground of every sheet that is not red or ink. */
const PAPER = { canvas: '#f3f2ee', edge: '#8c8c88', muted: '#55554f', ink: '#0a0a0a', accent: '#cc1709' };

const sha256 = (data) => createHash('sha256').update(data).digest('hex');
const essaySource = (essay) => readFileSync(join(CONTENT_DIR, essay.source), 'utf8');

/** Every PDF: where it goes, and the words it is drawn from. */
export const PDFS = [
  { out: 'public/press-kit/speaking-topics.pdf', words: () => JSON.stringify([SPEAKING, CONTACT]) },
  { out: 'public/press-kit/christian-perez-fact-sheet.pdf', words: () => JSON.stringify([FACT_SHEET, CONTACT]) },
  ...ESSAYS.map((essay) => ({ out: essay.out, words: () => JSON.stringify(essay) + essaySource(essay) })),
];

/** What drawn.json should hold now: a hash of each PDF's words and of its file. */
export const drawnRecord = () =>
  Object.fromEntries(
    PDFS.map(({ out, words }) => [out, { words: sha256(words()), file: sha256(readFileSync(join(ROOT, out))) }]),
  );

export const readDrawnRecord = () => JSON.parse(readFileSync(DRAWN_FILE, 'utf8'));

/** Shared rules: fonts, reset, the site's voices, and a full-bleed sheet. */
const baseCss = () => `${fontFaceCss()}
@page { size: 8.5in 11in; margin: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: 'Archivo'; font-stretch: 100%; font-size: 13px; line-height: 1.45; color: ${PAPER.muted}; }
p, dd, li { text-wrap: pretty; }
a { color: inherit; text-decoration: none; }
ul, ol { list-style: none; }
.sheet { position: relative; width: ${SHEET.width}px; height: ${SHEET.height}px; overflow: hidden; break-after: page; background: ${PAPER.canvas}; }
.sheet:last-child { break-after: auto; }
.mono { font-family: 'JetBrains Mono'; font-weight: 500; font-size: 9.5px; line-height: 1.5; letter-spacing: 0.14em; text-transform: uppercase; }
.display { font-stretch: 78%; font-weight: 800; line-height: 0.92; letter-spacing: -0.015em; word-spacing: 0.08em; text-transform: uppercase; color: ${PAPER.ink}; }
.serif, .amp { font-family: 'Instrument Serif'; font-style: italic; font-weight: 400; }
.amp { color: ${PAPER.accent}; text-transform: none; letter-spacing: 0; }
.word { position: absolute; width: max-content; white-space: nowrap; text-transform: uppercase; font-stretch: 70%; font-weight: 900; line-height: 0.8; letter-spacing: -0.005em; color: ${TOKENS.signal.ink}; }
`;

const page = (title, css, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${baseCss()}${css}</style></head>
<body>${body}</body></html>`;

const contactLinks = () => [
  ['Email', `mailto:${CONTACT.email}`, CONTACT.email],
  ['Phone', `tel:${CONTACT.tel}`, CONTACT.phone],
  ['Social', `https://${CONTACT.site}/links`, CONTACT.handle],
  ['Web', `https://${CONTACT.site}`, CONTACT.site],
];

const contactList = () =>
  `<dl class="contact">${contactLinks()
    .map(
      ([label, href, text]) =>
        `<div><dt class="mono">${label}</dt><dd><a href="${href}">${escapeHtml(text)}</a></dd></div>`,
    )
    .join('')}</dl>`;

/** Two sheets: a poster cover after HomeHero, then the topics as a numbered index. */
export function speakingHtml(portrait) {
  const red = TOKENS.signal;
  const ink = TOKENS.ink;
  let count = 0;
  const groups = SPEAKING.groups
    .map(
      (group) => `<section class="group">
  <div><h2 class="display">${titleHtml(group.title)}</h2><p>${escapeHtml(group.summary)}</p></div>
  <ol>${group.topics
    .map(([title, detail]) => {
      count += 1;
      return `<li><span class="mono n">${String(count).padStart(2, '0')}</span><div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(detail)}</p></div></li>`;
    })
    .join('')}</ol>
</section>`,
    )
    .join('');
  return page(
    SPEAKING.title,
    `
.cover { background: ${red.canvas}; color: ${red.ink}; }
.cover .top { position: absolute; left: 48px; right: 48px; top: 44px; display: flex; justify-content: space-between; }
.cover .portrait { position: absolute; z-index: 2; left: 194px; top: 150px; width: 460px; }
.cover .portrait img { display: block; width: 100%; }
.back { z-index: 1; left: 48px; top: 96px; }
.front { z-index: 3; left: 48px; top: 466px; }
.cover h1 { font-size: inherit; }
.block { position: absolute; z-index: 4; left: 0; right: 0; bottom: 0; height: 382px; padding: 42px 48px 0; background: ${ink.canvas}; color: ${ink.muted};
  display: grid; grid-template-columns: 1.25fr 1fr; column-gap: 48px; align-content: start; }
.block .serif { font-size: 36px; line-height: 1.04; color: ${ink.ink}; margin-bottom: 18px; text-wrap: balance; }
.block p { font-size: 13.5px; line-height: 1.5; }
.block h2 { color: ${ink.accent}; margin-bottom: 8px; }
.block li { padding: 7px 0; border-top: 1px solid ${ink.edge}; color: ${ink.ink}; font-size: 13px; line-height: 1.35; }
.block .contact { margin-top: 20px; }
.contact div { display: flex; gap: 16px; align-items: baseline; padding: 3px 0; }
.contact dt { width: 52px; color: ${ink.muted}; }
.contact dd { color: ${ink.ink}; font-size: 13px; }
.topics { padding: 40px 48px 0; }
.topics .head { display: flex; justify-content: space-between; color: ${PAPER.muted}; padding-bottom: 14px; }
.group { display: grid; grid-template-columns: 252px 1fr; column-gap: 32px; padding: 18px 0 13px; border-top: 2px solid ${PAPER.ink}; }
.group h2 { font-size: 28.5px; margin-bottom: 12px; }
.group > div p { max-width: 212px; }
.group li { display: grid; grid-template-columns: 38px 1fr; padding: 8px 0 9px; border-top: 1px solid rgb(10 10 10 / 0.2); }
.group li:first-child { border-top: 0; padding-top: 0; }
.group .n { color: ${PAPER.accent}; padding-top: 5px; }
.group h3 { font-stretch: 88%; font-weight: 700; font-size: 18.5px; line-height: 1.15; letter-spacing: -0.005em; color: ${PAPER.ink}; margin-bottom: 3px; }
.foot { position: absolute; left: 0; right: 0; bottom: 0; height: 116px; padding: 0 48px; background: ${red.canvas}; color: ${red.ink};
  display: grid; grid-template-columns: 1fr auto; align-items: center; column-gap: 40px; }
.foot .display { color: ${red.ink}; font-size: 30px; margin-top: 6px; }
.foot .book { text-align: right; font-size: 14px; line-height: 1.5; }
.foot .book a { font-weight: 600; }
`,
    `<section class="sheet cover">
  <p class="top mono"><span>${escapeHtml(SPEAKING.eyebrow)}</span><span>${CONTACT.site}</span></p>
  <h1 aria-label="${SPEAKING.back} ${SPEAKING.front}"><span class="word back" data-fit="720">${SPEAKING.back}</span> <span class="word front" data-fit="720">${SPEAKING.front}</span></h1>
  <div class="portrait"><img alt="Christian Perez" src="${portrait}"></div>
  <div class="block">
    <div><p class="serif">${escapeHtml(SPEAKING.line)}</p><p>${escapeHtml(SPEAKING.intro)}</p></div>
    <div><h2 class="mono">Formats</h2><ul>${SPEAKING.formats.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}</ul>${contactList()}</div>
  </div>
</section>
<section class="sheet topics">
  <p class="head mono"><span>Christian Perez</span><span>${count} topics</span></p>
  ${groups}
  <div class="foot">
    <div><p class="mono">Recent talk · ${escapeHtml(SPEAKING.recent.detail)}</p><p class="display">${escapeHtml(SPEAKING.recent.title)}</p></div>
    <div class="book"><p class="mono">Book Christian</p><p><a href="mailto:${CONTACT.email}">${CONTACT.email}</a></p><p><a href="https://${CONTACT.site}/contact?intent=speaking#send-a-message">${CONTACT.site}/contact</a></p></div>
  </div>
</section>`,
  );
}

/** One sheet: a red name band with the portrait, quick facts down the left, the work on the right. */
export function factSheetHtml(portrait) {
  const red = TOKENS.signal;
  const ink = TOKENS.ink;
  const rows = (list) =>
    list
      ? `<dl class="rows">${list.map(([term, text]) => `<div><dt>${escapeHtml(term)}</dt><dd>${escapeHtml(text)}</dd></div>`).join('')}</dl>`
      : '';
  return page(
    FACT_SHEET.title,
    `
.band { position: absolute; left: 0; right: 0; top: 0; height: 322px; background: ${red.canvas}; color: ${red.ink}; }
.band .eyebrow { position: absolute; left: 48px; top: 44px; }
.band h1 { font-size: inherit; }
.first { left: 48px; top: 78px; }
.second { left: 48px; top: 174px; }
.band .serif { position: absolute; left: 48px; top: 276px; width: 440px; font-size: 23px; line-height: 1.1; }
.photo { position: absolute; z-index: 2; right: 48px; top: 44px; width: 244px; height: 314px; box-shadow: -14px 14px 0 0 ${red.accent}; overflow: hidden; }
.photo img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: 50% 20%; }
.body { position: absolute; left: 48px; right: 48px; top: 386px; display: grid; grid-template-columns: 226px 1fr; column-gap: 44px; }
.label { color: ${PAPER.accent}; padding-bottom: 10px; }
.facts div { padding: 9px 0 10px; border-top: 1px solid rgb(10 10 10 / 0.25); }
.facts dt { color: ${PAPER.muted}; margin-bottom: 2px; }
.facts dd { color: ${PAPER.ink}; font-weight: 500; line-height: 1.35; }
.work section { border-top: 2px solid ${PAPER.ink}; padding: 9px 0 9px; }
.work .title { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
.work h2 { font-size: 24px; }
.work .title a { color: ${PAPER.accent}; }
.rows div { display: grid; grid-template-columns: 100px 1fr; padding: 4px 0; border-top: 1px solid rgb(10 10 10 / 0.2); line-height: 1.35; }
.work section > p + .rows { margin-top: 8px; }
.rows dt { color: ${PAPER.ink}; font-weight: 600; }
.foot { position: absolute; left: 0; right: 0; bottom: 0; height: 76px; padding: 0 48px; background: ${ink.canvas}; display: flex; align-items: center; }
.contact { width: 100%; display: flex; justify-content: space-between; }
.contact dt { color: ${ink.muted}; margin-bottom: 2px; }
.contact dd { color: ${ink.ink}; font-size: 13px; }
`,
    `<section class="sheet">
  <div class="band">
    <p class="eyebrow mono">${FACT_SHEET.eyebrow}</p>
    <h1 aria-label="${FACT_SHEET.name.join(' ')}"><span class="word first" data-fit="438">${FACT_SHEET.name[0]}</span> <span class="word second" data-like="first">${FACT_SHEET.name[1]}</span></h1>
    <p class="serif">${escapeHtml(FACT_SHEET.line)}</p>
  </div>
  <div class="photo"><img alt="Christian Perez" src="${portrait}"></div>
  <div class="body">
    <div><h2 class="label mono">Quick facts</h2><dl class="facts">${FACT_SHEET.facts.map(([term, text]) => `<div><dt class="mono">${escapeHtml(term)}</dt><dd>${escapeHtml(text)}</dd></div>`).join('')}</dl></div>
    <div class="work">${FACT_SHEET.sections
      .map(
        (s) =>
          `<section><div class="title"><h2 class="display">${escapeHtml(s.title)}</h2>${s.url ? `<a class="mono" href="https://${s.url}">${s.url}</a>` : ''}</div>${s.body ? `<p>${escapeHtml(s.body)}</p>` : ''}${rows(s.rows)}</section>`,
      )
      .join('')}</div>
  </div>
  <div class="foot">${contactList()}</div>
</section>`,
  );
}

/** The essays' Markdown as HTML: paragraphs, `##`/`###` headings, `- ` lists and `> ` quotes. */
export function essayBodyHtml(markdown) {
  return markdown
    .replace(/—/g, '\u2060—') // a word joiner: a dash may end a line, never start one
    .trim()
    .split(/\n{2,}/)
    .map((block) => {
      const heading = block.match(/^(#{2,3}) (.+)$/);
      if (heading) return `<h${heading[1].length}>${escapeHtml(heading[2])}</h${heading[1].length}>`;
      if (block.startsWith('> ')) return `<blockquote><p>${escapeHtml(block.slice(2))}</p></blockquote>`;
      if (block.startsWith('- '))
        return `<ul>${block
          .split('\n')
          .map((item) => `<li>${escapeHtml(item.slice(2))}</li>`)
          .join('')}</ul>`;
      return `<p>${escapeHtml(block)}</p>`;
    })
    .join('\n');
}

/** An essay: an ink title band across the first sheet, then one reading column on white. */
export function essayHtml(essay, markdown) {
  const ink = TOKENS.ink;
  const running = (content) =>
    `content: ${content}; font-family: 'JetBrains Mono'; font-size: 8.5px; letter-spacing: 0.12em; text-transform: uppercase; color: ${PAPER.muted}; padding: 0 48px;`;
  return page(
    essay.title,
    `
@page { margin: 64px 0 72px;
  @bottom-left { ${running(`"${essay.title.replace(/"/g, '\\"')}"`)} }
  @bottom-right { ${running('counter(page) " / " counter(pages)')} } }
@page :first { margin-top: 0; }
.head { margin: 0 0 40px; padding: 48px 48px 38px; background: ${ink.canvas}; color: ${ink.muted}; border-bottom: 14px solid ${TOKENS.signal.canvas}; }
.head .eyebrow { color: ${ink.accent}; }
.head h1 { color: ${ink.ink}; font-size: 60px; line-height: 0.88; margin: 20px 0 16px; text-wrap: balance; }
.head .serif { font-size: 24px; line-height: 1.15; color: ${ink.ink}; }
.head .by { margin-top: 26px; display: flex; justify-content: space-between; }
article { margin-left: 176px; width: 536px; font-size: 14px; line-height: 1.53; color: #262624; }
article p, article ul { margin-bottom: 12px; orphans: 2; widows: 2; }
article ul { break-inside: avoid; }
/* A line that introduces a quote or a list stays on its sheet. */
article p:has(+ blockquote), article p:has(+ ul) { break-after: avoid; }
article h2 { font-stretch: 78%; font-weight: 800; font-size: 24px; line-height: 1; letter-spacing: -0.005em; word-spacing: 0.06em; text-transform: uppercase; color: ${PAPER.ink}; margin: 28px -56px 12px -128px; padding: 12px 0 0 128px; border-top: 2px solid ${PAPER.ink}; break-after: avoid; }
article h3 { font-weight: 700; font-size: 15.5px; color: ${PAPER.ink}; margin: 20px 0 6px; break-after: avoid; }
article li { position: relative; padding-left: 20px; margin-bottom: 4px; }
article li::before { content: ''; position: absolute; left: 0; top: 9px; width: 6px; height: 6px; background: ${PAPER.accent}; }
blockquote { margin: 20px 0 22px; padding-left: 20px; border-left: 3px solid ${PAPER.accent}; break-inside: avoid; font-family: 'Instrument Serif'; font-style: italic; font-size: 21px; line-height: 1.28; color: ${PAPER.ink}; }
article blockquote p { margin: 0; }
`,
    `<header class="head"><p class="eyebrow mono">${escapeHtml(essay.eyebrow)}</p>
<h1 class="display">${titleHtml(essay.title)}</h1><p class="serif">${escapeHtml(essay.subtitle)}</p>
<p class="by mono"><span>Christian Perez</span><a href="https://${CONTACT.site}/blog">${CONTACT.site}</a></p></header>
<article>${essayBodyHtml(markdown)}</article>`,
  );
}

/** Sizes each display word from its measured width, so it fills `data-fit` px whatever it says. */
function fitWords() {
  for (const word of document.querySelectorAll('[data-fit]')) {
    word.style.fontSize = '100px';
    word.style.fontSize = `${(100 * Number(word.dataset.fit)) / word.getBoundingClientRect().width}px`;
  }
  for (const word of document.querySelectorAll('[data-like]'))
    word.style.fontSize = document.querySelector(`.${word.dataset.like}`).style.fontSize;
}

/** Text that runs into a fixed block on a sheet, or off it: the sheet is a fixed size, so nothing else would say. */
function overflowing() {
  const problems = [];
  for (const sheet of document.querySelectorAll('.sheet')) {
    const bounds = sheet.getBoundingClientRect();
    const foot = sheet.querySelector('.foot');
    const floor = foot ? foot.getBoundingClientRect().top : bounds.bottom;
    for (const el of sheet.querySelectorAll('p, li, dd, dt, h2, h3')) {
      const box = el.getBoundingClientRect();
      // scrollWidth: a word wider than its column paints past the box it sits in.
      if (
        el.scrollWidth > el.clientWidth + 1 ||
        box.right > bounds.right - 40 ||
        (!foot?.contains(el) && box.bottom > floor - 12)
      )
        problems.push(el.textContent);
    }
  }
  return problems;
}

async function main() {
  const [{ default: puppeteer }, { default: sharp }] = await Promise.all([import('puppeteer'), import('sharp')]);
  const cutout = await pictureUri(sharp, { file: 'src/assets/portrait-cutout-1200.webp', frame: 'cutout' });
  const seated = await pictureUri(sharp, { file: 'src/assets/profile1.jpeg', frame: 'photo' });
  const [speaking, facts, ...essays] = PDFS;
  const jobs = [
    [speaking.out, speakingHtml(cutout)],
    [facts.out, factSheetHtml(seated)],
    ...essays.map(({ out }, i) => [out, essayHtml(ESSAYS[i], essaySource(ESSAYS[i]))]),
  ];
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--font-render-hinting=none', `--user-agent=${CREATOR}`],
  });
  try {
    const tab = await browser.newPage();
    await tab.setViewport({ ...SHEET, deviceScaleFactor: 1 });
    await tab.emulateMediaType('print');
    for (const [out, html] of jobs) {
      await tab.setContent(html, { waitUntil: 'load' });
      await assertFontsLoaded(tab, `${out} (${FONTS.length} fonts)`);
      await tab.evaluate(fitWords);
      const problems = await tab.evaluate(overflowing);
      if (problems.length) throw new Error(`${out}: text does not fit its sheet: ${problems.join(' | ')}`);
      await tab.pdf({
        path: join(ROOT, out),
        preferCSSPageSize: true,
        printBackground: true,
        tagged: true,
        outline: true,
      });
      console.log(`  [pdf] drew ${out} (${Math.round(readFileSync(join(ROOT, out)).length / 1024)}KB)`);
    }
  } finally {
    await browser.close();
  }
  writeFileSync(DRAWN_FILE, `${JSON.stringify(drawnRecord(), null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) await main();
