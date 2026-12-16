import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, test } from 'node:test';
import own from '../../aero.config.js';
import { configProblems } from '../../scripts/lib/config.js';
import config from '../site/aero.config.js';
import { makeProject } from '../site/make.js';

const root = makeProject();
const other = mkdtempSync(join(tmpdir(), 'aero-'));
after(() =>
  [root, other].forEach((x) => rmSync(x, { recursive: true, force: true })),
);

/** @param {Record<string, unknown>} change */
const problems = (change) => configProblems({ ...config, ...change }, root);
const entry = { id: 'first', title: 'First', icon: 'globe' };

test('the configuration in the repository is right', async () => {
  assert.deepEqual(
    await configProblems(own, resolve(import.meta.dirname, '../..')),
    [],
  );
  assert.deepEqual(await configProblems(config, root), []);
});

test('a missing field, an unknown field and a wrong value are each named', async () => {
  const { title, ...rest } = config;
  assert.ok(title);
  assert.deepEqual(await configProblems(rest, root), ['title: is missing']);
  assert.deepEqual(await problems({ titel: 'x' }), [
    'titel: is not a known field',
  ]);
  assert.deepEqual(await problems({ name: ' ' }), ['name: must be some text']);
  assert.match((await problems({ tint: 'blue' }))[0], /^tint: /);
  assert.match((await problems({ listed: 'no' }))[0], /^listed: /);
  assert.match((await problems({ lang: 'English!' }))[0], /^lang: /);
  assert.deepEqual(await configProblems(null, root), [
    'the file must export an object by default',
  ]);
});

test('a picture must be a file of the project', async () => {
  assert.deepEqual(await problems({ logo: 'pictures/none.svg' }), [
    'logo: there is no file "pictures/none.svg"',
  ]);
  assert.match(
    (await problems({ wallpaper: '../outside.svg' }))[0],
    /^wallpaper: .*inside/,
  );
  assert.match((await problems({ logo: '/etc/x.png' }))[0], /^logo: .*inside/);
});

test('each wrong window is named by its place in the list', async () => {
  assert.match((await problems({ windows: [] }))[0], /^windows: /);
  assert.deepEqual(await problems({ windows: [entry, entry] }), [
    'windows[1].id: "first" is used twice',
  ]);
  assert.deepEqual(await problems({ windows: [{ ...entry, id: 'nowhere' }] }), [
    'windows[0].id: there is no file "windows/nowhere.js"',
  ]);
  assert.match(
    (await problems({ windows: [{ ...entry, id: '../x' }] }))[0],
    /^windows\[0\]\.id: /,
  );
  assert.match(
    (await problems({ windows: [{ ...entry, icon: 'toString' }] }))[0],
    /^windows\[0\]\.icon: /,
  );
  assert.match(
    (await problems({ windows: [{ ...entry, colour: 'red' }] }))[0],
    /^windows\[0\]\.colour: /,
  );
});

test('a window file that cannot run is named too', async () => {
  mkdirSync(join(other, 'windows'));
  mkdirSync(join(other, 'pictures'));
  for (const name of ['logo.svg', 'wallpaper.svg'])
    writeFileSync(join(other, 'pictures', name), '');
  writeFileSync(join(other, 'windows/empty.js'), 'export const x = 1;');
  writeFileSync(
    join(other, 'windows/early.js'),
    'document.title = "x"; export function render() {}',
  );
  const found = await configProblems(
    {
      ...config,
      windows: [
        { ...entry, id: 'empty' },
        { ...entry, id: 'early' },
      ],
    },
    other,
  );
  assert.equal(found.length, 2);
  assert.match(found[0], /empty\.js must export a function called render/);
  assert.match(found[1], /early\.js does not load .*inside render/);
});

test('a list is not text, and a picture must be a file of exactly that name', async () => {
  assert.match((await problems({ lang: ['en'] }))[0], /^lang: /);
  assert.match((await problems({ lang: 'en-a' }))[0], /^lang: /);
  assert.match((await problems({ tint: ['#3aa0e8'] }))[0], /^tint: /);
  assert.match(
    (await problems({ logo: 'pictures/Logo.svg' }))[0],
    /^logo: there is no file/,
  );
  assert.match(
    (await problems({ logo: 'pictures/a#b.svg' }))[0],
    /^logo: use only/,
  );
  mkdirSync(join(other, 'folder.svg'));
  assert.ok(
    (await configProblems({ ...config, logo: 'folder.svg' }, other)).includes(
      'logo: there is no file "folder.svg"',
    ),
  );
});
