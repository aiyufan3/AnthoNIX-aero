import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import config from '../site/aero.config.js';
import { makeProject } from '../site/make.js';

const here = resolve(import.meta.dirname, '../..');
const root = makeProject();
const folder = mkdtempSync(join(tmpdir(), 'aero-'));
after(() =>
  [root, folder].forEach((x) => rmSync(x, { recursive: true, force: true })),
);
// Its files are modules, as they are in a project.
writeFileSync(join(folder, 'package.json'), '{"type":"module"}');
const out = join(folder, 'site');

/** @param {object} change @param {string} [to] */
function build(change, to = out) {
  const file = join(folder, `config-${Math.random().toString(36).slice(2)}.js`);
  writeFileSync(
    file,
    `export default ${JSON.stringify({ ...config, ...change })};`,
  );
  return spawnSync(
    'node',
    ['scripts/build.js', '--config', file, '--out', to],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
}
/** Everything a visitor can be sent, as one text. */
const site = () =>
  readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((x) => x.isFile())
    .map((x) => readFileSync(join(x.parentPath, x.name), 'utf8'))
    .join('\n');

test('another configuration makes another site, with nothing left of the first', () => {
  const first = {
    name: 'Zebra Meridian',
    title: 'Zebra title',
    description: 'Zebra words',
  };
  assert.equal(build(first).status, 0);
  assert.match(site(), /Zebra Meridian/);
  const run = build({
    name: 'Blue "Harbour" <b>',
    title: 'A desk & a </title><i>',
    description: 'Tea & "quotes" </script><b>',
  });
  assert.equal(run.status, 0, run.stderr);
  assert.doesNotMatch(site(), /zebra/i);

  const page = readFileSync(join(out, 'index.html'), 'utf8');
  const name = 'Blue &quot;Harbour&quot; &lt;b&gt;';
  const title = 'A desk &amp; a &lt;/title&gt;&lt;i&gt;';
  const description = 'Tea &amp; &quot;quotes&quot; &lt;/script&gt;&lt;b&gt;';
  for (const part of [
    `<title>${title}</title>`,
    `og:title" content="${title}"`,
    `og:site_name" content="${name}"`,
    `og:description" content="${description}"`,
    `name="description" content="${description}"`,
    `<h1 class="visually-hidden">${name}</h1>`,
    `<p id="startup-name" class="startup-name">${name}</p>`,
    'It needs JavaScript to run.',
  ])
    assert.ok(page.includes(part), part);
  const data = /id="config">(.*?)<\/script>/s.exec(page)?.[1] ?? '';
  assert.equal(JSON.parse(data).description, 'Tea & "quotes" </script><b>');
});

test('the name of this project stands in the configuration alone, never in the code', () => {
  for (const folder of ['src', 'windows'])
    for (const entry of readdirSync(join(here, folder), {
      recursive: true,
      withFileTypes: true,
    }))
      if (entry.isFile())
        assert.doesNotMatch(
          readFileSync(join(entry.parentPath, entry.name), 'utf8'),
          /anthonix/i,
          entry.name,
        );
});

test('the startup sound, and the Enter button that plays it, come only when there is one', () => {
  const page = () => readFileSync(join(out, 'index.html'), 'utf8');
  writeFileSync(join(root, 'pictures/hello.mp3'), 'not really a sound');
  assert.equal(build({ sound: 'pictures/hello.mp3' }).status, 0);
  assert.ok(existsSync(join(out, 'pictures/hello.mp3')));
  assert.match(page(), /<button type="button" class="startup-enter">Enter</);
  assert.equal(build({ sound: null }).status, 0);
  assert.ok(!existsSync(join(out, 'pictures/hello.mp3')));
  assert.doesNotMatch(page(), /startup-enter/);
  rmSync(join(root, 'pictures/hello.mp3'));
});

test('the tint and the wallpaper are in a style sheet of the site, there from the first picture', () => {
  assert.equal(build({ tint: '#123abc' }).status, 0);
  assert.equal(
    readFileSync(join(out, 'theme.css'), 'utf8'),
    ':root {\n  --tint: #123abc;\n}\n\nbody {\n  background-image: url("pictures/wallpaper.svg");\n}\n',
  );
  assert.match(
    readFileSync(join(out, 'index.html'), 'utf8'),
    /<link rel="stylesheet" href="theme.css" \/>/,
  );
});

test('every blur has the name older Safari knows it by', () => {
  for (const name of readdirSync(join(here, 'src/styles'))) {
    const css = readFileSync(join(here, 'src/styles', name), 'utf8');
    const plain = [...css.matchAll(/^\s*backdrop-filter: ([^;]+);$/gm)];
    const prefixed = [
      ...css.matchAll(/^\s*-webkit-backdrop-filter: ([^;]+);$/gm),
    ];
    assert.deepEqual(
      prefixed.map((x) => x[1]),
      plain.map((x) => x[1]),
      name,
    );
  }
});

test('search engines stay away until the configuration lets them in', () => {
  build({ listed: false });
  assert.match(site(), /name="robots" content="noindex, nofollow"/);
  build({ listed: true });
  assert.match(site(), /name="robots" content="index, follow"/);
});

test('a wrong configuration stops the build, names the field and keeps the last good site', () => {
  assert.equal(build({ name: 'Good' }).status, 0);
  const run = build({ tint: 'blue', windows: [] });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /tint: /);
  assert.match(run.stderr, /windows: /);
  assert.match(site(), /<title>/);
  assert.ok(!readdirSync(folder).some((name) => name.includes('draft')));
});

test('only an earlier build is ever replaced', () => {
  const precious = join(folder, 'precious');
  mkdirSync(join(precious, 'src'), { recursive: true });
  writeFileSync(join(precious, 'index.html'), 'x');
  writeFileSync(join(precious, 'src/keep.txt'), 'x');
  for (const to of [precious, join(root, 'src'), root, folder]) {
    const run = build({}, to);
    assert.equal(run.status, 1);
    assert.match(run.stderr, /holds something that no build made/);
  }
  assert.ok(existsSync(join(precious, 'src/keep.txt')));
  assert.ok(existsSync(join(root, 'src/main.js')));
});

test('a new folder is made where asked, open to a web server, with the terms inside', () => {
  const deep = join(folder, 'not/there/yet');
  assert.equal(build({}, deep).status, 0);
  assert.equal(statSync(deep).mode & 0o777, 0o755);
  assert.ok(existsSync(join(deep, 'LICENSE')));
  assert.ok(existsSync(join(deep, 'pictures/LICENSE.md')));
});

test('a mistake in writing the file is named with its line', () => {
  const file = join(folder, 'typo.js');
  writeFileSync(file, "export default {\n  name: 'x'\n  title: 'y',\n};\n");
  const run = spawnSync(
    'node',
    ['scripts/build.js', '--config', file, '--out', out],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
  assert.equal(run.status, 1);
  assert.match(run.stderr, /typo\.js does not load: .*line 3/);
});

test('an earlier build that something was added to is not replaced either', () => {
  const site = join(folder, 'pages');
  assert.equal(build({}, site).status, 0);
  writeFileSync(join(site, '.DS_Store'), '');
  assert.equal(build({}, site).status, 0);
  mkdirSync(join(site, '.git'));
  writeFileSync(join(site, '.git/HEAD'), 'x');
  assert.equal(build({}, site).status, 1);
  assert.ok(existsSync(join(site, '.git/HEAD')));
});

test('a place that cannot be built in, and a file that waits for ever, are named', () => {
  const file = join(folder, 'a-file');
  writeFileSync(file, '');
  assert.match(
    build({}, join(file, 'site')).stderr,
    /^\nNot built\. .*cannot be made/,
  );
  const waits = join(folder, 'waits.js');
  writeFileSync(waits, 'await new Promise(() => {});\nexport default {};');
  const run = spawnSync(
    'node',
    ['scripts/build.js', '--config', waits, '--out', out],
    {
      cwd: root,
      encoding: 'utf8',
    },
  );
  assert.notEqual(run.status, 0);
  assert.match(run.stderr, /waits for something that never comes/);
  assert.ok(!readdirSync(folder).some((name) => name.includes('draft')));
});
