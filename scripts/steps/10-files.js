// Copies what the page loads and nothing else: the code that the page and the configured windows reach through
// their imports, the styles, the two pictures, and the terms that go with them. A window that is not in the
// configuration stays home.
import { existsSync } from 'node:fs';
import { cp, mkdir, readFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { isFile } from '../lib/load.js';

/** The modules a file names. A type in a comment, as in {import('./x.js')}, is not one of them.
 * @param {string} code
 */
export function importsOf(code) {
  const found = [
    ...code.matchAll(
      /^[ \t]*(?:import|export)\b[^;'"`()]*?\bfrom\s*['"]([^'"]+)['"]/gm,
    ),
    ...code.matchAll(/^[ \t]*import\s*['"]([^'"]+)['"]/gm),
    ...code.matchAll(/(?<![{\w.])import\(\s*['"]([^'"]+)['"]/g),
  ];
  return [...new Set(found.map((match) => match[1]))];
}

/** Every file that the first ones reach.
 * @param {string} root
 * @param {string[]} first
 */
export async function reach(root, first) {
  const files = new Set(first);
  for (const file of files) {
    for (const name of importsOf(await readFile(join(root, file), 'utf8'))) {
      const path = posix.normalize(posix.join(posix.dirname(file), name));
      if (!/^\.\.?\//.test(name) || path.startsWith('..'))
        throw new Error(
          `${file} imports "${name}"; a browser can only load files of this project, by a path such as "./name.js"`,
        );
      if (!isFile(root, path))
        throw new Error(`${file} imports "${name}", and there is no such file`);
      files.add(path);
    }
  }
  return [...files];
}

/** @param {import('../build.js').Build} build */
export async function run({ root, out, config }) {
  const code = await reach(root, [
    'src/main.js',
    ...config.windows.map(({ id }) => `windows/${id}.js`),
  ]);
  const pictures = [config.logo, config.wallpaper].map((x) =>
    posix.normalize(x),
  );
  const terms = [...new Set(pictures.map((x) => posix.dirname(x)))]
    .map((folder) => posix.join(folder, 'LICENSE.md'))
    .filter((path) => existsSync(join(root, path)));
  for (const path of [
    ...code,
    'src/styles',
    'LICENSE',
    ...pictures,
    ...terms,
  ]) {
    await mkdir(dirname(join(out, path)), { recursive: true });
    await cp(join(root, path), join(out, path), { recursive: true });
  }
  return `${code.length} modules, styles, pictures, licences`;
}
