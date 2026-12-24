import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { responsiveImagesPlugin, type ResponsiveImagesOptions } from './responsive-images';

let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'responsive-images-'));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

const picture = (background: string) =>
  sharp({ create: { width: 24, height: 16, channels: 3, background } })
    .png()
    .toBuffer();

/** Writes a picture under the temp root and returns its path. */
async function save(name: string, bytes: Buffer) {
  const file = join(root, name);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, bytes);
  return file;
}

/** The file names a build emits for one `?responsive` import, and the module it returns. */
async function build(file: string, options: ResponsiveImagesOptions = { widths: [8] }) {
  const names: string[] = [];
  const context = { emitFile: ({ fileName }: { fileName: string }) => names.push(fileName) };
  const plugin = responsiveImagesPlugin(options);
  const load = plugin.load as unknown as (this: typeof context, id: string) => Promise<string>;
  const code = await load.call(context, `${file}?responsive`);
  return { names, code };
}

describe('responsiveImagesPlugin file names', () => {
  it('names every variant <base>-<hash>-<width>w.<format>, one hash per picture', async () => {
    const { names, code } = await build(await save('photo.png', await picture('#ff3120')));
    const hash = /^assets\/photo-([0-9a-f]{8})-/.exec(names[0])?.[1];
    expect(names).toEqual([
      `assets/photo-${hash}-8w.avif`,
      `assets/photo-${hash}-8w.webp`,
      `assets/photo-${hash}-24w.avif`,
      `assets/photo-${hash}-24w.webp`,
      `assets/photo-${hash}-24w.png`,
    ]);
    for (const name of names) expect(code).toContain(`"/${name}"`);
  });

  it('renames them when the picture at the same path is replaced', async () => {
    const before = await build(await save('photo.png', await picture('#ff3120')));
    const after = await build(await save('photo.png', await picture('#0a0a0a')));
    expect(after.names).toHaveLength(before.names.length);
    expect(after.names.filter((name) => before.names.includes(name))).toEqual([]);
  });

  it('gives the same picture the same names wherever the repository is checked out', async () => {
    const bytes = await picture('#ff3120');
    const here = await build(await save('runner/assets/photo.png', bytes));
    const there = await build(await save('laptop/assets/photo.png', bytes));
    expect(there.names).toEqual(here.names);
  });

  it.each<ResponsiveImagesOptions>([
    { avifQuality: 40 },
    { webpQuality: 40 },
    { jpegQuality: 40 },
    { widths: [8, 16] },
  ])('renames them when the encoder settings change: %o', async (change) => {
    const file = await save('photo.png', await picture('#ff3120'));
    const before = await build(file);
    const after = await build(file, { widths: [8], ...change });
    expect(after.names.filter((name) => before.names.includes(name))).toEqual([]);
  });
});
