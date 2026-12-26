import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { builtHref, compactCss } from './print-stylesheet';

describe('compactCss', () => {
  it('drops comments, line breaks and the spaces beside braces and semicolons', () => {
    const css = `/* Paper. */
@media print {
  /* One margin. */
  @page {
    margin: 15mm 14mm 16mm;
  }
  h1,
  h2 {
    break-after: avoid;
  }
}`;
    expect(compactCss(css)).toBe('@media print{@page{margin:15mm 14mm 16mm}h1, h2{break-after:avoid}}');
  });

  it('keeps the spaces a selector or a string depends on', () => {
    const css = `li :is(h2, h3) > a:not([data-print='plain'])::after {
  content: ' (' attr(href) ')';
}
@media (width >= 64rem) {
  .grid > * + * {
    margin-top: 1rem;
  }
}`;
    expect(compactCss(css)).toBe(
      "li :is(h2, h3) > a:not([data-print='plain'])::after{content:' (' attr(href) ')'}" +
        '@media (width >= 64rem){.grid > * + *{margin-top:1rem}}',
    );
  });

  // A comment marker inside a string would be cut as a comment.
  it('is given a print stylesheet with no comment marker inside a string', () => {
    const source = readFileSync(resolve(__dirname, '../src/print.css'), 'utf8');
    const strings = source.replace(/\/\*[\s\S]*?\*\//g, '').match(/'[^'\n]*'|"[^"\n]*"/g) ?? [];
    expect(strings.filter((text) => text.includes('/*') || text.includes('*/'))).toEqual([]);
    expect(compactCss(source)).toMatch(/^@media print\{.*\}$/);
  });
});

describe('builtHref', () => {
  it('finds the one built print stylesheet', () => {
    expect(builtHref(['assets/index-abc.css', 'assets/print-D4xQ_z-1.css', 'assets/index-abc.js'])).toBe(
      '/assets/print-D4xQ_z-1.css',
    );
  });

  it('fails the build when there is none, or more than one', () => {
    expect(() => builtHref(['assets/index-abc.css'])).toThrow(/found 0/);
    expect(() => builtHref(['assets/print-a.css', 'assets/print-b.css'])).toThrow(/found 2/);
  });
});
