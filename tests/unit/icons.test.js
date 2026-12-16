import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fingerprint, ico, iconsFor } from '../../scripts/lib/icons.js';

const root = mkdtempSync(join(tmpdir(), 'aero-'));
after(() => rmSync(root, { recursive: true, force: true }));
mkdirSync(join(root, 'art'));
const write = (name, text) => writeFileSync(join(root, 'art', name), text);

test('the icons count only while the logo is the one they were made from', () => {
  write('logo.svg', '<svg/>');
  assert.equal(iconsFor(root, 'art/logo.svg'), null);
  write('favicon.ico', 'x');
  write('apple-touch-icon.png', 'x');
  assert.equal(iconsFor(root, 'art/logo.svg'), null, 'no record of the logo');
  write(
    'icons.json',
    JSON.stringify({
      logo: 'logo.svg',
      sha256: fingerprint(Buffer.from('<svg/>')),
    }),
  );
  assert.deepEqual(iconsFor(root, 'art/logo.svg'), {
    ico: 'art/favicon.ico',
    touch: 'art/apple-touch-icon.png',
  });
  write('mark.svg', '<svg/>');
  assert.equal(
    iconsFor(root, 'art/mark.svg'),
    null,
    'the same picture under another name',
  );
  write('logo.svg', '<svg></svg>');
  assert.equal(iconsFor(root, 'art/logo.svg'), null, 'another logo');
  write('logo.svg', '<svg/>');
  write('icons.json', 'not json');
  assert.equal(iconsFor(root, 'art/logo.svg'), null, 'a broken record');
});

test('the icons of the repository were made from its logo', () => {
  assert.notEqual(
    iconsFor(join(import.meta.dirname, '../..'), 'brand/logo.svg'),
    null,
    'brand/logo.svg has changed since its icons were made: run npm run icons',
  );
});

test('an .ico holds each picture with its size, where its head says', () => {
  const images = [
    { size: 16, png: Buffer.from('sixteen') },
    { size: 256, png: Buffer.from('big') },
  ];
  const file = ico(images);
  assert.deepEqual(
    [file.readUInt16LE(0), file.readUInt16LE(2), file.readUInt16LE(4)],
    [0, 1, 2],
  );
  images.forEach(({ size, png }, i) => {
    const at = 6 + 16 * i;
    assert.equal(file.readUInt8(at), size < 256 ? size : 0);
    assert.equal(file.readUInt8(at + 1), size < 256 ? size : 0);
    assert.equal(file.readUInt16LE(at + 4), 1, 'planes');
    assert.equal(file.readUInt16LE(at + 6), 32);
    const length = file.readUInt32LE(at + 8);
    const offset = file.readUInt32LE(at + 12);
    assert.deepEqual(file.subarray(offset, offset + length), png);
  });
});
