// Puts a whole project together in a folder of its own: this one's code with other windows and another
// configuration. Nobody who makes the desktop their own has to look after it.
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** @returns {string} The folder. */
export function makeProject() {
  const copy = realpathSync(mkdtempSync(join(tmpdir(), 'aero-')));
  for (const path of ['package.json', 'LICENSE', 'src', 'scripts'])
    cpSync(join(root, path), join(copy, path), { recursive: true });
  for (const path of ['aero.config.js', 'windows'])
    cpSync(join(root, 'tests/site', path), join(copy, path), {
      recursive: true,
    });
  mkdirSync(join(copy, 'pictures'));
  for (const [name, colour] of [
    ['logo', '#1c9fe6'],
    ['wallpaper', '#0a5fb4'],
  ])
    writeFileSync(
      join(copy, `pictures/${name}.svg`),
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><path fill="${colour}" d="M0 0h8v8H0z"/></svg>`,
    );
  writeFileSync(
    join(copy, 'pictures/LICENSE.md'),
    'Terms for the test pictures',
  );
  for (let i = 1; i <= 8; i += 1)
    writeFileSync(
      join(copy, `windows/more-${i}.js`),
      `export function render(host) { host.textContent = 'Number ${i}'; }\n`,
    );
  return copy;
}

/** A copy of this project as it is, for a test that changes its content. @returns {string} The folder. */
export function copyProject() {
  const copy = realpathSync(mkdtempSync(join(tmpdir(), 'aero-')));
  for (const path of [
    'package.json',
    'LICENSE',
    'aero.config.js',
    'media.json',
    'src',
    'scripts',
    'windows',
    'content',
    'brand',
    'sounds',
  ])
    cpSync(join(root, path), join(copy, path), { recursive: true });
  return copy;
}

/** @param {string} project @returns {string} The built site. */
export function buildProject(project) {
  execFileSync('node', ['scripts/build.js'], { cwd: project });
  return join(project, 'dist');
}
