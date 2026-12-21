#!/usr/bin/env node
/**
 * Repository files a Lambda bundles from outside its own directory.
 *
 * scripts/deploy-lambda.sh zips a Lambda's directory as it stands. A service
 * that serves data generated elsewhere in the repository (the MCP server's
 * podcast transcript snapshot and episode list) names those files in a
 * `package-assets.json` beside its index.mjs:
 *
 *   { "assets": { "bundled/podcast-episodes.json": "src/data/generatedEpisodes.json" } }
 *
 * Keys are paths inside the deployment package and must sit under `bundled/`
 * (gitignored, so staging never touches a tracked file); values are paths from
 * the repository root. The deploy stages the copies before zipping and removes
 * them afterwards, and scripts/verify-lambda-package.mjs fails a package that
 * is missing any of them, so a forgotten copy cannot ship a Lambda whose tool
 * answers "unavailable" in production.
 *
 * CLI (used by deploy-lambda.sh):
 *   node scripts/lib/package-assets.mjs stage <lambdaDir>
 *   node scripts/lib/package-assets.mjs clean <lambdaDir>
 *   node scripts/lib/package-assets.mjs verify <extractedPackageDir>
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const MANIFEST_FILE = 'package-assets.json';
export const BUNDLED_DIR = 'bundled';
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A relative path that stays inside its base once normalized. */
function isContainedRelative(path) {
  if (typeof path !== 'string' || !path || isAbsolute(path) || path.includes('\0')) return false;
  const clean = normalize(path);
  return clean !== '..' && !clean.startsWith(`..${sep}`) && !clean.startsWith('../');
}

/**
 * The manifest's entries, validated: each target under `bundled/`, each source
 * inside the repository. Throws on anything else, so a typo fails the deploy.
 *
 * @param {unknown} manifest parsed package-assets.json
 * @returns {{ target: string, source: string }[]}
 */
export function parseAssetManifest(manifest) {
  const assets = /** @type {any} */ (manifest)?.assets;
  if (!assets || typeof assets !== 'object' || Array.isArray(assets)) {
    throw new Error(`${MANIFEST_FILE} must hold an "assets" object of target -> source paths`);
  }
  const entries = Object.entries(assets);
  if (entries.length === 0) throw new Error(`${MANIFEST_FILE} lists no assets`);
  return entries.map(([target, source]) => {
    if (!isContainedRelative(target) || !normalize(target).startsWith(`${BUNDLED_DIR}${sep}`)) {
      throw new Error(`asset target "${target}" must be a relative path under ${BUNDLED_DIR}/`);
    }
    if (!isContainedRelative(source)) {
      throw new Error(`asset source "${source}" must be a relative path inside the repository`);
    }
    return { target: normalize(target), source: normalize(source) };
  });
}

/** The manifest of a Lambda (or an extracted package), or null when it has none. */
export function readAssetManifest(dir) {
  const file = join(dir, MANIFEST_FILE);
  if (!existsSync(file)) return null;
  return parseAssetManifest(JSON.parse(readFileSync(file, 'utf8')));
}

/**
 * Copy every listed repository file into the Lambda directory.
 * @param {string} lambdaDir @param {string} [repoRoot]
 * @returns {string[]} the staged targets
 */
export function stageAssets(lambdaDir, repoRoot = REPO_ROOT) {
  const entries = readAssetManifest(lambdaDir);
  if (!entries) return [];
  const root = realpathSync(repoRoot);
  return entries.map(({ target, source }) => {
    const from = resolve(root, source);
    if (!existsSync(from) || !statSync(from).isFile()) {
      throw new Error(`asset source ${source} does not exist`);
    }
    const real = realpathSync(from);
    if (relative(root, real).startsWith('..'))
      throw new Error(`asset source ${source} resolves outside the repository`);
    const to = join(lambdaDir, target);
    mkdirSync(dirname(to), { recursive: true });
    copyFileSync(real, to);
    return target;
  });
}

/** Remove the staged copies (the whole gitignored `bundled/` directory). */
export function cleanAssets(lambdaDir) {
  rmSync(join(lambdaDir, BUNDLED_DIR), { recursive: true, force: true });
}

/**
 * The listed targets missing from an extracted package ([] when complete or
 * when it bundles nothing).
 * @param {string} packageDir @returns {string[]}
 */
export function missingAssets(packageDir) {
  const entries = readAssetManifest(packageDir) ?? [];
  return entries
    .filter(({ target }) => {
      const file = join(packageDir, target);
      return !existsSync(file) || !statSync(file).isFile() || statSync(file).size === 0;
    })
    .map(({ target }) => target);
}

const invokedDirectly = process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (invokedDirectly) {
  const [command, dir] = process.argv.slice(2);
  if (!dir) {
    console.error('Usage: package-assets.mjs <stage|clean|verify> <dir>');
    process.exit(2);
  }
  const target = resolve(dir);
  try {
    if (command === 'stage') {
      for (const staged of stageAssets(target)) console.log(`  bundled ${staged}`);
    } else if (command === 'clean') {
      cleanAssets(target);
    } else if (command === 'verify') {
      const missing = missingAssets(target);
      if (missing.length > 0) {
        console.error(`Deployment package is missing bundled assets: ${missing.join(', ')}`);
        process.exit(1);
      }
    } else {
      console.error(`Unknown command: ${command}`);
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
