import type { HtmlTagDescriptor, Plugin } from 'vite';

/**
 * Adds `<link rel="preload" as="font">` for the named font files to the built
 * HTML shell, using the hashed URLs Vite gave them.
 *
 * Without it, the browser finds a font only after it has downloaded and parsed
 * the stylesheet that declares it. Archivo sets every heading and the page
 * summary, so on a phone the summary first paints in the fallback font and
 * paints again, larger, when Archivo arrives; that second paint is what the
 * browser records as the largest paint. Preloading starts the download with the
 * stylesheet instead of after it.
 *
 * Preload only what the first screen uses: each preload competes for the same
 * bandwidth as the stylesheet.
 */
export function preloadFontsPlugin(fontNamePrefixes: readonly string[]): Plugin {
  return {
    name: 'thechrisgrey:preload-fonts',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle) return [];
        const files = Object.values(ctx.bundle)
          .filter((chunk) => chunk.type === 'asset' && chunk.fileName.endsWith('.woff2'))
          .map((chunk) => chunk.fileName);

        const tags: HtmlTagDescriptor[] = [];
        for (const prefix of fontNamePrefixes) {
          const matches = files.filter((file) => file.split('/').pop()!.startsWith(`${prefix}-`));
          if (matches.length !== 1) {
            // Fail the build rather than ship a silently missing (or doubled) preload.
            throw new Error(
              `preload-fonts: expected exactly one built .woff2 for "${prefix}", found ${matches.length}: ${matches.join(', ') || 'none'}`,
            );
          }
          tags.push({
            tag: 'link',
            attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${matches[0]}`, crossorigin: '' },
            injectTo: 'head-prepend',
          });
        }
        return tags;
      },
    },
  };
}
