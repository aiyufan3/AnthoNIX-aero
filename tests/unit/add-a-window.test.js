import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { after, beforeEach, test } from 'node:test';
import { importsOf } from '../../scripts/steps/10-files.js';
import { makeProject } from '../site/make.js';

/** @type {string[]} */
const made = [];
let project = '';
beforeEach(() => {
  project = makeProject();
  made.push(project);
});
after(() => made.forEach((x) => rmSync(x, { recursive: true, force: true })));

const build = () =>
  spawnSync('node', ['scripts/build.js'], { cwd: project, encoding: 'utf8' });
const addEntry = () => {
  const file = join(project, 'aero.config.js');
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace(
      'windows: [',
      "windows: [{ id: 'notes', title: 'Notes', icon: 'book' },",
    ),
  );
};
/** @param {string} code */
const addFile = (code) =>
  writeFileSync(join(project, 'windows/notes.js'), code);

test('a new window takes one entry and one file', () => {
  addEntry();
  addFile('export function render(host) { host.textContent = "Hello"; }');
  assert.equal(build().status, 0);
  assert.ok(existsSync(join(project, 'dist/windows/notes.js')));
  assert.match(
    readFileSync(join(project, 'dist/index.html'), 'utf8'),
    /"id":"notes"/,
  );
});

test('a window that is not in the configuration is not published', () => {
  addFile('export function render() {}');
  assert.equal(build().status, 0);
  assert.ok(!existsSync(join(project, 'dist/windows/notes.js')));
});

test('what a window imports goes along, and what a browser cannot load stops the build', () => {
  addEntry();
  mkdirSync(join(project, 'content'));
  writeFileSync(join(project, 'content/list.js'), 'export const list = [];');
  addFile(
    "import { list } from '../content/list.js';\nexport const render = () => list;",
  );
  assert.equal(build().status, 0);
  assert.ok(existsSync(join(project, 'dist/content/list.js')));

  addFile("import fs from 'node:fs';\nexport const render = () => fs;");
  const run = build();
  assert.equal(run.status, 1);
  assert.match(run.stderr, /windows\/notes\.js imports "node:fs"/);
});

test('reads imports, and not types in comments', () => {
  assert.deepEqual(
    importsOf(
      [
        "import a from './a.js';",
        "import {\n  b,\n} from './b.js';",
        "export * from './c.js';",
        "import './d.js';",
        "const e = await import('./e.js');",
        "/** @type {import('./types.js').X} */",
        "// import x from './f.js';",
      ].join('\n'),
    ),
    ['./a.js', './b.js', './c.js', './d.js', './e.js'],
  );
});
