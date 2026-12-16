// Copies what the page loads: its code, the windows, the two pictures the configuration names, and the licence.
import { cp, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const NOT_LOADED = ['page.html', 'types.js'];

/** @param {import('../build.js').Build} build */
export async function run({ root, out, config }) {
  const pictures = [config.logo, config.wallpaper];
  for (const path of ['src', 'windows', 'LICENSE', ...pictures]) {
    await mkdir(dirname(join(out, path)), { recursive: true });
    await cp(join(root, path), join(out, path), {
      recursive: true,
      filter: (from) =>
        !NOT_LOADED.some((name) => from === join(root, 'src', name)),
    });
  }
  return 'code, windows, pictures, licence';
}
