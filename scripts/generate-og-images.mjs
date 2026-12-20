/* global document -- layOutPoster and the font check run inside the headless page (page.evaluate). */
/**
 * Build-time Open Graph image generator (site-audit rec #5).
 *
 * Renders a branded 1200x630 social-share card per route into dist/og/<slug>.png,
 * so every shared link unfurls with a distinct, on-brand card instead of one
 * generic image. Runs AFTER `vite build` (dist/ must exist), BEFORE prerender so
 * the files are present when the crawl serializes each route's <meta og:image>.
 *
 * Pipeline: satori renders the card to SVG with glyphs embedded as vector PATHS
 * (so no font is needed at raster time), then sharp rasterizes SVG -> PNG. sharp
 * is already a dependency (vite-plugin-image-optimizer); only satori is new.
 *
 * Design: "editorial wordmark" — ink black, signal red accent, no photo.
 * red uppercase eyebrow (category) -> large semibold title -> red block;
 * name + role and the domain along the bottom. No emojis (project rule).
 *
 * Poster cards: the home and /podcast cards are the site's poster heroes at
 * share size (POSTER_CARDS below): a signal-red field, the name in two lines of
 * Archivo at 70% width and weight 900, the first behind a black-and-white
 * picture and the second in front of it, and an ink block with the line and the
 * domain. `node scripts/generate-og-images.mjs --posters` draws them in headless
 * Chrome (satori cannot set a variable font's width axis) with the site's own
 * self-hosted font files, and writes 1200x630 JPEGs into og-assets/, which are
 * committed and copied byte-for-byte like any `asset` card. Re-run it when the
 * portrait, the cover art or the copy changes, look at the result, and give the
 * file a new name so X scrapes it afresh (see OG_CARDS['/']).
 *
 * SAFETY: like prerender, this step is best-effort. main() catches everything and
 * exits 0 so a generation failure degrades to the shared /og.png fallback rather
 * than breaking the "&&"-chained build / Amplify deploy.
 *
 * The card copy lives in OG_CARDS keyed by route path. The frontend derives the
 * matching `/og/<slug>.png` URL from the same path set via src/utils/ogCards.ts;
 * a drift test keeps the two in sync.
 */
import { readFileSync, mkdirSync, realpathSync, writeFileSync } from 'fs';
import { dirname, resolve, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import satori from 'satori';
import sharp from 'sharp';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const ASSETS = resolve(__dirname, 'og-assets');
const DIST_OG = resolve(__dirname, '../dist/og');

const fontLight = readFileSync(join(ASSETS, 'Barlow-Light.ttf'));
const fontSemi = readFileSync(join(ASSETS, 'Barlow-SemiBold.ttf'));

const SITE = 'thechrisgrey.com';

// Palette (mirrors the @theme block in src/index.css).
const C = {
  dark: '#0a0a0a',
  gradMid: '#0a0a0a',
  gradEnd: '#161616',
  gold: '#ff3120',
  silver: '#a8a8a4',
  text: '#f4f3ef',
  white: '#FFFFFF',
};

// Per-route card copy. eyebrow = uppercase category; title = a punchy headline
// (NOT the raw SEO <title>). Keyed by route path; the slug is derived below.
// Keep this set in sync with src/utils/ogCards.ts (drift test enforces it).
export const OG_CARDS = {
  // Home ships a committed poster card (og-assets/home-poster.jpg, drawn by
  // `--posters` from POSTER_CARDS) rather than a rendered wordmark: the
  // site-wide share card is the one place a face beats type. The file has a
  // new name each time the card changes ON PURPOSE - X caches a card scrape
  // per image URL (its cache of /og/home.png was an imageless scrape from the
  // migration window, and /og/home-hero.png showed the retired brand), and a
  // new URL is the only reliable re-scrape trigger.
  '/': { asset: 'home-poster.jpg' },
  '/about': { eyebrow: 'ABOUT', title: 'From Special Forces medic to AI engineer.' },
  '/altivum': { eyebrow: 'ALTIVUM INC', title: 'Mission-driven technology, built to serve.' },
  '/foundation': { eyebrow: 'THE ALTIVUM FOUNDATION', title: 'Veteran scholarships in cloud, AI & robotics.' },
  // Committed cards, like '/' above: these two are the pages people share
  // standalone. /podcast is a poster card around the show's cover art (drawn
  // by `--posters`, new file name for the same reason as home); the book card
  // composites the cover at full fidelity.
  '/podcast': { asset: 'podcast-poster.jpg' },
  '/beyond-the-assessment': { asset: 'beyond-the-assessment-hero.png' },
  '/aws': { eyebrow: 'AMAZON WEB SERVICES', title: 'Community Builder. 12× AWS Certified.' },
  '/claude': { eyebrow: 'CLAUDE', title: 'Applied AI engineering with Anthropic’s Claude.' },
  '/blog': { eyebrow: 'BLOG', title: 'Field notes on AI, cloud, and leadership.' },
  '/links': { eyebrow: 'LINKS', title: 'Find me across the web.' },
  '/contact': { eyebrow: 'CONTACT & SPEAKING', title: 'Work with me — or book me to speak.' },
  '/privacy': { eyebrow: 'PRIVACY', title: 'How thechrisgrey.com handles your data.' },
};

/**
 * Route path -> the file served under /og/. A committed card keeps its asset's
 * name (so renaming the asset is what changes the URL); a rendered card is
 * `<path with slashes folded to hyphens>.png` ('/aws' -> 'aws.png').
 * Mirrored by `ogFileForPath` in src/utils/ogCards.ts (drift test).
 */
export function fileForPath(path) {
  const card = OG_CARDS[path];
  if (card?.asset) return card.asset;
  return `${path.replace(/^\//, '').replace(/\//g, '-')}.png`;
}

// --- Poster cards (`--posters`) ----------------------------------------------

/**
 * The poster cards, drawn from the site's own pictures and fonts. `back` sits
 * behind the picture and `front` crosses in front of it, as in HomeHero and
 * PosterHero; `line` is the serif sentence in the ink block and `meta` the mono
 * caption under it.
 */
export const POSTER_CARDS = {
  'home-poster.jpg': {
    back: 'Christian',
    front: 'Perez',
    picture: { file: 'src/assets/portrait-cutout-1200.webp', kind: 'cutout' },
    // HomeHero's edge label and serif line.
    edge: 'Founder · Green Beret · Builder',
    line: 'A life in service, applied to systems.',
    meta: ['Founder & CEO, QDEV INC', 'thechrisgrey.com'],
  },
  'podcast-poster.jpg': {
    back: 'The Vector',
    front: 'Podcast',
    picture: { file: 'src/assets/vector-podcast-cover.jpg', kind: 'artwork' },
    // The page's own eyebrow and, in short, its summary (AEO_SUMMARIES['/podcast']).
    edge: 'Podcast · Est. 2025',
    line: 'Veteran experience, emerging technology, purposeful entrepreneurship.',
    meta: ['Hosted by Christian Perez', 'thechrisgrey.com/podcast'],
  },
};

/** The site's design tokens the cards use (src/index.css: band-signal, band-ink). */
const POSTER = { signal: '#e3170a', ink: '#0a0a0a', paper: '#f3f2ee', muted: '#a8a8a4' };

/** The self-hosted font files the site ships, embedded so the card needs no network. */
const POSTER_FONTS = [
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

const escapeHtml = (text) =>
  String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const dataUri = (mime, bytes) => `data:${mime};base64,${Buffer.from(bytes).toString('base64')}`;

/** The picture as a black-and-white PNG data URI (the site shows photographs and cover art in black and white). */
async function posterPicture({ file }) {
  const png = await sharp(resolve(ROOT, file))
    .grayscale()
    .linear(1.08, -(128 * 0.08))
    .png()
    .toBuffer();
  return dataUri('image/png', png);
}

/** The card's HTML: 1200x630, every asset inline. */
export function posterHtml(card, pictureUri, fontFaces) {
  const isCutout = card.picture.kind === 'cutout';
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
${fontFaces}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; background: ${POSTER.signal}; }
.card { position: relative; width: 1200px; height: 630px; overflow: hidden; background: ${POSTER.signal}; color: #fff; }
.word { position: absolute; width: max-content; font-family: 'Archivo'; font-stretch: 70%; font-weight: 900; text-transform: uppercase;
  line-height: 0.8; white-space: nowrap; letter-spacing: -0.005em; color: #fff; }
.back { z-index: 1; }
.front { z-index: 3; }
.figure { position: absolute; z-index: 2; }
.figure img { display: block; width: 100%; height: 100%; object-fit: ${isCutout ? 'contain' : 'cover'}; object-position: bottom; }
.edge { position: absolute; z-index: 4; left: 40px; top: 40px; font-family: 'JetBrains Mono'; font-weight: 500;
  font-size: 15px; letter-spacing: 0.14em; text-transform: uppercase; color: #fff; }
.intro { position: absolute; z-index: 4; right: 0; bottom: 0; width: 380px; padding: 34px 36px 32px; background: ${POSTER.ink}; color: ${POSTER.paper}; }
.line { font-family: 'Instrument Serif'; font-style: italic; font-weight: 400; font-size: 34px; line-height: 1.08; }
.meta { margin-top: 22px; display: flex; flex-direction: column; gap: 6px; font-family: 'JetBrains Mono'; font-weight: 500;
  font-size: 14px; letter-spacing: 0.14em; text-transform: uppercase; color: ${POSTER.muted}; }
.meta span:last-child { color: ${POSTER.paper}; }
</style></head><body><div class="card">
  <p class="edge">${escapeHtml(card.edge)}</p>
  <div class="word back" data-fit="back">${escapeHtml(card.back)}</div>
  <div class="figure" data-figure><img alt="" src="${pictureUri}"></div>
  <div class="word front" data-fit="front">${escapeHtml(card.front)}</div>
  <div class="intro"><p class="line">${escapeHtml(card.line)}</p>
    <p class="meta">${card.meta.map((m) => `<span>${escapeHtml(m)}</span>`).join('')}</p></div>
</div></body></html>`;
}

/**
 * Lays the card out in the page once its fonts are in: each word is sized to a
 * share of the card's width from its measured advance (nothing is guessed), the
 * picture stands between them, and the front word crosses the picture's foot.
 */
function layOutPoster(kind) {
  const W = 1200;
  const H = 630;
  const fit = (el, width) => {
    el.style.fontSize = '100px';
    el.style.fontSize = `${(100 * width) / el.getBoundingClientRect().width}px`;
  };
  const back = document.querySelector('[data-fit="back"]');
  const front = document.querySelector('[data-fit="front"]');
  const figure = document.querySelector('[data-figure]');
  // The first line spans the card under the edge caption, as on the homepage.
  fit(back, W - 80);
  back.style.left = '40px';
  back.style.top = '84px';
  const backBox = back.getBoundingClientRect();
  if (kind === 'cutout') {
    // The portrait stands on the bottom edge; its head rises into the lower
    // part of the first line, so the line still reads above it.
    const top = backBox.top + backBox.height * 0.42;
    const height = H - top;
    figure.style.height = `${height}px`;
    figure.style.width = `${height * (1200 / 1369)}px`;
    figure.style.left = `${(W - 380) / 2 - (height * (1200 / 1369)) / 2 + 30}px`;
    figure.style.bottom = '0px';
    fit(front, 520);
    front.style.left = '40px';
    front.style.bottom = '36px';
  } else {
    // Cover art: a square that covers the foot of the first line, as on
    // /podcast's poster, with the second line crossing its lower edge.
    const size = 300;
    figure.style.width = `${size}px`;
    figure.style.height = `${size}px`;
    figure.style.left = `${(W - 380) / 2 - size / 2 + 30}px`;
    figure.style.top = `${backBox.bottom - backBox.height * 0.22}px`;
    fit(front, 600);
    front.style.left = '40px';
    front.style.bottom = '36px';
  }
}

/** Draws every POSTER_CARDS entry into og-assets/ as a 1200x630 JPEG of about 150 KB. */
async function renderPosters() {
  const { default: puppeteer } = await import('puppeteer');
  const fontFaces = POSTER_FONTS.map(
    ({ family, file, descriptors }) =>
      `@font-face { font-family: '${family}'; src: url(${dataUri('font/woff2', readFileSync(resolve(ROOT, file)))}) format('woff2'); ${descriptors} font-display: block; }`,
  ).join('\n');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-gpu', '--font-render-hinting=none'],
  });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
    for (const [file, card] of Object.entries(POSTER_CARDS)) {
      await page.setContent(posterHtml(card, await posterPicture(card.picture), fontFaces), { waitUntil: 'load' });
      await page.evaluate(() => document.fonts.ready);
      const families = await page.evaluate(() =>
        [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family),
      );
      for (const { family } of POSTER_FONTS) {
        if (!families.some((f) => f.replace(/"/g, '') === family)) throw new Error(`${file}: ${family} did not load`);
      }
      await page.evaluate(layOutPoster, card.picture.kind);
      const png = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
      // The highest quality that stays near 150 KB: social crawlers fetch the
      // card on every share, and some (Facebook, LinkedIn) skip slow images.
      let jpeg;
      for (const quality of [90, 86, 82, 78, 74, 70]) {
        jpeg = await sharp(png).jpeg({ quality, mozjpeg: true, chromaSubsampling: '4:2:0' }).toBuffer();
        if (jpeg.length <= 160 * 1024) break;
      }
      writeFileSync(join(ASSETS, file), jpeg);
      console.log(`  [og] poster ${file} (${Math.round(jpeg.length / 1024)}KB)`);
    }
  } finally {
    await browser.close();
  }
}

// --- satori VDOM (plain objects; no JSX needed in a .mjs build script) --------
const el = (type, style, children) => ({ type, props: { style, ...(children !== undefined ? { children } : {}) } });

function card({ eyebrow, title }) {
  return el(
    'div',
    {
      width: '1200px',
      height: '630px',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '80px 84px',
      backgroundColor: C.dark,
      backgroundImage: `linear-gradient(135deg, ${C.dark} 0%, ${C.gradMid} 55%, ${C.gradEnd} 100%)`,
      fontFamily: 'Barlow',
      color: C.text,
    },
    [
      // Top: eyebrow -> title -> gold rule
      el('div', { display: 'flex', flexDirection: 'column' }, [
        el('div', { fontSize: '26px', fontWeight: 600, letterSpacing: '5px', color: C.gold }, eyebrow),
        el(
          'div',
          {
            fontSize: '76px',
            fontWeight: 600,
            lineHeight: 1.04,
            letterSpacing: '-2px',
            marginTop: '30px',
            maxWidth: '1000px',
            color: C.text,
          },
          title,
        ),
        el('div', { width: '96px', height: '10px', backgroundColor: C.gold, marginTop: '38px' }),
      ]),
      // Bottom: name + role (left), domain (right)
      el('div', { display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }, [
        el('div', { display: 'flex', flexDirection: 'column' }, [
          el('div', { fontSize: '33px', fontWeight: 600, color: C.white }, 'Christian Perez'),
          el(
            'div',
            { fontSize: '23px', fontWeight: 300, color: C.silver, marginTop: '6px' },
            'Founder & CEO, QDEV INC and Altivum Inc',
          ),
        ]),
        el('div', { fontSize: '24px', fontWeight: 600, color: C.gold }, SITE),
      ]),
    ],
  );
}

export async function renderCard(content) {
  const svg = await satori(card(content), {
    width: 1200,
    height: 630,
    fonts: [
      { name: 'Barlow', data: fontLight, weight: 300, style: 'normal' },
      { name: 'Barlow', data: fontSemi, weight: 600, style: 'normal' },
    ],
  });
  return sharp(Buffer.from(svg)).png({ compressionLevel: 9 }).toBuffer();
}

async function generateAll() {
  mkdirSync(DIST_OG, { recursive: true });
  let ok = 0;
  for (const [path, content] of Object.entries(OG_CARDS)) {
    const file = fileForPath(path);
    // An `asset` entry is a pre-made card committed under og-assets/ - copied
    // byte-for-byte, never re-rendered, so the shipped image is exactly the
    // reviewed one.
    const bytes = content.asset ? readFileSync(join(ASSETS, content.asset)) : await renderCard(content);
    writeFileSync(join(DIST_OG, file), bytes);
    ok += 1;
    console.log(`  [og] ok ${path} -> dist/og/${file} (${Math.round(bytes.length / 1024)}KB)`);
  }
  console.log(`[og] Generated ${ok} OG cards.`);
}

// `--sample <routePath> <outFile>` renders a single card anywhere (used to
// preview the design without a full build). `--posters` redraws the committed
// poster cards in og-assets/. Otherwise generates all into dist/og.
async function main() {
  const args = process.argv.slice(2);
  if (args[0] === '--posters') {
    await renderPosters();
    return;
  }
  if (args[0] === '--sample') {
    const [, routePath, outFile] = args;
    const content = OG_CARDS[routePath] || OG_CARDS['/'];
    const png = await renderCard(content);
    writeFileSync(outFile, png);
    console.log(`[og] sample ${routePath} -> ${outFile} (${Math.round(png.length / 1024)}KB)`);
    return;
  }
  await generateAll();
}

// Run only when invoked directly (so the exports can be imported by a test).
const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly && process.argv[2] === '--posters') {
  // Drawing the committed cards is a deliberate, attended step: fail loudly.
  main().catch((err) => {
    console.error('[og] poster cards failed:', err);
    process.exit(1);
  });
} else if (invokedDirectly) {
  main().catch((err) => {
    // Best-effort: never break the build. Degrades to the shared /og.png fallback.
    console.warn(
      '[og] WARN OG image generation failed — falling back to /og.png:',
      err && err.message ? err.message : err,
    );
    process.exit(0);
  });
}
