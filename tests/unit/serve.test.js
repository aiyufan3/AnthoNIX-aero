import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileFor } from '../../scripts/serve.js';

const dir = resolve('/site');

test('an address leads to its file under the path the site stands on', () => {
  assert.equal(fileFor(dir, '/aero/', '/aero/'), join(dir, 'index.html'));
  assert.equal(
    fileFor(dir, '/aero/', '/aero/src/main.js?x=1'),
    join(dir, 'src/main.js'),
  );
});

test('an address outside the site leads nowhere', () => {
  for (const url of [
    '/',
    '/other/x',
    '/aero/../secret',
    '/aero/%2e%2e/secret',
    '/aero/%2e%2e%2fsite-two/x',
    '/aero/%zz',
    '/aero/%00',
  ])
    assert.equal(fileFor(dir, '/aero/', url), null, url);
});
