import { describe, it, expect } from 'vitest';
import {
  designClassProblems,
  inlineCodeTokens,
  isPathLike,
  missingPaths,
  missingScripts,
  trackedIndex,
  validateDocs,
} from './validate-agents-md.mjs';

const INDEX = trackedIndex(['src/routes.ts', 'src/components/page/PagePrimitives.tsx', 'scripts/prerender.js']);

describe('validate-agents-md', () => {
  it('passes on the docs as committed', () => {
    expect(validateDocs()).toEqual([]);
  });

  it('reads inline code outside fenced blocks only', () => {
    const doc = 'Use `routes.ts`.\n```bash\nnpm run `ignored.ts`\n```\nThen `label-mono`.';
    expect([...inlineCodeTokens(doc)]).toEqual(['routes.ts', 'label-mono']);
  });

  it('treats files, directories and dotfiles as paths, and routes or code as not', () => {
    expect(['src/routes.ts', 'src/components/', '.nvmrc', 'index.css'].every(isPathLike)).toBe(true);
    expect(['/chat', '.ts', 'useState()', 'text-[clamp(1rem,2vw,3rem)]'].some(isPathLike)).toBe(false);
  });

  it('reports npm scripts the doc names that package.json lacks', () => {
    expect(missingScripts('Run `npm run build`, `npm run gone` and `npm test`.', new Set(['build']))).toEqual([
      'gone',
      'test',
    ]);
  });

  it('requires a path with a directory to be tracked as written', () => {
    const doc = '`src/routes.ts`, `src/components/page/`, `src/utils/chatSigning.ts`, `src/missing/`';
    expect(missingPaths(doc, INDEX)).toEqual(['src/missing/', 'src/utils/chatSigning.ts']);
  });

  it('resolves a bare file name by its base name only when the doc opts in', () => {
    const doc = 'See `PagePrimitives.tsx` and `Gone.tsx`.';
    expect(missingPaths(doc, INDEX, { bareNames: 'basename' })).toEqual(['Gone.tsx']);
    expect(missingPaths(doc, INDEX, { bareNames: 'exact' })).toEqual(['Gone.tsx', 'PagePrimitives.tsx']);
  });

  it('skips untracked build output and listed external references', () => {
    expect(missingPaths('`dist/`, `.env.local`, `Lessons/`', INDEX, { external: ['Lessons/'] })).toEqual([]);
  });

  it('skips any path under the build output directory, not only its root', () => {
    expect(missingPaths('`dist/og/`, `./dist/assets/`, `distant/`', INDEX)).toEqual(['distant/']);
  });

  describe('design-system classes', () => {
    const css = [
      '@theme { --animate-fade-in: fade-in 1s; }',
      '@utility label-mono { font-family: var(--font-mono); }',
      '.band-signal, .tone-signal { --color-canvas: red; }',
      '.band-paper .unused-thing {}',
    ].join('\n');
    const app = ['<p className="label-mono band-signal animate-fade-in">'];

    it('accepts classes index.css defines and the app uses', () => {
      expect(designClassProblems('`label-mono`, `band-signal`, `animate-fade-in`', css, app)).toEqual([]);
    });

    it('reports a class index.css no longer defines', () => {
      expect(designClassProblems('`mono-on-light` and `animate-nav-fade-in`', css, app)).toEqual([
        'names `animate-nav-fade-in`, which src/index.css does not define.',
        'names `mono-on-light`, which src/index.css does not define.',
      ]);
    });

    it('reports a defined class nothing in the app uses', () => {
      expect(designClassProblems('`tone-signal`', css, app)).toEqual([
        'names `tone-signal`, which src/index.css defines but nothing in the app uses.',
      ]);
    });

    it('does not take a longer class name as a use of a shorter one', () => {
      expect(designClassProblems('`band-signal`', css, ['className="band-signal-strong"'])).toHaveLength(1);
    });

    it('ignores inline code outside the design-system families', () => {
      expect(designClassProblems('`text-ink`, `qdev-personal`, `tone-*`', css, app)).toEqual([]);
    });
  });
});
