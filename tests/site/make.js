// Puts a whole project together in a folder of its own: this one's code with other windows and another
// configuration. Nobody who makes the desktop their own has to look after it.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** @returns {string} The folder. */
export function makeProject() {
  const copy = realpathSync(mkdtempSync(join(tmpdir(), 'aero-')));
  for (const path of ['package.json', 'LICENSE', 'src', 'scripts', 'brand'])
    cpSync(join(root, path), join(copy, path), { recursive: true });
  for (const path of ['aero.config.js', 'windows'])
    cpSync(join(root, 'tests/site', path), join(copy, path), {
      recursive: true,
    });
  for (let i = 1; i <= 8; i += 1)
    writeFileSync(
      join(copy, `windows/more-${i}.js`),
      `export function render(host) { host.textContent = 'Number ${i}'; }\n`,
    );
  return copy;
}

/** @param {string} project @returns {string} The built site. */
export function buildProject(project) {
  execFileSync('node', ['scripts/build.js'], { cwd: project });
  return join(project, 'dist');
}
