import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFS, drawnRecord, essayBodyHtml, readDrawnRecord } from './draw-pdfs.mjs';
import { CONTACT, ESSAYS, FACT_SHEET, SPEAKING } from './pdf-content/documents.mjs';
import { AWS_CERTIFICATIONS } from '../src/data/awsCertifications';
import { ARMY_SERVICE } from '../src/data/biography';
import { CONTACT_CHANNELS } from '../src/data/contact';
import { TALKS } from '../src/data/talks';

const fact = (term) => FACT_SHEET.facts.find(([name]) => name === term)?.[1];
const publicPdfs = () =>
  readdirSync('public', { recursive: true })
    .filter((path) => path.endsWith('.pdf'))
    .map((path) => join('public', path));

describe('the PDFs the site serves', () => {
  it('are all drawn by draw-pdfs.mjs, so none ships unstyled', () => {
    expect(publicPdfs().sort()).toEqual(PDFS.map(({ out }) => out).sort());
  });

  it('match their words: after a change in pdf-content, run draw-pdfs.mjs and build-press-kit-zip.mjs', () => {
    expect(readDrawnRecord()).toEqual(drawnRecord());
  });

  it('carry a title for the reader’s window and tags for a screen reader', () => {
    for (const { out } of PDFS) {
      const pdf = readFileSync(out, 'latin1');
      expect(pdf, out).toMatch(/\/Title \(/);
      expect(pdf, out).toMatch(/\/MarkInfo/);
      expect(pdf, out).toMatch(/\/Lang \(en/);
    }
  });

  it('state the service, certifications, talk and contact details the site states', () => {
    const { start, end, specialForcesYears } = ARMY_SERVICE;
    const words = { 5: 'five', 10: 'ten' };
    expect(fact('Army')).toBe(`${start}–${end}, ${words[specialForcesYears]} years in Special Forces`);
    expect(SPEAKING.intro).toContain(
      `${words[end - start]} years in the U.S. Army, ${words[specialForcesYears]} of them in Special Forces`,
    );
    expect(fact('AWS')).toContain(`${AWS_CERTIFICATIONS.length} AWS certifications`);
    expect(SPEAKING.recent).toEqual({ title: TALKS[0].title, detail: `${TALKS[0].audience}, ${TALKS[0].year}` });
    expect(JSON.stringify(CONTACT_CHANNELS)).toContain(CONTACT.email);
    expect(JSON.stringify(CONTACT_CHANNELS)).toContain(CONTACT.phone);
  });

  it('sets essay Markdown as headings, lists, quotes and escaped paragraphs', () => {
    expect(essayBodyHtml('## A & B\n\nText <b>\n\n- one\n- two\n\n> “Q”')).toBe(
      '<h2>A &amp; B</h2>\n<p>Text &lt;b&gt;</p>\n<ul><li>one</li><li>two</li></ul>\n<blockquote><p>“Q”</p></blockquote>',
    );
    expect(ESSAYS).toHaveLength(2);
  });
});
