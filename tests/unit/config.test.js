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
  // The tint goes into a style sheet, so nothing but the colour may get in.
  assert.match(
    (await problems({ tint: '#123456; } body { color: red' }))[0],
    /^tint: /,
  );
  assert.match((await problems({ tint: 'x #123456' }))[0], /^tint: /);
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
  // A path goes into a style sheet and an address, so it holds no quotes, brackets or spaces.
  for (const wallpaper of [
    'pictures/a"b.svg',
    'pictures/a)b.svg',
    'pictures/a b.svg',
  ])
    assert.match(
      (await problems({ wallpaper }))[0],
      /^wallpaper: use only letters/,
    );
});

test('the sound is a sound file of the project, or null for none', async () => {
  const { sound, ...rest } = config;
  assert.equal(sound, null);
  assert.deepEqual(await configProblems(rest, root), ['sound: is missing']);
  assert.deepEqual(await problems({ sound: 'pictures/none.mp3' }), [
    'sound: there is no file "pictures/none.mp3"',
  ]);
  assert.match(
    (await problems({ sound: 'pictures/logo.svg' }))[0],
    /^sound: must be the path of a sound, or null/,
  );
  assert.match((await problems({ sound: '../x.mp3' }))[0], /^sound: .*inside/);
});

test('the repository is an https address, or null for none', async () => {
  assert.deepEqual(await problems({ repository: 'https://example.com/x' }), []);
  for (const repository of [
    'http://example.com',
    'example.com',
    'https://a b',
    3,
  ])
    assert.match((await problems({ repository }))[0], /^repository: /);
});

test('the proxy is a plain address, or one on this computer, and may be null or left out', async () => {
  assert.ok(!('proxy' in config));
  for (const proxy of [
    null,
    'https://ask.example.workers.dev',
    'https://example.com/api/ask',
    'https://ask.example.com:8443/',
    'http://localhost:8787',
    'http://127.0.0.1:8787/ask',
    'https://localhost:8787',
  ])
    assert.deepEqual(await problems({ proxy }), [], String(proxy));
  // It goes into the page's security policy, so nothing but an address may get in.
  for (const proxy of [
    'http://ask.example.com',
    'ask.example.com',
    'https://example.com/ask?key=1',
    'https://example.com/ask#here',
    'https://name:secret@example.com',
    "https://example.com/' 'unsafe-inline",
    'https://example.com; script-src *',
    'https://example.com/a b',
    'javascript:alert(1)',
    'https://',
    '',
    3,
    true,
  ])
    assert.match(
      (await problems({ proxy }))[0] ?? '',
      /^proxy: /,
      String(proxy),
    );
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
