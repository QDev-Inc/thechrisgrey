import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SOCIAL_LINKS } from '../src/constants/links';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ADDRESS = SOCIAL_LINKS.email.replace(/^mailto:/, '');

/**
 * Everything a visitor or an agent can be shown, plus the smoke test that looks for the address,
 * and the project notes in use, since the repository is public. Dated plans under docs/ are history.
 */
const NOTES = ['README.md', 'CLAUDE.md', 'AGENTS.md', 'GEMINI.md', 'PRODUCT.md', 'docs/deployment-observability.md'];
const PUBLISHED = ['src', 'public', 'lambda', 'scripts', 'index.html', 'LICENSE', '.github/workflows', ...NOTES];
const IS_TEST = /(\.test\.|__tests__\/|\/test\/)/;
const IS_BINARY = /\.(png|jpe?g|webp|avif|pdf|zip|woff2|glb|ico|mp[34])$/i;

const files = execFileSync('git', ['ls-files', '-z', '--', ...PUBLISHED], { cwd: ROOT, encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && !IS_TEST.test(file) && !IS_BINARY.test(file));

/** `file: address` for every address at one of Christian's domains. */
const found = files.flatMap((file) =>
  [...readFileSync(resolve(ROOT, file), 'utf8').matchAll(/[\w.+-]+@(?:altivum\.(?:ai|io)|thechrisgrey\.com)\b/gi)].map(
    ([address]) => ({ file, address: address.toLowerCase() }),
  ),
);

describe('the email address the site publishes', () => {
  it('is the same one everywhere, and never an altivum.ai address, which nobody reads', () => {
    expect(found.filter(({ address }) => address !== ADDRESS)).toEqual([]);
  });

  it('is in each file that keeps its own copy', () => {
    for (const file of [
      'src/data/contact.ts',
      'public/.well-known/security.txt',
      'public/press-kit/README.txt',
      'scripts/generate-rss.js',
      'scripts/pdf-content/documents.mjs',
      'lambda/mcp-server/tools/contact.mjs',
      '.github/workflows/deploy-pages.yml',
    ])
      expect(
        found.some((entry) => entry.file === file),
        file,
      ).toBe(true);
  });
});
