import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { findLeaks } from '../../scripts/lib/leaks.js';

// Put together at run time, so that this file holds none of what it looks for.
const join2 = (/** @type {string[]} */ ...parts) => parts.join('');
const fakes = {
  'GitHub token': join2('gh', 'p_', 'a1B2'.repeat(9)),
  'API key': join2('s', 'k-proj-', 'a1b2c3d4'.repeat(4)),
  'payment key': join2('s', 'k_live_', 'a1B2'.repeat(6)),
  'service token': join2('np', 'm_', 'a1B2'.repeat(9)),
  'webhook address': join2('https://hooks.', 'slack.com/services/', 'T0/B0/x'),
  'AWS key': join2('AK', 'IA', 'ABCD1234'.repeat(2)),
  'private key': join2('-----BEGIN RSA ', 'PRIVATE KEY-----'),
  password: join2('pass', 'word: "', 'hunter2!x', '"'),
  secret: join2('aws_secret_', 'access_key = ', 'a1B2'.repeat(10)),
  key: join2('ke', 'y: "', 'a1B2'.repeat(8), '"'),
  'sign-in header': join2('Authorization: Bea', 'rer ', 'a1B2'.repeat(6)),
  'secret in an address': join2('https://x.test/?to', 'ken=', 'a1B2'.repeat(6)),
  'secret in a setting': join2('PRIVATE_', 'KEY=0x', 'a1b2'.repeat(16)),
  'email address': join2('someone', '@', 'mail.test.io'),
  'phone number': join2('+1 415', '-555', '-0134'),
  'path of a personal folder': join2('/Us', 'ers/', 'someone/file'),
  'picture or sound written into text': join2(
    'da',
    'ta:image/png;',
    'base64,AAAA',
  ),
};

for (const [rule, text] of Object.entries(fakes))
  test(`finds this and does not repeat it: ${rule}`, () => {
    const found = findLeaks('a.js', `first line\n${text}`);
    assert.ok(found.some((x) => x.rule === rule && x.where === 'a.js:2'));
    assert.ok(!JSON.stringify(found).includes(text));
  });

test('leaves ordinary text alone', () => {
  for (const text of [
    'you@example.com',
    '1+brain@users.noreply.github.com',
    'git@github.com:someone/project.git',
    'logo@2x.png',
    'token: ${{ secrets.SOME_LONG_NAME_FOR_A_TOKEN_2 }}',
    "const token = localStorage.getItem('t');",
    'const key = process.env.MY_SERVICE_KEY_2;',
    "const storageKey = 'aero:windows';",
    "{ key: 'window.close' }",
    "{ keys: 'Ctrl+Shift+K' }",
    "token: 'var(--tint)'",
    'key: node-modules-linux-v20',
    'const nextToken = tokens[index2];',
    'API_KEY=',
    'API_KEY=<paste yours here>',
    '.sk-loading-spinner-with-a-long-name-2 {',
    'https://site.test/home/index.html',
    '/home/node/app',
    'M13 39c7-9 14-9 20-3s12 5 18-2c-1 12-9 18-19 18',
    '2026-12-16T02:13:00',
    'the token is kept on the server',
  ])
    assert.deepEqual(findLeaks('a', text), [], text);
});

test('a harmless match does not excuse a secret on the same line', () => {
  const line = `a: \${{ secrets.X }} ${fakes.password}`;
  assert.equal(findLeaks('a', line).length, 1);
});

test('finds a private word however it is written, and never repeats it', () => {
  const words = ['blue heron', 'café noir'];
  for (const text of [
    'About BLUE HERON',
    'blue-heron',
    'blue\n  heron',
    'Cafe\u0301 Noir',
    Buffer.from('\0\0Blue Heron'),
    Buffer.from('\0\0Café Noir'),
    Buffer.from('blue heron', 'utf16le'),
  ]) {
    const found = findLeaks('a', text, words);
    assert.equal(found.length, 1, String(text));
    assert.doesNotMatch(JSON.stringify(found), /heron|noir/i);
  }
  assert.deepEqual(findLeaks('a', 'a blue car, a heron', words), []);
});

test('finds every kind of long key, wherever its hyphens are', () => {
  const letters =
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  for (const start of ['ant-api03-', 'proj-', ''])
    for (let i = 0; i < 500; i += 1) {
      const key = Array.from(
        { length: 60 },
        () => letters[Math.floor(Math.random() * 64)],
      );
      const text = join2('s', 'k-', start, 'a1B', ...key);
      assert.equal(findLeaks('a', text).length > 0, true, text.slice(3));
    }
});

test('a long line of drawing data takes no time', () => {
  const start = performance.now();
  findLeaks('a', 'M13.5-20.3c7-9.1+14'.repeat(20000));
  assert.ok(performance.now() - start < 2000);
});

test('a key is found in a file that is not text', () => {
  const key = fakes['GitHub token'];
  assert.equal(findLeaks('a', Buffer.from(`\0${key}`)).length, 1);
  assert.equal(findLeaks('a', Buffer.from(key, 'utf16le')).length, 1);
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

test('a private word stops it in a message, a branch, a tag and an old name, and stays out of the report', () => {
  const words = join(repo, '.git/words.txt');
  writeFileSync(words, 'blue heron\n');
  const run = () => scan('--history', '--words', words);
  assert.equal(run().status, 0);

  git('branch', 'blue-heron');
  assert.match(run().stdout, /branch or tag/);
  git('branch', '-D', 'blue-heron');
  git('tag', '-a', 'v1', '-m', 'Blue Heron');
  assert.match(run().stdout, /branch or tag/);
  git('tag', '-d', 'v1');
  assert.equal(run().status, 0);

  // The same content under another name: git keeps it once.
  git('mv', 'readme.txt', 'blue-heron.txt');
  git('commit', '-qm', 'second');
  git('mv', 'blue-heron.txt', 'readme.txt');
  git('commit', '-qm', 'third');
  const named = run();
  assert.equal(named.status, 1);
  assert.match(named.stdout, /hidden name 1.*in the name/);
  assert.doesNotMatch(named.stdout, /heron/i);

  git('commit', '-qm', 'about the Blue Heron', '--allow-empty');
  assert.match(run().stdout, /message/);
});

test('a picture needs a source and terms, now and in every commit', () => {
  writeFileSync(join(repo, 'cat.png'), 'x');
  assert.match(scan().stdout, /cat\.png {2}file with no source/);
  git('add', '.');
  git('commit', '-qm', 'second');
  assert.match(scan('--history').stdout, /[0-9a-f]{7} cat\.png/);
  // Accounted for one commit later.
  writeFileSync(
    join(repo, 'media.json'),
    '{"cat.png":{"source":"Drawn here","terms":"MIT"}}',
  );
  git('add', '.');
  git('commit', '-qm', 'third');
  assert.equal(scan('--history').status, 0);
  // And after it has left the project.
  git('rm', '-q', 'cat.png');
  writeFileSync(
    join(repo, 'media.json'),
    '{"dog.png":{"source":"Drawn here","terms":"MIT"}}',
  );
  git('add', '.');
  git('commit', '-qm', 'fourth');
  assert.equal(scan('--history').status, 0);
});

test('a built folder is looked at too: contents, names and pictures', () => {
  writeFileSync(join(repo, '.gitignore'), 'dist/\n');
  const dist = join(repo, 'dist');
  mkdirSync(dist);
  writeFileSync(join(dist, 'index.html'), 'fine');
  assert.equal(scan('--dir', 'dist').status, 0);
  writeFileSync(join(dist, 'main.js'), fakes['API key']);
  assert.match(scan('--dir', 'dist').stdout, /dist\/main\.js:1 {2}API key/);
  rmSync(join(dist, 'main.js'));
  writeFileSync(join(dist, 'cat.png'), 'x');
  assert.match(scan('--dir', 'dist').stdout, /dist\/cat\.png/);
});

test('people who signed a commit off, links and old mistakes in media.json do not stop it', () => {
  symlinkSync('.git', join(repo, 'link'));
  writeFileSync(join(repo, 'media.json'), '{ not json');
  git('add', '.');
  git(
    'commit',
    '-qm',
    `second\n\nSigned-off-by: Some One <${fakes['email address']}>`,
  );
  writeFileSync(
    join(repo, 'media.json'),
    '{"a.png":{"source":"x","terms":"y"}}',
  );
  git('add', '.');
  git('commit', '-qm', 'third');
  const run = scan('--history');
  assert.equal(run.status, 0, run.stdout + run.stderr);
});

test('a private name of a file is found before and after the build', () => {
  const words = join(repo, '.git/words.txt');
  writeFileSync(words, 'blue heron\n');
  mkdirSync(join(repo, 'dist'));
  writeFileSync(join(repo, '.gitignore'), 'dist/\n');
  writeFileSync(join(repo, 'dist/blue-heron.js'), '');
  assert.equal(scan('--words', words).status, 0);
  const built = scan('--words', words, '--dir', 'dist');
  assert.match(built.stdout, /hidden name 1.*in the name/);
  rmSync(join(repo, 'dist/blue-heron.js'));
  writeFileSync(join(repo, 'blue heron.txt'), '');
  const before = scan('--words', words);
  assert.match(before.stdout, /hidden name 1.*in the name/);
  assert.doesNotMatch(before.stdout + built.stdout, /heron/i);
});

test('an allowed finding stays allowed in the history', () => {
  writeFileSync(join(repo, 'a.txt'), fakes['phone number']);
  git('add', '.');
  git('commit', '-qm', 'second');
  const lines = scan('--history').stdout.split('\n').slice(1).filter(Boolean);
  assert.equal(lines.length, 2);
  writeFileSync(
    join(repo, 'scan-allow.txt'),
    `# a made-up number\n${lines[1]}\n`,
  );
  git('add', '.');
  git('commit', '-qm', 'third');
  assert.equal(scan('--history').status, 0);
});

test('a private word in the address of a helper is found', () => {
  const words = join(repo, '.git/words.txt');
  writeFileSync(words, 'blue-heron\n');
  git(
    'commit',
    '-qm',
    'x\n\nCo-authored-by: A B <a@blue-heron.example.com>',
    '--allow-empty',
  );
  assert.equal(scan('--history').status, 0);
  assert.equal(scan('--history', '--words', words).status, 1);
});

test('a harmless finding can be allowed, a private word cannot', () => {
  const words = join(repo, '.git/words.txt');
  writeFileSync(words, 'blue heron\n');
  writeFileSync(join(repo, 'a.txt'), `${fakes['phone number']}\nblue heron\n`);
  const lines = scan('--words', words)
    .stdout.split('\n')
    .slice(1)
    .filter(Boolean);
  assert.equal(lines.length, 2);
  writeFileSync(
    join(repo, 'scan-allow.txt'),
    `# a made-up number\n${lines.join('\n')}\n`,
  );
  const run = scan('--words', words);
  assert.equal(run.status, 1);
  assert.match(run.stdout, /: 1 found\n {2}a\.txt:2 {2}private word/);
});

test('an address meant to be public is allowed wherever it is, and no other', () => {
  const mine = fakes['email address'];
  const other = join2('someone', '@', 'other.test.io');
  writeFileSync(join(repo, 'a.txt'), `${mine}\n`);
  git('add', '.');
  git('commit', '-qm', 'an address');
  mkdirSync(join(repo, 'built'));
  writeFileSync(
    join(repo, 'built/page.txt'),
    `write to ${mine.toUpperCase()}\n`,
  );
  assert.equal(scan('--history', '--dir', 'built').status, 1);
  writeFileSync(
    join(repo, 'scan-allow.txt'),
    `# My own address, on purpose\nemail ${mine}\n`,
  );
  git('add', '.');
  git('commit', '-qm', 'allow it');
  assert.equal(scan('--history', '--dir', 'built').status, 0);
  writeFileSync(join(repo, 'built/page.txt'), `${mine}\n${other}\n`);
  const run = scan('--dir', 'built');
  assert.equal(run.status, 1);
  assert.match(
    run.stdout,
    /: 1 found\n {2}built\/page\.txt:2 {2}email address/,
  );
});
