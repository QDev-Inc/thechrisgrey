import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

/**
 * src/fonts/archivo-latin-wdth62-100-normal.woff2 is fontsource's Archivo cut
 * to the widths the site sets (the command is beside its @font-face in
 * src/index.css). These tests hold the cut to that range and to the source's
 * vertical metrics and glyph set, which the metric-matched fallback faces are
 * sized from, so a fontsource update that changes either fails here until the
 * file is regenerated.
 */

const ROOT = resolve(__dirname, '../..');
const INSTANCE = resolve(ROOT, 'src/fonts/archivo-latin-wdth62-100-normal.woff2');
const SOURCE = resolve(ROOT, 'node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2');

/** The WOFF2 known-table tags, by their 6-bit index (WOFF2 spec, 5.1). */
// Written with '_' for the trailing space of 'cvt ', 'CFF ' and 'SVG '.
const KNOWN_TAGS = (
  'cmap head hhea hmtx maxp name OS/2 post cvt_ fpgm glyf loca prep CFF_ VORG EBDT EBLC gasp hdmx kern LTSH PCLT ' +
  'VDMX vhea vmtx BASE GDEF GPOS GSUB EBSC JSTF MATH CBDT CBLC COLR CPAL SVG_ sbix acnt avar bdat bloc bsln cvar ' +
  'fdsc feat fmtx fvar gvar hsty just lcar mort morx opbd prop trak Zapf Silf Glat Gloc Feat Sill'
)
  .split(' ')
  .map((tag) => tag.replace('_', ' '));

/** The untransformed tables of a WOFF2 file, by tag. */
function woff2Tables(file: string): Map<string, Buffer> {
  const bytes = readFileSync(file);
  expect(bytes.toString('latin1', 0, 4)).toBe('wOF2');
  const numTables = bytes.readUInt16BE(12);
  const compressedLength = bytes.readUInt32BE(20);
  let offset = 48;

  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i += 1) {
      const byte = bytes[offset++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error('bad UIntBase128');
  };

  const entries: { tag: string; length: number }[] = [];
  for (let i = 0; i < numTables; i += 1) {
    const flags = bytes[offset++];
    let tag: string;
    if ((flags & 0x3f) === 0x3f) {
      tag = bytes.toString('latin1', offset, offset + 4);
      offset += 4;
    } else {
      tag = KNOWN_TAGS[flags & 0x3f];
    }
    const version = flags >> 6;
    const origLength = base128();
    // glyf and loca are transformed at version 0; every other table at any other version.
    const transformed = tag === 'glyf' || tag === 'loca' ? version === 0 : version !== 0;
    const length = transformed ? base128() : origLength;
    entries.push({ tag, length });
  }

  const stream = brotliDecompressSync(bytes.subarray(offset, offset + compressedLength));
  const tables = new Map<string, Buffer>();
  let at = 0;
  for (const { tag, length } of entries) {
    tables.set(tag, stream.subarray(at, at + length));
    at += length;
  }
  return tables;
}

const fixed = (table: Buffer, at: number) => table.readInt32BE(at) / 65536;

function axes(tables: Map<string, Buffer>) {
  const fvar = tables.get('fvar')!;
  const first = fvar.readUInt16BE(4);
  const count = fvar.readUInt16BE(8);
  const size = fvar.readUInt16BE(10);
  return Object.fromEntries(
    Array.from({ length: count }, (_, i) => {
      const at = first + i * size;
      return [fvar.toString('latin1', at, at + 4), [fixed(fvar, at + 4), fixed(fvar, at + 8), fixed(fvar, at + 12)]];
    }),
  );
}

function metrics(tables: Map<string, Buffer>) {
  const hhea = tables.get('hhea')!;
  const os2 = tables.get('OS/2')!;
  return {
    unitsPerEm: tables.get('head')!.readUInt16BE(18),
    ascender: hhea.readInt16BE(4),
    descender: hhea.readInt16BE(6),
    lineGap: hhea.readInt16BE(8),
    typoAscender: os2.readInt16BE(68),
    typoDescender: os2.readInt16BE(70),
    winAscent: os2.readUInt16BE(74),
    winDescent: os2.readUInt16BE(76),
    glyphs: tables.get('maxp')!.readUInt16BE(4),
  };
}

describe('the Archivo cut', () => {
  const instance = woff2Tables(INSTANCE);
  const source = woff2Tables(SOURCE);

  it('starts from the fontsource file it was cut from (62% to 125%)', () => {
    expect(axes(source)).toEqual({ wght: [100, 600, 900], wdth: [62, 100, 125] });
  });

  it('keeps every weight and the widths from 62% to 100%, the range its @font-face declares', () => {
    expect(axes(instance)).toEqual({ wght: [100, 600, 900], wdth: [62, 100, 100] });
    const css = readFileSync(resolve(ROOT, 'src/index.css'), 'utf8');
    const face = css.match(/@font-face\s*{[^}]*'Archivo Variable'[^}]*}/)![0];
    expect(face).toMatch(/font-stretch:\s*62% 100%;/);
    expect(face).toContain("url('./fonts/archivo-latin-wdth62-100-normal.woff2')");
  });

  it('keeps the vertical metrics the fallback faces are matched to, and every glyph', () => {
    expect(metrics(instance)).toEqual(metrics(source));
    expect(metrics(instance)).toMatchObject({ unitsPerEm: 1000, ascender: 878, descender: -210 });
  });

  it('is the smaller file', () => {
    expect(readFileSync(INSTANCE).length).toBeLessThan(readFileSync(SOURCE).length * 0.75);
  });
});
