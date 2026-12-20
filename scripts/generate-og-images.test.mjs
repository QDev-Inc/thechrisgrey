import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';
import {
  CARD_ART,
  OG_CARDS,
  compactHtml,
  escapeHtml,
  fileForPath,
  posterHtml,
  titleHtml,
} from './generate-og-images.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * IMAGERY as text (imagery.ts imports `?responsive` files, which only Vite
 * resolves): each entry's file and the photograph it is cut from.
 */
function readImagery() {
  const src = readFileSync(resolve(ROOT, 'src/data/imagery.ts'), 'utf-8');
  const files = Object.fromEntries(
    [...src.matchAll(/^import (\w+) from '\.\.\/assets\/([^?']+)\?responsive';/gm)].map(([, name, file]) => [
      name,
      `src/assets/${file}`,
    ]),
  );
  const block = src.match(/export const IMAGERY: Imagery = \{([\s\S]*?)\n\};/);
  if (!block) throw new Error('Could not locate IMAGERY in src/data/imagery.ts');
  const entries = {};
  for (const [, key, body] of block[1].matchAll(/^ {2}(\w+): \{([\s\S]*?)^ {2}\},/gm)) {
    entries[key] = {
      file: files[body.match(/src: (\w+),/)[1]],
      photograph: body.match(/photograph: '([\w-]+)'/)?.[1] ?? null,
      color: /color: true/.test(body),
    };
  }
  return entries;
}

const copyOf = (card) => [card.eyebrow, card.back, card.front, ...(card.title ?? []), card.line, ...card.meta];

describe('OG card art', () => {
  it('draws exactly the cards the routes serve', () => {
    const served = Object.keys(OG_CARDS).map(fileForPath);
    expect(Object.keys(CARD_ART).sort()).toEqual([...new Set(served)].sort());
  });

  it('gives every card an eyebrow, a title, a line and a caption ending in the page address', () => {
    for (const [path, { asset }] of Object.entries(OG_CARDS)) {
      const card = CARD_ART[asset];
      expect(card.eyebrow, asset).toBeTruthy();
      expect(card.layout === 'compact' ? card.title.length : card.back, asset).toBeTruthy();
      expect(card.line, asset).toBeTruthy();
      expect(card.meta.at(-1), asset).toBe(`thechrisgrey.com${path === '/' ? '' : path}`);
    }
  });

  it('shows each page’s own IMAGERY picture, in its own colours only when the page does', () => {
    const imagery = readImagery();
    for (const [file, { picture }] of Object.entries(CARD_ART)) {
      if (!picture) continue;
      const entry = imagery[picture.imagery];
      expect(entry, `${file}: IMAGERY.${picture.imagery}`).toBeDefined();
      expect(picture.file, file).toBe(entry.file);
      expect(Boolean(picture.color), `${file} colour`).toBe(entry.color);
    }
  });

  it('never leads two cards with one photograph (issuer art in its own colours aside)', () => {
    const imagery = readImagery();
    const seen = new Map();
    for (const [file, { picture }] of Object.entries(CARD_ART)) {
      const photograph = picture && !picture.color ? imagery[picture.imagery].photograph : null;
      if (!photograph) continue;
      expect(seen.get(photograph), `${file} repeats the ${photograph} photograph`).toBeUndefined();
      seen.set(photograph, file);
    }
  });

  it('brands the site card as the homepage does, never with "Operator"', () => {
    // HomeHero as text (it is a TSX component): its edge label and serif line
    // are the card's eyebrow and line, so the card and the hero cannot drift.
    const hero = readFileSync(resolve(ROOT, 'src/components/home/HomeHero.tsx'), 'utf-8');
    const heroText = (cls) => hero.match(new RegExp(`className="[^"]*${cls}[^"]*"[^>]*>\\s*([^<{]+?)\\s*<`))?.[1];
    const site = CARD_ART[fileForPath('/')];
    expect(heroText('vertical-label')).toBeTruthy();
    expect(site.eyebrow).toBe(heroText('vertical-label'));
    expect(hero).toContain(site.line);
    expect(site.meta[0]).toContain('QDEV INC');
    expect(hero).toContain('QDEV INC');
    for (const [file, card] of Object.entries(CARD_ART)) {
      for (const text of copyOf(card).filter(Boolean)) expect(text, file).not.toMatch(/operator/i);
    }
  });
});

describe('OG card markup', () => {
  const fonts = '/* fonts */';

  it('escapes copy and sets each title ampersand in the serif accent', () => {
    expect(escapeHtml(`<b>"x" & 'y'</b>`)).toBe('&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;');
    expect(titleHtml('Essays & <i>')).toBe('Essays <em class="amp">&amp;</em> &lt;i&gt;');
  });

  it('draws a poster without a picture as the red field, the title and the ink block alone', () => {
    const html = posterHtml(CARD_ART['claude-poster.jpg'], null, fonts);
    expect(html).toContain('data-back');
    expect(html).not.toContain('data-figure');
    expect(html).not.toContain('data-front');
    expect(html).toContain('thechrisgrey.com/claude');
  });

  it('draws a poster picture in its frame between the two title lines', () => {
    const html = posterHtml(CARD_ART['about-poster.jpg'], 'data:image/jpeg;base64,AA==', fonts);
    const order = ['data-back', 'data-figure', 'data-front'].map((marker) => html.indexOf(marker));
    expect(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1]))).toBe(true);
    expect(html).toContain('class="figure photo"');
  });

  it('draws a compact card with its title lines, line, caption and framed picture', () => {
    const html = compactHtml(CARD_ART['foundation-card.jpg'], 'data:image/jpeg;base64,AA==', fonts);
    expect(html).toContain(
      'Veteran scholarships<br>in AI, Cloud, Robotics<br><em class="amp">&amp;</em> Cybersecurity.',
    );
    expect(html).toContain('<div class="frame"><img alt="" src="data:image/jpeg;base64,AA=="></div>');
    expect(html).toContain('<span>501(c)(3) nonprofit</span><span>thechrisgrey.com/foundation</span>');
  });
});
