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

  for (const [line, name] of [
    ["import fs from 'node:fs';", 'node:fs'],
    [
      "import data from '../content/data.json' with { type: 'json' };",
      '../content/data.json',
    ],
  ]) {
    writeFileSync(join(project, 'content/data.json'), '[]');
    addFile(`${line}\nexport function render() {}`);
    const run = build();
    assert.equal(run.status, 1);
    assert.ok(
      run.stderr.includes(`windows/notes.js imports "${name}"`),
      run.stderr,
    );
  }
});

test('every import is followed, and a window may show code with imports in it', () => {
  addEntry();
  writeFileSync(join(project, 'windows/a.js'), "export { b } from './b.js';");
  writeFileSync(join(project, 'windows/b.js'), 'export const b = 1;');
  writeFileSync(join(project, 'windows/c.js'), 'export const c = 1;');
  addFile(
    [
      "import { b } from './a.js'; import { c } from './c.js';",
      "/*\nimport x from './gone.js';\n*/",
      "const sample = `\nimport y from './gone-too.js';\n`;",
      'export const render = () => [b, c, sample];',
    ].join('\n'),
  );
  const run = build();
  assert.equal(run.status, 0, run.stderr);
  for (const name of ['a', 'b', 'c'])
    assert.ok(existsSync(join(project, `dist/windows/${name}.js`)), name);
});

test('a mistake in a file that a window imports is named with that file', () => {
  addEntry();
  writeFileSync(join(project, 'windows/a.js'), 'export const a = ;');
  addFile("import { a } from './a.js';\nexport const render = () => a;");
  assert.match(build().stderr, /\n {2}windows\/a\.js: .*, in line 1\n/);
});

test('a picture of a window is published once media.json accounts for it', () => {
  writeFileSync(join(project, 'windows/photo.png'), 'x');
  assert.match(build().stderr, /media\.json.*\n {2}windows\/photo\.png/);
  writeFileSync(
    join(project, 'media.json'),
    '{"windows/photo.png":{"source":"Drawn here","terms":"MIT"}}',
  );
  assert.equal(build().status, 0);
  assert.ok(existsSync(join(project, 'dist/windows/photo.png')));
});

test("a window's own styles go along and are linked, and those of a window not in the list stay home", () => {
  addEntry();
  addFile('export function render(host) { host.className = "notes"; }');
  writeFileSync(join(project, 'windows/notes.css'), '.notes { color: red; }');
  writeFileSync(join(project, 'windows/elsewhere.css'), '.x { color: blue; }');
  assert.equal(build().status, 0);
  assert.ok(existsSync(join(project, 'dist/windows/notes.css')));
  assert.ok(!existsSync(join(project, 'dist/windows/elsewhere.css')));
  const page = readFileSync(join(project, 'dist/index.html'), 'utf8');
  assert.match(page, /<link rel="stylesheet" href="windows\/notes\.css" \/>/);
  assert.doesNotMatch(page, /elsewhere\.css/);
});
