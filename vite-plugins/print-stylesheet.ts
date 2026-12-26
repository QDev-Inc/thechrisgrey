import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Ships the print stylesheet as a file of its own, linked with `media="print"`
 * after the site's stylesheet.
 *
 * As part of the main stylesheet it was a tenth of the render-blocking CSS that
 * every visit downloads and parses and almost none uses. A `media="print"`
 * link does not block rendering, and coming last in `<head>` its rules still
 * have the final word, which the print rules rely on (they are unlayered, like
 * the band classes they re-declare).
 *
 * The source is plain CSS (no Tailwind, no imports), so it does not go through
 * the CSS pipeline: Vite copies a `<link media="print">` stylesheet verbatim.
 * The build strips its comments and line breaks, names it by its content, and
 * the dev server links the source file as it is.
 */
export function printStylesheetPlugin(source: string): Plugin {
  let isBuild = false;
  return {
    name: 'thechrisgrey:print-stylesheet',
    configResolved(config) {
      isBuild = config.command === 'build';
    },
    buildStart() {
      if (!isBuild) return;
      this.addWatchFile(source);
      this.emitFile({ type: 'asset', name: 'print.css', source: compactCss(readFileSync(source, 'utf8')) });
    },
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const href = ctx.bundle ? builtHref(Object.keys(ctx.bundle)) : `/${source}`;
        // 'head' appends, so the link follows the main stylesheet Vite has already placed.
        return [{ tag: 'link', attrs: { rel: 'stylesheet', media: 'print', href }, injectTo: 'head' }];
      },
    },
  };
}

/** The built print stylesheet among the bundle's files. Fails the build rather than ship a page without it. */
export function builtHref(fileNames: readonly string[]): string {
  const matches = fileNames.filter((file) => /(^|\/)print-[\w-]+\.css$/.test(file));
  if (matches.length !== 1) {
    throw new Error(
      `print-stylesheet: expected exactly one built print stylesheet, found ${matches.length}: ${matches.join(', ') || 'none'}`,
    );
  }
  return `/${matches[0]}`;
}

/**
 * Comments out, runs of white space down to one space, and none beside a
 * brace, a semicolon or a declaration's colon. Nothing a selector or a value
 * depends on: the space in `li :is(h2)` and in `' (' attr(href) ')'` stays. A
 * comment marker inside a string would be misread, so the source must not
 * hold one.
 */
export function compactCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ?([{};]) ?/g, '$1')
    .replace(/([{;][\w-]+): /g, '$1:')
    .replace(/;}/g, '}')
    .trim();
}
