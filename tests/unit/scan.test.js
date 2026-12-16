import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { findLeaks } from '../../scripts/lib/leaks.js';

// Put together at run time, so that this file holds none of what it looks for.
const join2 = (/** @type {string[]} */ ...parts) => parts.join('');
const fakes = {
  'GitHub token': join2('gh', 'p_', 'a1B2'.repeat(9)),
  'API key': join2('s', 'k-', 'a1b2c3d4'.repeat(4)),
  'AWS key': join2('AK', 'IA', 'ABCD1234'.repeat(2)),
  'private key': join2('-----BEGIN RSA ', 'PRIVATE KEY-----'),
  'value that looks like a secret': join2(
    'api_',
    'key = "',
    'q7'.repeat(12),
    '"',
  ),
  'email address': join2('someone', '@', 'mail.test.io'),
  'phone number': join2('+1 415', '-555', '-0134'),
  'path of a personal folder': join2('/Us', 'ers/', 'someone/file'),
};

for (const [rule, text] of Object.entries(fakes))
  test(`finds this and does not repeat it: ${rule}`, () => {
    const found = findLeaks('a.js', `first line\nconst x = '${text}';`);
    assert.ok(found.some((x) => x.rule === rule && x.where === 'a.js:2'));
    assert.ok(!JSON.stringify(found).includes(text));
  });

test('leaves ordinary text alone', () => {
  for (const text of [
    'you@example.com',
    '1+brain@users.noreply.github.com',
    'token: ${{ secrets.SOME_LONG_NAME_FOR_A_TOKEN }}',
    'M13 39c7-9 14-9 20-3s12 5 18-2c-1 12-9 18-19 18',
    '2026-12-16T02:13:00',
    'the token is kept on the server',
  ])
    assert.deepEqual(findLeaks('a', text), [], text);
});

test('finds a private word in any case, and in a file that is not text', () => {
  assert.equal(findLeaks('a', 'About BLUE HERON', ['blue heron']).length, 1);
  assert.equal(
    findLeaks('a', Buffer.from('\0\0Blue Heron'), ['blue heron']).length,
    1,
  );
  assert.ok(
    !JSON.stringify(findLeaks('a', 'blue heron', ['blue heron'])).includes(
      'heron',
    ),
  );
});

/** @type {string} */
let repo;
const git = (/** @type {string[]} */ ...args) =>
  execFileSync('git', [
    '-C',
    repo,
    '-c',
    'user.name=x',
    '-c',
    'user.email=x@example.com',
    '-c',
    'commit.gpgsign=false',
    ...args,
  ]);
const scan = (/** @type {string[]} */ ...args) =>
  spawnSync('node', ['scripts/scan.js', '--root', repo, ...args], {
    cwd: resolve(import.meta.dirname, '../..'),
    encoding: 'utf8',
  });

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'aero-'));
  git('init', '-q');
  writeFileSync(join(repo, 'readme.txt'), 'Hello');
  git('add', '.');
  git('commit', '-qm', 'first');
});
afterEach(() => rmSync(repo, { recursive: true, force: true }));

test('a clean repository passes, and a file not yet added is looked at too', () => {
  assert.equal(scan('--history').status, 0);
  writeFileSync(join(repo, 'new.txt'), fakes['API key']);
  assert.equal(scan().status, 1);
});

test('a key that was removed again is still found in the history', () => {
  writeFileSync(join(repo, 'key.txt'), fakes['GitHub token']);
  git('add', '.');
  git('commit', '-qm', 'second');
  git('rm', '-q', 'key.txt');
  git('commit', '-qm', 'third');
  assert.equal(scan().status, 0);
  assert.equal(scan('--history').status, 1);
});

test('a private word stops it, also in a commit message', () => {
  const list = join(tmpdir(), `aero-words-${process.pid}.txt`);
  writeFileSync(list, 'blue heron\n');
  assert.equal(scan('--history', '--words', list).status, 0);
  git('commit', '-qm', 'about the Blue Heron', '--allow-empty');
  assert.equal(scan('--history', '--words', list).status, 1);
  rmSync(list);
});

test('a picture needs a source and terms', () => {
  writeFileSync(join(repo, 'cat.png'), 'x');
  assert.match(scan().stdout, /cat\.png {2}file with no source/);
  writeFileSync(
    join(repo, 'media.json'),
    '{"cat.png":{"source":"Drawn here","terms":"MIT"}}',
  );
  assert.equal(scan().status, 0);
});
