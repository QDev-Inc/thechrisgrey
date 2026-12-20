/**
 * Validates that the agent-facing docs (AGENTS.md and CLAUDE.md) stay
 * consistent with the repository, so their instructions cannot silently rot as
 * the code changes.
 *
 * Checks, for each doc:
 *  1. Every `npm run <script>` (and `npm test`) it references is a real script
 *     in package.json.
 *  2. Every inline-code file/dir path it references is tracked in git (a link
 *     checker for the doc's references). CLAUDE.md names many files by their
 *     bare name (`routes.ts`); there a bare name must be the name of some
 *     tracked file.
 *  3. The Node version it documents matches .nvmrc.
 *  4. Every design-system class it names in inline code (`band-*`, `tone-*`,
 *     `type-*`, `label-mono`, `link-underline`, `animate-*`, ...) is defined in
 *     src/index.css and used somewhere in the app, so the docs never point at a
 *     utility that was removed or never shipped.
 *
 * Run locally with `npm run validate:agents`; also runs in CI so a stale doc
 * fails the build. Exits non-zero (with an actionable report) on any drift.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { basename, dirname, join } from 'node:path';
import { isEntryModule } from './lib/generated-data.js';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relPath) => readFileSync(join(repoRoot, relPath), 'utf8');

/** Documented but intentionally untracked: developer-created or build output. */
const UNTRACKED_ALLOWLIST = new Set(['.env', '.env.local', 'node_modules/']);

/** Generated directories: anything under them is build output, never tracked. */
const BUILD_OUTPUT_DIRS = ['dist/'];

const isBuildOutput = (token) => BUILD_OUTPUT_DIRS.some((dir) => token.replace(/^\.\//, '').startsWith(dir));

/**
 * The docs to check. `bareNames` says how a path with no directory is
 * resolved: `exact` (a tracked file at the repo root) or `basename` (any
 * tracked file of that name). `external` lists references to things outside
 * this repository.
 */
export const DOCS = [
  { file: 'AGENTS.md', bareNames: 'exact', external: [] },
  {
    file: 'CLAUDE.md',
    bareNames: 'basename',
    external: [
      // The cross-project lessons vault (/Users/cperez/dev/hive-mind).
      'CONVENTIONS.md',
      'Lessons/',
      // Documented as planned, not yet scaffolded (Blueprint section).
      'lambda/blueprint-builder/',
    ],
  },
];

const KNOWN_EXTENSION = /\.(ts|tsx|js|jsx|mjs|cjs|json|css|md|yml|yaml)$/;
const EXTENSION_ONLY = /^\.(ts|tsx|js|jsx|mjs|cjs|json|css|md|yml|yaml)$/;
const FORBIDDEN = /[\s()<>'"@*=!?{},]/;
const DOTFILE = /^\.[\w.-]+$/;

/** Whether an inline-code token reads as a repo path. */
export const isPathLike = (token) => {
  // Leading-slash tokens are app routes / URLs (e.g. `/chat`), not repo paths.
  if (FORBIDDEN.test(token) || EXTENSION_ONLY.test(token) || token.startsWith('/')) {
    return false;
  }
  return KNOWN_EXTENSION.test(token) || token.endsWith('/') || DOTFILE.test(token);
};

/**
 * The doc's inline-code tokens. Fenced code blocks are stripped first:
 * triple-backtick fences otherwise break inline-code pairing and pull in prose.
 * Fenced examples (layout tree, command snippets) are descriptive; the
 * authoritative references are inline.
 */
export const inlineCodeTokens = (doc) => {
  const prose = doc.replace(/```[\s\S]*?```/g, '');
  return new Set([...prose.matchAll(/`([^`]+)`/g)].map((match) => match[1].trim()));
};

/** 1. npm scripts referenced in the doc that package.json does not define. */
export function missingScripts(doc, definedScripts) {
  const referenced = new Set([...doc.matchAll(/npm run ([a-z0-9:_-]+)/gi)].map((match) => match[1]));
  if (/\bnpm test\b/.test(doc)) referenced.add('test');
  return [...referenced].sort().filter((name) => !definedScripts.has(name));
}

/** The lookup sets for a list of tracked files. */
export function trackedIndex(files) {
  const trackedFiles = new Set(files);
  const trackedDirs = new Set();
  const basenames = new Set();
  for (const file of files) {
    basenames.add(basename(file));
    const parts = file.split('/');
    for (let i = 1; i < parts.length; i++) trackedDirs.add(parts.slice(0, i).join('/') + '/');
  }
  return { trackedFiles, trackedDirs, basenames };
}

/** 2. Inline-code paths in the doc that are not tracked files or directories. */
export function missingPaths(doc, index, { bareNames = 'exact', external = [] } = {}) {
  const allowed = new Set([...UNTRACKED_ALLOWLIST, ...external]);
  return [...inlineCodeTokens(doc)].sort().filter((token) => {
    if (!isPathLike(token) || allowed.has(token) || isBuildOutput(token)) return false;
    const normalized = token.replace(/^\.\//, '');
    if (normalized.endsWith('/')) return !index.trackedDirs.has(normalized);
    if (bareNames === 'basename' && !normalized.includes('/')) return !index.basenames.has(normalized);
    return !index.trackedFiles.has(normalized);
  });
}

/** A design-system class named in prose: the band, tone and type families and the index.css utilities. */
const DESIGN_CLASS = /^\.?((?:band|tone|type|label|link|vertical|plus|mono|animate)-[a-z0-9]+(?:-[a-z0-9]+)*)$/;

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * 4. Design-system classes the doc names that index.css does not define, or
 * that nothing in the app uses. `animate-x` is defined by `--animate-x` in the
 * @theme block; anything else by a `.x` selector or an `@utility x` block.
 */
export function designClassProblems(doc, css, appSources) {
  const problems = [];
  for (const token of [...inlineCodeTokens(doc)].sort()) {
    const name = token.match(DESIGN_CLASS)?.[1];
    if (!name) continue;
    const defined = name.startsWith('animate-')
      ? css.includes(`--${name}:`)
      : new RegExp(`(?:\\.|@utility\\s+)${escapeRegExp(name)}(?![\\w-])`).test(css);
    if (!defined) {
      problems.push(`names \`${token}\`, which src/index.css does not define.`);
      continue;
    }
    const used = new RegExp(`(?<![\\w-])${escapeRegExp(name)}(?![\\w-])`);
    if (!appSources.some((source) => used.test(source))) {
      problems.push(`names \`${token}\`, which src/index.css defines but nothing in the app uses.`);
    }
  }
  return problems;
}

/** Every file under a directory, recursively. */
const filesUnder = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
  );

/** The app's own markup and scripts: what a class must appear in to count as used. */
function readAppSources() {
  const modules = filesUnder(join(repoRoot, 'src')).filter(
    (path) => /\.(ts|tsx)$/.test(path) && !/\.test\.(ts|tsx)$/.test(path),
  );
  const publicScripts = filesUnder(join(repoRoot, 'public')).filter((path) => path.endsWith('.js'));
  return [...modules, ...publicScripts, join(repoRoot, 'index.html')].map((path) => readFileSync(path, 'utf8'));
}

export function validateDocs() {
  const pkg = JSON.parse(read('package.json'));
  const definedScripts = new Set(Object.keys(pkg.scripts ?? {}));
  const index = trackedIndex(execSync('git ls-files', { cwd: repoRoot, encoding: 'utf8' }).split('\n').filter(Boolean));
  const nvmrc = read('.nvmrc').trim();
  const css = read('src/index.css');
  const appSources = readAppSources();

  const errors = [];
  for (const { file, ...options } of DOCS) {
    const doc = read(file);
    for (const name of missingScripts(doc, definedScripts)) {
      errors.push(`${file} references \`npm run ${name}\` but package.json has no "${name}" script.`);
    }
    for (const token of missingPaths(doc, index, options)) {
      errors.push(`${file} references \`${token}\` which is not a tracked file/dir in git.`);
    }
    if (!doc.includes(nvmrc)) {
      errors.push(`${file} does not document the Node version pinned in .nvmrc ("${nvmrc}").`);
    }
    for (const problem of designClassProblems(doc, css, appSources)) errors.push(`${file} ${problem}`);
  }
  return errors;
}

if (isEntryModule(import.meta.url)) {
  const errors = validateDocs();
  if (errors.length) {
    console.error('Agent doc validation FAILED:\n');
    for (const err of errors) console.error(`  - ${err}`);
    console.error('\nUpdate the doc (or the code) so they agree, then re-run `npm run validate:agents`.');
    process.exit(1);
  }
  console.log(
    'AGENTS.md and CLAUDE.md validation passed: commands, file references, Node version and design-system classes match the repo.',
  );
}
