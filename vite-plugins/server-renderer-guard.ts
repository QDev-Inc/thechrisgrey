import type { Plugin } from 'vite';

/**
 * Fails the build when React's server renderer ends up in JavaScript that a
 * visitor's browser can load.
 *
 * The prerender renders each page with `react-dom/server` inside the crawled
 * page (src/ssr/renderStatic.tsx). That chunk is imported only in prerender
 * mode, so visitors never fetch it. A chunk-splitting rule that matches every
 * `react-dom` file once pulled the server renderer into the shared `vendor`
 * chunk, which every page loads: about 55 KB gzipped that no visitor runs.
 * The bundle-size budget would have caught it, but that report only runs in a
 * job that stops at the first failed step, so it never did.
 *
 * The check walks the chunk graph from each entry through static and dynamic
 * imports and fails if any chunk it reaches contains a server-renderer module.
 * The one edge it does not follow is the entry's dynamic import of the
 * prerender chunk, which main.tsx makes only in prerender mode. Any other
 * import of that chunk (a static import, or a dynamic one from a page or shared
 * chunk) would put the server renderer in front of visitors, so it is reported
 * as a leak too.
 */

const SERVER_RENDERER_MODULE = /[\\/]react-dom[\\/](?:server(?:\.|$)|cjs[\\/]react-dom-server)/;
const PRERENDER_ENTRY_MODULE = /[\\/]src[\\/]ssr[\\/]renderStatic\.tsx$/;

/**
 * File name of the built prerender chunk. Rolldown names a dynamically imported
 * chunk after its module, so src/ssr/renderStatic.tsx becomes
 * `assets/renderStatic-<hash>.js`. The guard fails the build if the chunk
 * stops matching, since skipPrerenderChunkPreload would then quietly stop
 * applying; scripts/validate-prerender-seo.mjs keeps the same pattern for its
 * check of the prerendered HTML.
 */
export const PRERENDER_CHUNK_FILE = /(?:^|\/)renderStatic(?:-[\w-]+)?\.js$/;

/**
 * `build.modulePreload.resolveDependencies` (vite.config.ts): preload nothing
 * for the prerender chunk.
 *
 * Vite's preload helper adds a `<link rel="modulepreload">` to the live
 * `<head>` for each dependency of a dynamic import when the import runs. Only
 * the crawl runs main.tsx's import of the prerender chunk, but the crawl then
 * saves that `<head>`, so the link to the server renderer (about 40 KB
 * compressed) shipped in every prerendered page and every visitor fetched it.
 * With no dependencies listed the helper adds no links; the import still loads
 * the chunk and what it imports.
 */
export function skipPrerenderChunkPreload(filename: string, deps: string[]): string[] {
  return PRERENDER_CHUNK_FILE.test(filename) ? [] : deps;
}

/** The parts of an emitted chunk the guard reads. */
export interface GuardChunk {
  fileName: string;
  isEntry: boolean;
  facadeModuleId: string | null;
  moduleIds: readonly string[];
  imports: readonly string[];
  dynamicImports: readonly string[];
}

/**
 * Returns the file names of chunks a visitor can load that contain server
 * renderer code or import the prerender chunk by any route other than the
 * entry's dynamic import. Throws when the graph no longer looks the way the
 * guard expects, so a renamed file cannot turn the check into a silent pass.
 */
export function findServerRendererInVisitorChunks(chunks: readonly GuardChunk[]): string[] {
  const byFile = new Map(chunks.map((chunk) => [chunk.fileName, chunk]));
  const prerenderChunks = chunks.filter(
    (chunk) => chunk.facadeModuleId && PRERENDER_ENTRY_MODULE.test(chunk.facadeModuleId),
  );
  if (prerenderChunks.length !== 1) {
    throw new Error(
      `server-renderer-guard: expected exactly one chunk built from src/ssr/renderStatic.tsx, found ${prerenderChunks.length}`,
    );
  }
  if (!chunks.some((chunk) => chunk.moduleIds.some((id) => SERVER_RENDERER_MODULE.test(id)))) {
    throw new Error(
      'server-renderer-guard: no react-dom/server module in the bundle; update the guard if the prerender changed',
    );
  }

  const prerenderFile = prerenderChunks[0].fileName;
  if (!PRERENDER_CHUNK_FILE.test(prerenderFile)) {
    throw new Error(
      `server-renderer-guard: the prerender chunk is named ${prerenderFile}, which PRERENDER_CHUNK_FILE does not match; ` +
        'update the pattern here and in scripts/validate-prerender-seo.mjs',
    );
  }
  const leaks = new Set<string>();
  const reached = new Set<string>();
  const queue = chunks
    .filter((chunk) => chunk.isEntry && chunk.fileName !== prerenderFile)
    .map((chunk) => chunk.fileName);
  while (queue.length > 0) {
    const fileName = queue.pop()!;
    if (reached.has(fileName) || fileName === prerenderFile) continue;
    const chunk = byFile.get(fileName);
    if (!chunk) continue;
    reached.add(fileName);
    if (chunk.moduleIds.some((id) => SERVER_RENDERER_MODULE.test(id))) leaks.add(fileName);
    const importsPrerender =
      chunk.imports.includes(prerenderFile) || (!chunk.isEntry && chunk.dynamicImports.includes(prerenderFile));
    if (importsPrerender) leaks.add(fileName);
    queue.push(...chunk.imports, ...chunk.dynamicImports);
  }

  return [...leaks].sort();
}

export function serverRendererGuardPlugin(): Plugin {
  return {
    name: 'thechrisgrey:server-renderer-guard',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks: GuardChunk[] = [];
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        chunks.push({
          fileName: output.fileName,
          isEntry: output.isEntry,
          facadeModuleId: output.facadeModuleId,
          moduleIds: output.moduleIds,
          imports: output.imports,
          dynamicImports: output.dynamicImports,
        });
      }
      const leaked = findServerRendererInVisitorChunks(chunks);
      if (leaked.length > 0) {
        this.error(
          `react-dom/server can reach visitors through: ${leaked.join(', ')}. ` +
            'Keep it in the prerender-only renderStatic chunk, imported only by main.tsx in prerender mode ' +
            '(check the codeSplitting groups in vite.config.ts and any new import of src/ssr/renderStatic.tsx).',
        );
      }
    },
  };
}
