/* global document -- layOutCard and the font check run inside the headless page (page.evaluate). */
/**
 * Open Graph share cards: drawn once, committed, copied at build time.
 *
 * Every share card is a 1200x630 JPEG committed under scripts/og-assets/ and
 * drawn in headless Chrome from the site's own self-hosted fonts (Archivo,
 * JetBrains Mono, Instrument Serif) and its black-and-white pictures, so a
 * shared link previews as the site it opens. Chrome, not satori, because the
 * display voice is Archivo's width axis (70% and 78% stretch), which satori
 * cannot set; one renderer draws every card.
 *
 * Two layouts, after the page heroes (CARD_ART below):
 * - `poster`: a signal-red field with the title in two lines of Archivo
 *   70%/900, the first behind the page's picture and the second in front of
 *   it, and an ink block holding a serif line and a mono caption, as in
 *   HomeHero and PosterHero. Home (the site card, also the fallback), /about,
 *   /altivum and /podcast. A page with no picture of its own (an empty or
 *   type-only IMAGERY slot, or a photograph another card already leads) gets
 *   the same red field and ink block with the title alone, as the homepage
 *   work index shows an empty slot on red.
 * - `compact`: an ink band with a label-mono eyebrow, the title in
 *   type-display (Archivo 78%/800), a line from the page's summary, and the
 *   page's IMAGERY picture in a frame with the red corner block, as in
 *   PageHero.
 *
 * `node scripts/generate-og-images.mjs --draw` redraws every card into
 * og-assets/ (a deliberate, attended step: it fails loudly). Look at each
 * result at full size and at 600px wide before committing, and give a changed
 * card a new file name: X, LinkedIn and Slack cache a card per image URL and
 * never re-scrape a changed image at the same URL. The drawing step warns
 * about any committed card it changed in place.
 *
 * Build (no flag): copies each route's committed card into dist/og/ after
 * `vite build` and before the prerender, byte-for-byte (dist/, not public/:
 * the image optimizer re-encodes public/ files). Best-effort like the
 * prerender: main() catches everything and exits 0, so a failure leaves the
 * cards missing (validate-prerender-seo reports it) and never breaks the
 * "&&"-chained build.
 *
 * OG_CARDS maps each route to its file; src/utils/ogCards.ts mirrors it as
 * OG_CARD_FILES and points og:image at `/og/<file>` (drift-tested), and pages
 * without a card of their own (essays without a cover) fall back to the site
 * card, OG_CARDS['/'].
 */
import { existsSync, readFileSync, mkdirSync, realpathSync, writeFileSync } from 'fs';
import { dirname, resolve, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const ASSETS = resolve(__dirname, 'og-assets');
const DIST_OG = resolve(__dirname, '../dist/og');

/** The card's size, and the band around its edges that crops may take (X, LinkedIn, square previews). */
const CARD = { width: 1200, height: 630, safe: 40 };

/** Largest committed card, in bytes: social crawlers fetch the card on every share and some skip slow images. */
const MAX_CARD_BYTES = 250 * 1024;

/**
 * Route path -> the committed card served at /og/<file>. Keyed by route path;
 * keep in sync with OG_CARD_FILES in src/utils/ogCards.ts (drift test). Each
 * file name changes with its card, ON PURPOSE: a new URL is the only reliable
 * re-scrape trigger (see the header).
 */
export const OG_CARDS = {
  '/': { asset: 'christian-perez-poster.jpg' },
  '/about': { asset: 'about-poster.jpg' },
  '/altivum': { asset: 'altivum-poster.jpg' },
  '/foundation': { asset: 'foundation-card.jpg' },
  '/podcast': { asset: 'the-vector-podcast-color.jpg' },
  '/beyond-the-assessment': { asset: 'beyond-the-assessment-card.jpg' },
  '/aws': { asset: 'aws-card.jpg' },
  '/claude': { asset: 'claude-poster.jpg' },
  '/blog': { asset: 'blog-poster.jpg' },
  '/links': { asset: 'links-poster.jpg' },
  '/contact': { asset: 'contact-poster.jpg' },
  '/privacy': { asset: 'privacy-poster.jpg' },
};

/** Route path -> the file served under /og/. Mirrored by OG_CARD_FILES in src/utils/ogCards.ts (drift test). */
export function fileForPath(path) {
  return OG_CARDS[path]?.asset;
}

/**
 * What each card shows, keyed by its file in og-assets/. Copy is taken from
 * the page: its eyebrow (sometimes shortened) and title, and a line from its
 * summary (src/data/aeoSummaries.ts), never a new claim and never a count (a
 * number baked into an image escapes the tests that keep the page's in step). A `picture` is the page's
 * IMAGERY entry (`imagery` names the key; generate-og-images.test.mjs checks
 * the file and that no photograph leads two cards), drawn in black and white
 * unless it is issuer art (`color`). `position` is the entry's object-position.
 *
 * Poster: `back`/`front` are the title's two lines. Compact: `title` is its
 * lines. In a title, '&' is set in Instrument Serif italic in the accent, as
 * on /blog and /foundation.
 */
export const CARD_ART = {
  'christian-perez-poster.jpg': {
    layout: 'poster',
    // HomeHero's edge label, serif line and company line.
    eyebrow: 'Founder · Green Beret · Builder',
    back: 'Christian',
    front: 'Perez',
    picture: { imagery: 'home', file: 'src/assets/portrait-cutout-1200.webp', frame: 'cutout' },
    line: 'A life in service, applied to systems.',
    meta: ['Founder & CEO, QDEV INC', 'thechrisgrey.com'],
  },
  'about-poster.jpg': {
    layout: 'poster',
    eyebrow: 'About · Founder · Green Beret · Builder',
    back: 'Christian',
    front: 'Perez',
    picture: { imagery: 'about', file: 'src/assets/profile1.jpeg', frame: 'photo', position: '50% 25%', zoom: 1.45 },
    line: 'Former Special Forces Medic (18D) and Green Beret. Bronze Star, Afghanistan.',
    meta: ['Founder & CEO, QDEV INC', 'thechrisgrey.com/about'],
  },
  'altivum-poster.jpg': {
    layout: 'poster',
    eyebrow: 'Veteran-founded · Public benefit corporation',
    back: 'Altivum',
    front: 'Inc.',
    picture: { imagery: 'altivum', file: 'src/assets/altivum.jpg', frame: 'photo', position: '50% 70%' },
    line: 'Cloud-native architectures with AI at the core of operations.',
    meta: ['Clarksville, Tennessee', 'thechrisgrey.com/altivum'],
  },
  'the-vector-podcast-color.jpg': {
    layout: 'poster',
    eyebrow: 'Podcast · Est. 2025',
    back: 'The Vector',
    front: 'Podcast',
    picture: { imagery: 'podcast', file: 'src/assets/vector-podcast-cover.jpg', frame: 'artwork', color: true },
    line: 'Veteran experience, emerging technology, purposeful entrepreneurship.',
    meta: ['Hosted by Christian Perez', 'thechrisgrey.com/podcast'],
  },
  'foundation-card.jpg': {
    layout: 'compact',
    eyebrow: 'The Altivum Foundation',
    title: ['Veteran scholarships', 'in AI, Cloud, Robotics', '& Cybersecurity.'],
    line: 'Scholarships cover the full cost of certifications, degrees and bootcamps.',
    meta: ['501(c)(3) nonprofit', 'thechrisgrey.com/foundation'],
    picture: { imagery: 'foundation', file: 'src/assets/foundation-hero-4x3.webp', position: '62% 50%' },
  },
  'beyond-the-assessment-card.jpg': {
    layout: 'compact',
    eyebrow: 'A book by Christian Perez',
    title: ['Beyond the', 'Assessment'],
    line: 'Leadership and resilience, drawn from Special Forces Assessment and Selection.',
    meta: ['Altivum Press', 'thechrisgrey.com/beyond-the-assessment'],
    picture: { imagery: 'book', file: 'src/assets/reading.jpeg', position: '50% 22%' },
  },
  'aws-card.jpg': {
    layout: 'compact',
    eyebrow: 'Community Builder · AI Engineering',
    title: ['Amazon', 'Web Services'],
    line: 'Production AI on Amazon Bedrock, Lambda and serverless architectures.',
    meta: ['Christian Perez', 'thechrisgrey.com/aws'],
    // AWS programme art in its own colours (IMAGERY.aws is `color` and `exempt`).
    picture: {
      imagery: 'aws',
      file: 'src/assets/aws-community-builder-hero-4x3.webp',
      position: '6% 50%',
      color: true,
    },
  },
  // Type-only: /claude's stock slot is empty, and /contact's studio portrait
  // is the photograph the site card already leads with.
  'claude-poster.jpg': {
    layout: 'poster',
    eyebrow: 'Applied AI Engineer',
    back: 'Claude',
    line: 'Production systems built with Claude, Anthropic’s AI.',
    meta: ['Christian Perez', 'thechrisgrey.com/claude'],
  },
  'blog-poster.jpg': {
    layout: 'poster',
    eyebrow: 'Blog',
    back: 'Essays &',
    front: 'Reflections',
    line: 'Long-form essays on leadership, technology, philosophy and history.',
    meta: ['By Christian Perez', 'thechrisgrey.com/blog'],
  },
  'links-poster.jpg': {
    layout: 'poster',
    eyebrow: '@thechrisgrey',
    back: 'All my',
    front: 'Links',
    line: 'The single hub for every place Christian Perez lives online.',
    meta: ['QDEV INC · Altivum · Podcast', 'thechrisgrey.com/links'],
  },
  'contact-poster.jpg': {
    layout: 'poster',
    eyebrow: 'Contact & Speaking',
    back: 'Let’s',
    front: 'Connect',
    line: 'Speaking engagements, podcast appearances, media interviews and consulting.',
    meta: ['Christian Perez', 'thechrisgrey.com/contact'],
  },
  'privacy-poster.jpg': {
    layout: 'poster',
    eyebrow: 'Site policy',
    back: 'Privacy',
    front: 'Policy',
    line: 'How thechrisgrey.com collects, uses and protects your information.',
    meta: ['Christian Perez', 'thechrisgrey.com/privacy'],
  },
};

/** The site's design tokens the cards use (src/index.css: band-signal, band-ink). */
export const TOKENS = {
  signal: { canvas: '#e3170a', ink: '#ffffff', muted: '#fff7f5', accent: '#0a0a0a' },
  ink: { canvas: '#0a0a0a', ink: '#f4f3ef', muted: '#a8a8a4', accent: '#ff3120', edge: '#5c5c5a' },
};

/** The self-hosted font files the site ships, embedded so the card needs no network. */
export const FONTS = [
  {
    family: 'Archivo',
    file: 'src/fonts/archivo-latin-wdth62-100-normal.woff2',
    descriptors: 'font-weight: 100 900; font-stretch: 62% 100%;',
  },
  {
    family: 'JetBrains Mono',
    file: 'node_modules/@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2',
    descriptors: 'font-weight: 100 800;',
  },
  {
    family: 'Instrument Serif',
    file: 'node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2',
    descriptors: 'font-weight: 400; font-style: italic;',
  },
];

export const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** A title line as HTML: escaped, with each '&' set as the serif accent. */
export const titleHtml = (line) => String(line).split('&').map(escapeHtml).join('<em class="amp">&amp;</em>');

const dataUri = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

/** The @font-face rules for FONTS, each file embedded. */
export const fontFaceCss = () =>
  FONTS.map(
    ({ family, file, descriptors }) =>
      `@font-face { font-family: '${family}'; src: url(${dataUri('font/woff2', readFileSync(resolve(ROOT, file)))}) format('woff2'); ${descriptors} font-display: block; }`,
  ).join('\n');

/**
 * The picture as a data URI: black and white with the site's contrast lift
 * (`grayscale contrast-[1.08]`) unless it is issuer art, PNG for the cutout
 * (its transparency is the composition), JPEG otherwise.
 */
export async function pictureUri(sharp, { file, frame, color }) {
  let image = sharp(resolve(ROOT, file)).resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true });
  if (!color) image = image.grayscale().linear(1.08, -(128 * 0.08));
  if (frame === 'cutout') return dataUri('image/png', await image.png().toBuffer());
  return dataUri('image/jpeg', await image.jpeg({ quality: 92 }).toBuffer());
}

const metaHtml = (meta) => `<p class="meta">${meta.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</p>`;

/** Shared head: fonts, reset and the voices (display, mono caption, serif line). */
function head(fontFaces, canvas) {
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${fontFaces}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: ${CARD.width}px; height: ${CARD.height}px; overflow: hidden; background: ${canvas}; }
.card { position: relative; width: ${CARD.width}px; height: ${CARD.height}px; overflow: hidden; }
.mono { font-family: 'JetBrains Mono'; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase; }
.amp { font-family: 'Instrument Serif'; font-style: italic; font-weight: 400; text-transform: none; letter-spacing: 0; }
.fit { position: absolute; width: max-content; white-space: nowrap; text-transform: uppercase; }
`;
}

/** The poster card's HTML: red field, two title lines around the picture, ink block. */
export function posterHtml(card, picture, fontFaces) {
  const t = TOKENS.signal;
  const frame = card.picture?.frame;
  return `${head(fontFaces, t.canvas)}
.card { background: ${t.canvas}; color: ${t.ink}; }
.word { font-family: 'Archivo'; font-stretch: 70%; font-weight: 900; line-height: 0.8; letter-spacing: -0.005em; color: ${t.ink}; }
.word .amp { color: ${t.accent}; font-size: 0.9em; }
.back { z-index: 1; }
.front { z-index: 3; }
.figure { position: absolute; z-index: 2; }
.figure.photo, .figure.artwork { overflow: hidden; }
.figure img { display: block; width: 100%; height: 100%; object-fit: ${frame === 'cutout' ? 'contain' : 'cover'};
  object-position: ${card.picture?.position ?? 'bottom'}; transform: scale(${card.picture?.zoom ?? 1});
  transform-origin: ${card.picture?.position ?? '50% 50%'}; }
.figure.photo { box-shadow: -16px -16px 0 0 ${t.accent}; }
.eyebrow { position: absolute; z-index: 4; left: 56px; top: 50px; font-size: 17px; color: ${t.ink}; }
.intro { position: absolute; z-index: 4; right: 0; bottom: 0; width: 420px; padding: 38px 48px 44px 40px;
  background: ${TOKENS.ink.canvas}; color: ${TOKENS.ink.ink}; }
.line { font-family: 'Instrument Serif'; font-style: italic; font-weight: 400; font-size: 33px; line-height: 1.08; }
.meta { margin-top: 22px; display: flex; flex-direction: column; gap: 7px; font-family: 'JetBrains Mono'; font-weight: 500;
  font-size: 15px; letter-spacing: 0.14em; text-transform: uppercase; color: ${TOKENS.ink.muted}; }
.meta span:last-child { color: ${TOKENS.ink.ink}; }
</style></head><body><div class="card" data-layout="poster" data-frame="${frame ?? 'none'}">
  <p class="eyebrow mono">${escapeHtml(card.eyebrow)}</p>
  <div class="fit word back" data-back>${titleHtml(card.back)}</div>
  ${picture ? `<div class="figure ${frame}" data-figure><img alt="" src="${picture}"></div>` : ''}
  ${card.front ? `<div class="fit word front" data-front>${titleHtml(card.front)}</div>` : ''}
  <div class="intro" data-intro><p class="line">${escapeHtml(card.line)}</p>${metaHtml(card.meta)}</div>
</div></body></html>`;
}

/** The compact card's HTML: ink band, eyebrow, display title, summary line, framed picture. */
export function compactHtml(card, picture, fontFaces) {
  const t = TOKENS.ink;
  return `${head(fontFaces, t.canvas)}
.card { background: ${t.canvas}; color: ${t.ink}; }
.eyebrow { position: absolute; left: 64px; top: 60px; display: flex; align-items: center; gap: 14px; font-size: 17px; color: ${t.accent}; }
.eyebrow::before { content: ''; width: 36px; height: 2px; background: ${t.accent}; }
.title { left: 64px; font-family: 'Archivo'; font-stretch: 78%; font-weight: 800; line-height: 0.86; letter-spacing: -0.035em; color: ${t.ink}; }
.title .amp { color: ${t.accent}; }
.line { position: absolute; left: 64px; width: 600px; font-family: 'Archivo'; font-stretch: 100%; font-weight: 400;
  font-size: 30px; line-height: 1.28; color: ${t.muted}; }
.meta { position: absolute; left: 64px; bottom: 58px; width: 600px; display: flex; justify-content: space-between; gap: 24px;
  padding-top: 16px; border-top: 1px solid ${t.edge}; font-family: 'JetBrains Mono'; font-weight: 500; font-size: 15px;
  letter-spacing: 0.14em; text-transform: uppercase; color: ${t.muted}; }
.meta span:last-child { color: ${t.ink}; }
.media { position: absolute; right: 64px; top: 64px; bottom: 64px; width: 400px; }
.block { position: absolute; left: -18px; top: -18px; width: 112px; height: 112px; background: ${t.accent}; }
.grid { position: absolute; left: 33%; top: 50%; right: -28px; bottom: -28px; background: color-mix(in oklab, ${t.ink} 28%, transparent);
  mask-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='28' height='28'%3E%3Cpath d='M14 10v8M10 14h8' stroke='%23000' stroke-width='1'/%3E%3C/svg%3E");
  mask-size: 28px 28px; }
.frame { position: absolute; inset: 0; overflow: hidden; }
.frame img { display: block; width: 100%; height: 100%; object-fit: cover; object-position: ${card.picture?.position ?? '50% 50%'}; }
</style></head><body><div class="card" data-layout="compact">
  <p class="eyebrow mono">${escapeHtml(card.eyebrow)}</p>
  <div class="fit title" data-title>${card.title.map(titleHtml).join('<br>')}</div>
  <p class="line" data-line>${escapeHtml(card.line)}</p>
  ${metaHtml(card.meta)}
  <div class="media"><div class="grid"></div><div class="block"></div><div class="frame"><img alt="" src="${picture}"></div></div>
</div></body></html>`;
}

/**
 * Lays the card out in the page once its fonts are in. Every type size comes
 * from a measured advance (nothing is guessed): a line is sized to fill its
 * width, capped so the composition keeps clear of the ink block and of the
 * card's edges.
 */
function layOutCard({ width: W, height: H, safe }) {
  const card = document.querySelector('.card');
  const sizeTo = (el, { width, height = Infinity, max = Infinity }) => {
    el.style.fontSize = '100px';
    const box = el.getBoundingClientRect();
    const size = Math.min(max, (100 * width) / box.width, (100 * height) / box.height);
    el.style.fontSize = `${size}px`;
    return size;
  };
  if (card.dataset.layout === 'compact') {
    const title = card.querySelector('[data-title]');
    const line = card.querySelector('[data-line]');
    const lines = title.querySelectorAll('br').length + 1;
    // Title fills the text column (600px) without crowding the line and caption below it.
    sizeTo(title, { width: 600, height: lines === 1 ? 170 : 92 * lines + 40, max: 150 });
    title.style.top = '108px';
    line.style.top = `${title.getBoundingClientRect().bottom + 30}px`;
    return;
  }
  const back = card.querySelector('[data-back]');
  const front = card.querySelector('[data-front]');
  const figure = card.querySelector('[data-figure]');
  const intro = card.querySelector('[data-intro]');
  const frame = card.dataset.frame;
  const inset = 56;
  // The first line spans the card under the eyebrow, as on the homepage.
  const backSize = sizeTo(back, { width: W - 2 * inset, height: front ? 220 : 300, max: front ? 290 : 330 });
  back.style.left = `${inset}px`;
  back.style.top = '92px';
  const backBox = back.getBoundingClientRect();
  if (front) {
    // The second line is the smaller poster line, kept clear of the ink block.
    // With a picture it stands on the bottom margin, the picture bridging the
    // two lines; without one it sits right under the first line, so the two
    // read as one title instead of leaving a dead red band between them.
    const frontSize = sizeTo(front, { width: W - intro.offsetWidth - inset - 32, max: backSize * 0.74 });
    front.style.left = `${inset}px`;
    if (figure) front.style.bottom = `${inset - 8}px`;
    else front.style.top = `${backBox.bottom + frontSize * 0.1}px`;
  }
  if (!figure) return;
  const room = (W - intro.offsetWidth) / 2;
  if (frame === 'cutout') {
    // The portrait stands on the bottom edge; its head rises into the lower
    // part of the first line, so the line still reads above it.
    const top = backBox.top + backBox.height * 0.42;
    const height = H - top;
    const width = height * (1200 / 1369);
    Object.assign(figure.style, {
      height: `${height}px`,
      width: `${width}px`,
      bottom: '0px',
      left: `${room - width / 2 + 30}px`,
    });
  } else {
    // A square window over the foot of the first line, the second line
    // crossing its lower edge, kept inside the safe area.
    const top = backBox.bottom - backBox.height * 0.24;
    const size = Math.min(frame === 'artwork' ? 300 : 340, H - safe - 4 - top);
    Object.assign(figure.style, {
      width: `${size}px`,
      height: `${size}px`,
      top: `${top}px`,
      left: `${room - size / 2 + 40}px`,
    });
  }
}

/** Every family in FONTS loaded in the page, or an error naming the one that did not. */
export async function assertFontsLoaded(page, file) {
  // A face loads only when text uses it, and not every card sets every voice:
  // ask for each one, so a missing file fails here rather than a later card.
  await page.evaluate(
    (fonts) =>
      Promise.all(fonts.map(({ family, italic }) => document.fonts.load(`${italic ? 'italic ' : ''}16px "${family}"`))),
    FONTS.map(({ family, descriptors }) => ({ family, italic: descriptors.includes('italic') })),
  );
  await page.evaluate(() => document.fonts.ready);
  const families = await page.evaluate(() =>
    [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
  );
  for (const { family } of FONTS) {
    if (!families.some((f) => f.replace(/"/g, '') === family)) throw new Error(`${file}: ${family} did not load`);
  }
}

/** The highest quality that stays near 150 KB (never over MAX_CARD_BYTES). */
async function encodeJpeg(sharp, png, file) {
  let jpeg;
  for (const quality of [90, 86, 82, 78, 74, 70]) {
    jpeg = await sharp(png).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
    if (jpeg.length <= 160 * 1024) break;
  }
  if (jpeg.length > MAX_CARD_BYTES)
    throw new Error(`${file}: ${Math.round(jpeg.length / 1024)}KB is over the card limit`);
  return jpeg;
}

/** Draws every CARD_ART entry into og-assets/ (or `outDir`) as a 1200x630 JPEG. */
async function drawCards(outDir = ASSETS) {
  // Imported here, not at the top: the build's copy step needs neither, and a
  // native binding that fails to load must not break the "&&"-chained build.
  const [{ default: puppeteer }, { default: sharp }] = await Promise.all([import('puppeteer'), import('sharp')]);
  const fontFaces = fontFaceCss();
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: CARD.width, height: CARD.height, deviceScaleFactor: 1 });
    mkdirSync(outDir, { recursive: true });
    for (const [file, card] of Object.entries(CARD_ART)) {
      const picture = card.picture ? await pictureUri(sharp, card.picture) : null;
      const html =
        card.layout === 'compact' ? compactHtml(card, picture, fontFaces) : posterHtml(card, picture, fontFaces);
      await page.setContent(html, { waitUntil: 'load' });
      await assertFontsLoaded(page, file);
      await page.evaluate(layOutCard, CARD);
      const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: CARD.width, height: CARD.height } });
      const jpeg = await encodeJpeg(sharp, png, file);
      const target = join(outDir, file);
      if (existsSync(target) && !readFileSync(target).equals(jpeg)) {
        console.warn(`  [og] WARN ${file} changed in place: give it a new file name so shared links re-scrape it`);
      }
      writeFileSync(target, jpeg);
      console.log(`  [og] drew ${file} (${Math.round(jpeg.length / 1024)}KB)`);
    }
  } finally {
    await browser.close();
  }
}

/** Copies each route's committed card into dist/og/, byte-for-byte. */
function copyCards() {
  mkdirSync(DIST_OG, { recursive: true });
  for (const path of Object.keys(OG_CARDS)) {
    const file = fileForPath(path);
    const bytes = readFileSync(join(ASSETS, file));
    writeFileSync(join(DIST_OG, file), bytes);
    console.log(`  [og] ok ${path} -> dist/og/${file} (${Math.round(bytes.length / 1024)}KB)`);
  }
  console.log(`[og] Copied ${Object.keys(OG_CARDS).length} OG cards.`);
}

// Run only when invoked directly (so the exports can be imported by a test).
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly && process.argv[2] === '--draw') {
  // `--draw [outDir]`: drawing the committed cards is a deliberate, attended
  // step, so it fails loudly. An outDir previews them without touching og-assets/.
  drawCards(process.argv[3] ? resolve(process.argv[3]) : ASSETS).catch((err) => {
    console.error('[og] drawing the cards failed:', err);
    process.exit(1);
  });
} else if (invokedDirectly) {
  try {
    copyCards();
  } catch (err) {
    // Best-effort: never break the build.
    console.warn('[og] WARN copying the OG cards failed:', err && err.message ? err.message : err);
    process.exit(0);
  }
}
