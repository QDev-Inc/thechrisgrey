import { describe, expect, it, afterEach } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanAssets, missingAssets, parseAssetManifest, readAssetManifest, stageAssets } from './package-assets.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const temps = [];
function tempDir() {
  const dir = mkdtempSync(join(tmpdir(), 'package-assets-'));
  temps.push(dir);
  return dir;
}
afterEach(() => {
  while (temps.length) rmSync(temps.pop(), { recursive: true, force: true });
});

describe('parseAssetManifest', () => {
  it('accepts targets under bundled/ and repository-relative sources', () => {
    expect(parseAssetManifest({ assets: { 'bundled/a.json': 'src/data/a.json' } })).toEqual([
      { target: 'bundled/a.json', source: 'src/data/a.json' },
    ]);
  });

  it.each([
    [{}],
    [{ assets: [] }],
    [{ assets: {} }],
    [{ assets: { 'a.json': 'src/a.json' } }],
    [{ assets: { 'bundled/../index.mjs': 'src/a.json' } }],
    [{ assets: { '/bundled/a.json': 'src/a.json' } }],
    [{ assets: { 'bundled/a.json': '../outside.json' } }],
    [{ assets: { 'bundled/a.json': '/etc/passwd' } }],
  ])('refuses %j', (manifest) => {
    expect(() => parseAssetManifest(manifest)).toThrow();
  });
});

describe('stage, verify and clean', () => {
  it('copies each source into the Lambda, reports nothing missing, then removes bundled/', () => {
    const repo = tempDir();
    mkdirSync(join(repo, 'src'), { recursive: true });
    writeFileSync(join(repo, 'src', 'data.json'), '{"ok":true}');
    const lambda = join(repo, 'lambda', 'svc');
    mkdirSync(lambda, { recursive: true });
    writeFileSync(
      join(lambda, 'package-assets.json'),
      JSON.stringify({ assets: { 'bundled/data.json': 'src/data.json' } }),
    );

    expect(missingAssets(lambda)).toEqual(['bundled/data.json']);
    expect(stageAssets(lambda, repo)).toEqual(['bundled/data.json']);
    expect(readFileSync(join(lambda, 'bundled', 'data.json'), 'utf8')).toBe('{"ok":true}');
    expect(missingAssets(lambda)).toEqual([]);
    cleanAssets(lambda);
    expect(existsSync(join(lambda, 'bundled'))).toBe(false);
  });

  it('fails when a source is missing', () => {
    const repo = tempDir();
    const lambda = join(repo, 'svc');
    mkdirSync(lambda, { recursive: true });
    writeFileSync(join(lambda, 'package-assets.json'), JSON.stringify({ assets: { 'bundled/x.json': 'nope.json' } }));
    expect(() => stageAssets(lambda, repo)).toThrow(/does not exist/);
  });

  it('is a no-op for a Lambda without a manifest', () => {
    const lambda = tempDir();
    expect(readAssetManifest(lambda)).toBeNull();
    expect(stageAssets(lambda)).toEqual([]);
    expect(missingAssets(lambda)).toEqual([]);
  });
});

describe('the mcp-server manifest', () => {
  it('names repository files that exist', () => {
    const entries = readAssetManifest(join(REPO_ROOT, 'lambda', 'mcp-server'));
    expect(entries?.length).toBeGreaterThan(0);
    for (const { source } of entries ?? []) expect(existsSync(join(REPO_ROOT, source)), source).toBe(true);
  });
});
