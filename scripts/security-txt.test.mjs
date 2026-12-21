import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const HERE = dirname(fileURLToPath(import.meta.url));
const securityTxt = readFileSync(resolve(HERE, '../public/.well-known/security.txt'), 'utf8');

const DAY_MS = 24 * 60 * 60 * 1000;
/** CI starts failing this long before the file goes stale, so there is time to bump it. */
const MIN_DAYS_LEFT = 60;
/** RFC 9116 section 2.5.5: the Expires value should be less than a year away. */
const MAX_DAYS_LEFT = 366;

/** Fields of an RFC 9116 file: `Name: value` lines, comments and blank lines ignored. */
function fields(text) {
  return text
    .split('\n')
    .map((line) => line.replace(/^#.*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const colon = line.indexOf(':');
      return [line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()];
    });
}

const parsed = fields(securityTxt);
const valuesOf = (name) => parsed.filter(([field]) => field === name).map(([, value]) => value);

describe('public/.well-known/security.txt (RFC 9116)', () => {
  it('has exactly one Expires field, in ISO 8601 UTC form', () => {
    const expires = valuesOf('expires');
    expect(expires).toHaveLength(1);
    expect(expires[0]).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/);
  });

  it(`expires at least ${MIN_DAYS_LEFT} days from now and less than a year away`, () => {
    const daysLeft = (Date.parse(valuesOf('expires')[0]) - Date.now()) / DAY_MS;
    expect(
      daysLeft,
      `security.txt expires in ${Math.floor(daysLeft)} days: move Expires to about 11 months from today`,
    ).toBeGreaterThanOrEqual(MIN_DAYS_LEFT);
    expect(daysLeft, 'RFC 9116 asks for an Expires value less than a year away').toBeLessThanOrEqual(MAX_DAYS_LEFT);
  });

  it('names a contact and its own canonical URL', () => {
    expect(valuesOf('contact').length).toBeGreaterThan(0);
    for (const contact of valuesOf('contact')) expect(contact).toMatch(/^(mailto:|https:\/\/)/);
    expect(valuesOf('canonical')).toEqual(['https://thechrisgrey.com/.well-known/security.txt']);
  });
});
