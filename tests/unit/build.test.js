import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import config from '../../aero.config.js';

const root = resolve(import.meta.dirname, '../..');
const folder = mkdtempSync(join(tmpdir(), 'aero-'));
after(() => rmSync(folder, { recursive: true, force: true }));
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

test('another configuration makes another site, with nothing left of the first name', () => {
  const run = build({
    name: 'Blue Harbour',
    title: 'Blue Harbour, a desk by the sea',
    description: 'Tea & "quotes" </script><b>',
  });
  assert.equal(run.status, 0, run.stderr);
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(page, /<title>Blue Harbour, a desk by the sea<\/title>/);
  assert.match(page, /og:title" content="Blue Harbour, a desk by the sea"/);
  assert.match(page, /og:site_name" content="Blue Harbour"/);
  assert.match(
    page,
    /og:description" content="Tea &amp; &quot;quotes&quot; &lt;\/script&gt;&lt;b&gt;"/,
  );
  assert.equal(page.split('</script>').length, 3);
  assert.ok(!site().toLowerCase().includes(config.name.toLowerCase()));
  const data = /id="aero-config">(.*?)<\/script>/s.exec(page)?.[1] ?? '';
  assert.equal(JSON.parse(data).description, 'Tea & "quotes" </script><b>');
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

test('a folder that is not an earlier build is never replaced', () => {
  const precious = join(folder, 'precious');
  mkdirSync(precious);
  writeFileSync(join(precious, 'keep.txt'), 'x');
  assert.equal(build({}, precious).status, 1);
  assert.ok(existsSync(join(precious, 'keep.txt')));
  assert.equal(build({}, join(root, 'src')).status, 1);
  assert.equal(build({}, root).status, 1);
});
