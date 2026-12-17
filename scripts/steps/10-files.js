// Copies what the page loads and nothing else: the desktop's code, the configured windows with the files they
// import, the pictures and sounds in windows/, the logo with the icons made from it, the wallpaper and the startup
// sound, and the terms that go with them. A window that is not in the configuration stays home.
import { existsSync } from 'node:fs';
import { cp, mkdir, readdir, readFile } from 'node:fs/promises';
import { dirname, join, posix, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { iconsFor } from '../lib/icons.js';
import { isMedia, unregisteredMedia } from '../lib/leaks.js';
import { importsOf, isFile } from '../lib/load.js';

const NOT_LOADED = ['src/page.html', 'src/types.js'];

/** A window and every file it needs. The check of the configuration has loaded it already.
 * @param {string} root
 * @param {string} path
 */
function withImports(root, path) {
  const files = [path];
  for (const { from, name, url } of importsOf(join(root, path))) {
    const who = relative(root, fileURLToPath(from));
    const file = url.startsWith('file:')
      ? relative(root, fileURLToPath(url)).split(sep).join('/')
      : '..';
    if (file.startsWith('..') || !file.endsWith('.js') || !isFile(root, file))
      throw new Error(
        `${who} imports "${name}"; a window can only import .js files of this project, by a path such as "./name.js"`,
      );
    files.push(file);
  }
  return files;
}

/** @param {import('../build.js').Build} build */
export async function run({ root, out, config }) {
  const code = new Set(
    config.windows.flatMap(({ id }) => withImports(root, `windows/${id}.js`)),
  );
  // The content goes along even when no window shows it: window.aero.ask answers from it.
  for (const file of [
    'content/person.js',
    'content/projects.js',
    'content/notes.js',
  ])
    if (isFile(root, file)) code.add(file);
  // A window's own styles, in windows/<id>.css, go along with it; the page links them.
  for (const { id } of config.windows)
    if (isFile(root, `windows/${id}.css`)) code.add(`windows/${id}.css`);

  const media = (await readdir(join(root, 'windows'), { recursive: true }))
    .map((name) => `windows/${name.split(sep).join('/')}`)
    .filter((path) => isMedia(path));
  const register = join(root, 'media.json');
  const unknown = unregisteredMedia(
    media,
    existsSync(register) ? JSON.parse(await readFile(register, 'utf8')) : {},
  );
  if (unknown.length)
    throw new Error(
      `Say in media.json where these come from:\n${unknown.map((x) => `  ${x.where}`).join('\n')}`,
    );

  const icons = iconsFor(root, config.logo);
  if (!icons)
    console.warn(
      `Note: there is no favicon.ico or apple-touch-icon.png made from ${config.logo}, so the page shows the logo alone. ` +
        '`npm run icons` makes them.',
    );
  const pictures = [
    config.logo,
    config.wallpaper,
    config.sound,
    ...Object.values(icons ?? {}),
  ]
    .filter((x) => x !== null)
    .map((x) => posix.normalize(x));
  const terms = [...new Set(pictures.map((x) => posix.dirname(x)))]
    .map((folder) => posix.join(folder, 'LICENSE.md'))
    .filter((path) => existsSync(join(root, path)));
  const all = new Set([
    'src',
    ...code,
    ...media,
    ...pictures,
    ...terms,
    'LICENSE',
  ]);
  for (const path of all) {
    await mkdir(dirname(join(out, path)), { recursive: true });
    await cp(join(root, path), join(out, path), {
      recursive: true,
      filter: (from) => !NOT_LOADED.some((name) => from === join(root, name)),
    });
  }

  // Only imports at the top of a file are known before it runs.
  for (const path of code)
    if (
      /(?<!\{\s*)\bimport\s*\(/.test(await readFile(join(root, path), 'utf8'))
    )
      console.warn(
        `Note: ${path} seems to use import(). A file that only import() asks for is not copied.`,
      );
  return `${config.windows.length} windows, ${media.length + pictures.length} pictures and sounds, licences`;
}
