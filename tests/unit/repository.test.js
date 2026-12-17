import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '../..');
const TEXT = /\.(?:js|mjs|json|md|css|html|txt|yml|yaml|svg)$/;

test('no file holds what a merge left unresolved', () => {
  const files = execFileSync(
    'git',
    [
      '-C',
      root,
      'ls-files',
      '-z',
      '--cached',
      '--others',
      '--exclude-standard',
    ],
    { encoding: 'utf8' },
  )
    .split('\0')
    .filter((path) => TEXT.test(path));
  const left = files.filter((path) => {
    /** @type {string} */
    let text;
    try {
      text = readFileSync(join(root, path), 'utf8');
    } catch {
      return false;
    }
    // Seven of a sign at the start of a line, as a merge writes them, also after a formatter has spaced them out.
    return /^(?:<{7}|={7}|>{7})(?: |$)|^(?:> ){6}> /m.test(text);
  });
  assert.deepEqual(left, []);
});
