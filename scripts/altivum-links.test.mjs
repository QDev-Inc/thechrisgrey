import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SOCIAL_LINKS } from '../src/constants/links';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ADDRESS = /altivum\.(?:ai|io)\b/gi;

/** Everything a visitor or an agent can be shown. */
const PUBLISHED = ['src', 'public', 'lambda', 'scripts', 'index.html', 'customHttp.yml'];
const IS_TEST = /(\.test\.|__tests__\/|\/test\/)/;
const IS_BINARY = /\.(png|jpe?g|webp|avif|pdf|zip|woff2|glb|ico|mp[34])$/i;

/** How often a file may name the domain. Comments count too: reword them. */
const ALLOWED = {
  // VetROI and Elo, until they move: this count drops by itself when their addresses change.
  'src/constants/links.ts': [SOCIAL_LINKS.vetroi, SOCIAL_LINKS.elo].filter((url) => url.match(ADDRESS)).length,
  // The rule that tells Alti never to give an address there.
  'lambda/chat-stream/prompts.mjs': 1,
  'lambda/mcp-server/prompts.mjs': 1,
};

const files = execFileSync('git', ['ls-files', '-z', '--', ...PUBLISHED], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && !IS_TEST.test(file) && !IS_BINARY.test(file));

describe('altivum.ai', () => {
  it('is named by nothing the site publishes, except the products that have not moved yet', () => {
    const found = Object.fromEntries(
      files
        .map((file) => [file, readFileSync(resolve(ROOT, file), 'utf8').match(ADDRESS)?.length ?? 0])
        .filter(([, count]) => count > 0),
    );
    expect(found).toEqual(Object.fromEntries(Object.entries(ALLOWED).filter(([, count]) => count > 0)));
  });
});
