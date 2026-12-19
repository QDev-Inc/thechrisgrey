import { describe, expect, it } from 'vitest';
import { findServerRendererInVisitorChunks, type GuardChunk } from './server-renderer-guard';

const SERVER = '/repo/node_modules/react-dom/cjs/react-dom-server.browser.production.js';
const SERVER_ENTRY = '/repo/node_modules/react-dom/server.browser.js';
const CLIENT = '/repo/node_modules/react-dom/cjs/react-dom-client.production.js';

function chunk(fileName: string, overrides: Partial<GuardChunk> = {}): GuardChunk {
  return {
    fileName,
    isEntry: false,
    facadeModuleId: null,
    moduleIds: [],
    imports: [],
    dynamicImports: [],
    ...overrides,
  };
}

const entry = (overrides: Partial<GuardChunk> = {}) =>
  chunk('assets/index.js', {
    isEntry: true,
    facadeModuleId: '/repo/index.html',
    imports: ['assets/vendor.js'],
    dynamicImports: ['assets/renderStatic.js', 'assets/About.js'],
    ...overrides,
  });
const prerender = (overrides: Partial<GuardChunk> = {}) =>
  chunk('assets/renderStatic.js', {
    facadeModuleId: '/repo/src/ssr/renderStatic.tsx',
    moduleIds: ['/repo/src/ssr/renderStatic.tsx', SERVER_ENTRY, SERVER],
    imports: ['assets/vendor.js'],
    ...overrides,
  });

describe('findServerRendererInVisitorChunks', () => {
  it('passes when the server renderer lives only in the prerender chunk', () => {
    const chunks = [entry(), prerender(), chunk('assets/vendor.js', { moduleIds: [CLIENT] }), chunk('assets/About.js')];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual([]);
  });

  it('passes when the server renderer is split into a chunk only the prerender imports', () => {
    const chunks = [
      entry(),
      prerender({ moduleIds: ['/repo/src/ssr/renderStatic.tsx'], imports: ['assets/vendor.js', 'assets/server.js'] }),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
      chunk('assets/server.js', { moduleIds: [SERVER_ENTRY, SERVER] }),
      chunk('assets/About.js'),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual([]);
  });

  it('reports a shared chunk every page loads', () => {
    const chunks = [
      entry(),
      prerender({ moduleIds: ['/repo/src/ssr/renderStatic.tsx'] }),
      chunk('assets/vendor.js', { moduleIds: [CLIENT, SERVER] }),
      chunk('assets/About.js'),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual(['assets/vendor.js']);
  });

  it('reports a lazily loaded page chunk too', () => {
    const chunks = [
      entry(),
      prerender(),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
      chunk('assets/About.js', { moduleIds: [SERVER_ENTRY] }),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual(['assets/About.js']);
  });

  it('reports a page chunk that imports the prerender chunk statically', () => {
    const chunks = [
      entry(),
      prerender(),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
      chunk('assets/About.js', { imports: ['assets/vendor.js', 'assets/renderStatic.js'] }),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual(['assets/About.js']);
  });

  it('reports a page chunk that loads the prerender chunk on demand', () => {
    const chunks = [
      entry(),
      prerender(),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
      chunk('assets/About.js', { dynamicImports: ['assets/renderStatic.js'] }),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual(['assets/About.js']);
  });

  it('reports the entry if it imports the prerender chunk statically', () => {
    const chunks = [
      entry({ imports: ['assets/vendor.js', 'assets/renderStatic.js'], dynamicImports: ['assets/About.js'] }),
      prerender(),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
      chunk('assets/About.js'),
    ];
    expect(findServerRendererInVisitorChunks(chunks)).toEqual(['assets/index.js']);
  });

  it('refuses to pass when it cannot find the prerender chunk', () => {
    const chunks = [entry(), chunk('assets/vendor.js', { moduleIds: [CLIENT, SERVER] })];
    expect(() => findServerRendererInVisitorChunks(chunks)).toThrow(/renderStatic/);
  });

  it('refuses to pass when the bundle has no server renderer at all', () => {
    const chunks = [
      entry(),
      prerender({ moduleIds: ['/repo/src/ssr/renderStatic.tsx'] }),
      chunk('assets/vendor.js', { moduleIds: [CLIENT] }),
    ];
    expect(() => findServerRendererInVisitorChunks(chunks)).toThrow(/no react-dom\/server/);
  });
});
