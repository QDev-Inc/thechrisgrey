import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { PRESS_KIT_DIR, PRESS_KIT_ZIP, pressKitFiles } from './build-press-kit-zip.mjs';
import { buildZip, readZipDirectory } from './lib/zip.js';
import { AWS_CERTIFICATIONS } from '../src/data/awsCertifications';
import { ARMY_SERVICE } from '../src/data/biography';

/**
 * The press kit is served file by file (llms.txt lists each one) and as one
 * archive (/contact, /about): both must carry the same, current facts.
 */
const files = pressKitFiles();
const read = (path) => readFileSync(join(PRESS_KIT_DIR, path), 'utf8');

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
  'twenty',
];

describe('the press kit', () => {
  it('names every file so an agent can fetch it by a plain URL: no spaces, no "@", lowercase', () => {
    expect(files.length).toBeGreaterThan(0);
    for (const path of files.filter((name) => name !== 'README.txt')) expect(path).toMatch(/^[a-z0-9][a-z0-9./-]*$/);
  });

  it('holds exactly the folder’s files in press-kit.zip, byte for byte', () => {
    const archived = readZipDirectory(readFileSync(PRESS_KIT_ZIP));
    expect(archived.map((entry) => entry.name)).toEqual(files.map((path) => `press-kit/${path}`));
    for (const entry of archived) {
      const data = readFileSync(join(PRESS_KIT_DIR, entry.name.slice('press-kit/'.length)));
      expect({ name: entry.name, crc: entry.crc, size: entry.size }).toEqual({
        name: entry.name,
        crc: crc32(data),
        size: data.length,
      });
    }
  });

  it('lists in its README exactly the files it holds', () => {
    const tree = read('README.txt').match(/^press-kit\/\n([\s\S]*?)\n\n/m)?.[1] ?? '';
    const named = [];
    let folder = '';
    for (const line of tree.split('\n')) {
      const name = line.replace(/^[│├└─\s]+/, '').split(/\s+/)[0];
      if (!name) continue;
      if (name.endsWith('/')) folder = name;
      else named.push(/^[│ ]{4}/.test(line) ? `${folder}${name}` : name);
    }
    expect(named.sort()).toEqual(files);
  });

  it('states the AWS certification count the site holds (awsCertifications.ts), and no other', () => {
    const count = AWS_CERTIFICATIONS.length;
    for (const bio of ['bios/bio-short.txt', 'bios/bio-long.txt']) {
      const text = read(bio);
      const stated = [...text.matchAll(/\b(\d+|[a-z]+)\s+AWS certifications\b/gi)].map(([, n]) =>
        /^\d+$/.test(n) ? Number(n) : NUMBER_WORDS.indexOf(n.toLowerCase()),
      );
      expect(stated, bio).toEqual([count]);
    }
  });

  it('states the Army service the site states (biography.ts)', () => {
    const { start, end, specialForcesYears } = ARMY_SERVICE;
    expect(read('bios/bio-long.txt')).toContain(
      `${NUMBER_WORDS[end - start]} years in the US Army (${start}–${end}), ${NUMBER_WORDS[specialForcesYears]} of them in Special Forces`,
    );
  });

  it('leads each bio with QDEV INC, as the site does', () => {
    for (const bio of ['bios/bio-short.txt', 'bios/bio-long.txt']) {
      const text = read(bio);
      expect(text.indexOf('QDEV INC'), bio).toBeGreaterThanOrEqual(0);
      expect(text.indexOf('QDEV INC'), bio).toBeLessThan(text.indexOf('Altivum'));
    }
  });
});

describe('the ZIP writer', () => {
  it('writes an archive its reader, and inflate, read back unchanged, the same bytes every time', () => {
    const entries = [
      { name: 'kit/a.txt', data: Buffer.from('Christian Perez\n'.repeat(20)) },
      { name: 'kit/b/ü.bin', data: Buffer.from([0, 1, 2, 255]) },
    ];
    const zip = buildZip(entries);
    expect(buildZip(entries).equals(zip)).toBe(true);
    expect(readZipDirectory(zip)).toEqual(
      entries.map(({ name, data }) => ({ name, crc: crc32(data), size: data.length })),
    );
    // The first entry's data, from its local header.
    const nameLength = zip.readUInt16LE(26);
    const compressedSize = zip.readUInt32LE(18);
    const start = 30 + nameLength;
    expect(inflateRawSync(zip.subarray(start, start + compressedSize)).equals(entries[0].data)).toBe(true);
  });
});
