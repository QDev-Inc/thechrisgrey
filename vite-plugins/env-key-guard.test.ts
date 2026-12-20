import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { findForeignEnvKeys, readModuleSource, type EnvGuardChunk } from './env-key-guard';

const sources: Record<string, string> = {
  '/repo/src/utils/featureFlags.ts':
    "envVar: 'VITE_BLUEPRINT_ENABLED', readEnv: () => import.meta.env.VITE_BLUEPRINT_ENABLED",
  '/repo/src/pages/Blueprint.tsx': "import { isFeatureEnabled } from '../utils/featureFlags';",
  '/repo/src/hooks/useKbAdmin.ts': 'const endpoint = import.meta.env.VITE_KB_BUILDER_ENDPOINT;',
};
const readSource = (id: string) => sources[id] ?? null;

const chunk = (fileName: string, code: string, moduleIds: string[]): EnvGuardChunk => ({ fileName, code, moduleIds });

describe('findForeignEnvKeys', () => {
  it('passes chunks whose env values were replaced statically, leaving no key names', () => {
    const chunks = [
      chunk('assets/Admin.js', 'const e="https://kb.example";', ['/repo/src/hooks/useKbAdmin.ts']),
      chunk('assets/index.js', 'console.log(1)', ['/repo/src/main.tsx']),
    ];
    expect(findForeignEnvKeys(chunks, readSource)).toEqual([]);
  });

  it('allows a key name that a module of the chunk spells out itself', () => {
    const code = 'const flags={blueprint:{envVar:"VITE_BLUEPRINT_ENABLED",readEnv:()=>"false"}}';
    const chunks = [chunk('assets/Blueprint.js', code, ['/repo/src/utils/featureFlags.ts'])];
    expect(findForeignEnvKeys(chunks, readSource)).toEqual([]);
  });

  it('reports the keys of an inlined env object that no module of the chunk reads', () => {
    const code =
      'const env={BASE_URL:"/",VITE_BLUEPRINT_ENABLED:"false",VITE_KB_BUILDER_ENDPOINT:"https://kb",VITE_COGNITO_CLIENT_ID:"x"};';
    const chunks = [
      chunk('assets/Blueprint.js', code, ['/repo/src/pages/Blueprint.tsx', '/repo/src/utils/featureFlags.ts']),
    ];
    expect(findForeignEnvKeys(chunks, readSource)).toEqual([
      { fileName: 'assets/Blueprint.js', keys: ['VITE_COGNITO_CLIENT_ID', 'VITE_KB_BUILDER_ENDPOINT'] },
    ]);
  });

  it('treats a virtual module as owning nothing', () => {
    const chunks = [chunk('assets/x.js', 'a.VITE_SECRET_THING', ['\0virtual:env'])];
    expect(findForeignEnvKeys(chunks, readSource)).toEqual([{ fileName: 'assets/x.js', keys: ['VITE_SECRET_THING'] }]);
  });
});

describe('readModuleSource', () => {
  it('reads a real module, ignoring its query', () => {
    expect(readModuleSource(`${resolve(__dirname, 'env-key-guard.ts')}?raw`)).toContain('findForeignEnvKeys');
  });

  it('returns null for a virtual or missing module', () => {
    expect(readModuleSource('\0virtual:thing')).toBeNull();
    expect(readModuleSource('/no/such/module.ts')).toBeNull();
  });
});
