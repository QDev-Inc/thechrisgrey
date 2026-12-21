/**
 * Writes public/press-kit.zip from the files in public/press-kit, each under
 * press-kit/ in the archive, in path order. /contact and /about offer the
 * archive and llms.txt lists the files themselves, so the two must hold the
 * same thing: run this after changing any press kit file, and commit both.
 * scripts/press-kit.test.mjs fails while the archive and the folder differ.
 *
 *   node scripts/build-press-kit-zip.mjs
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildZip } from './lib/zip.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const PRESS_KIT_DIR = join(ROOT, 'public', 'press-kit');
export const PRESS_KIT_ZIP = join(ROOT, 'public', 'press-kit.zip');

/** Every file under the press kit folder, as a path relative to it with "/" separators, sorted. */
export function pressKitFiles(dir = PRESS_KIT_DIR) {
  const out = [];
  const walk = (folder) => {
    for (const name of readdirSync(folder)) {
      if (name.startsWith('.')) continue;
      const full = join(folder, name);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

function main() {
  const files = pressKitFiles();
  const zip = buildZip(
    files.map((path) => ({ name: `press-kit/${path}`, data: readFileSync(join(PRESS_KIT_DIR, path)) })),
  );
  writeFileSync(PRESS_KIT_ZIP, zip);
  console.log(`build-press-kit-zip: ${files.length} files -> public/press-kit.zip (${zip.length} bytes)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
