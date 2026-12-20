import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/**
 * Fails the build when a chunk carries `VITE_*` env keys that none of its own
 * modules read.
 *
 * Vite replaces each static `import.meta.env.VITE_X` with that one value, so a
 * chunk normally holds no env key names at all. A computed read
 * (`import.meta.env[name]`) cannot be resolved at build time, so Vite inlines
 * the whole env object, every key and value, in its place. The feature-flag
 * registry once did that, and the Blueprint chunk shipped the admin
 * knowledge-base endpoint, the Cognito pool and client ids and every other
 * build variable to anyone who opened /blueprint. The values are public build
 * configuration, but each belongs to the chunk that uses it: the admin
 * endpoint to the admin chunk.
 *
 * A key name is allowed in a chunk only when the source of one of the chunk's
 * modules mentions it (featureFlags.ts names its env vars for the admin flag
 * table, for one). Anything else arrived by an inlined env object.
 */

const ENV_KEY = /\bVITE_[A-Z0-9_]+\b/g;

/** The parts of an emitted chunk the guard reads. */
export interface EnvGuardChunk {
  fileName: string;
  code: string;
  moduleIds: readonly string[];
}

export interface ForeignEnvKeys {
  fileName: string;
  keys: string[];
}

/**
 * Chunks holding `VITE_*` key names that no module of the chunk mentions in
 * its source, with those keys. `readSource` returns a module's source text, or
 * null for a module with no file on disk (a virtual module).
 */
export function findForeignEnvKeys(
  chunks: readonly EnvGuardChunk[],
  readSource: (moduleId: string) => string | null,
): ForeignEnvKeys[] {
  const found: ForeignEnvKeys[] = [];
  for (const chunk of chunks) {
    const keys = new Set(chunk.code.match(ENV_KEY) ?? []);
    if (keys.size === 0) continue;
    const owned = new Set<string>();
    for (const id of chunk.moduleIds) {
      for (const key of readSource(id)?.match(ENV_KEY) ?? []) owned.add(key);
    }
    const foreign = [...keys].filter((key) => !owned.has(key)).sort();
    if (foreign.length > 0) found.push({ fileName: chunk.fileName, keys: foreign });
  }
  return found;
}

/** Source text of a module id, read from disk; null for a virtual module. */
export function readModuleSource(moduleId: string): string | null {
  if (moduleId.startsWith('\0')) return null;
  try {
    return readFileSync(moduleId.split('?')[0], 'utf-8');
  } catch {
    return null;
  }
}

export function envKeyGuardPlugin(): Plugin {
  return {
    name: 'thechrisgrey:env-key-guard',
    apply: 'build',
    generateBundle(_options, bundle) {
      const chunks: EnvGuardChunk[] = [];
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk') {
          chunks.push({ fileName: output.fileName, code: output.code, moduleIds: output.moduleIds });
        }
      }
      const leaks = findForeignEnvKeys(chunks, readModuleSource);
      if (leaks.length > 0) {
        this.error(
          `env keys inlined into chunks whose modules never read them: ${leaks
            .map((leak) => `${leak.fileName} (${leak.keys.join(', ')})`)
            .join('; ')}. ` +
            'Read each variable as a static import.meta.env.VITE_* access; a computed import.meta.env[key] ' +
            'inlines the whole env object.',
        );
      }
    },
  };
}
