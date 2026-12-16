import assert from 'node:assert/strict';
import { test } from 'node:test';
import { close, freeSlot, front, raise } from '../../src/desk.js';

test('a window opens in front, and opening it again only raises it', () => {
  const two = raise(raise([], 'a'), 'b');
  assert.deepEqual(two, ['a', 'b']);
  assert.deepEqual(raise(two, 'a'), ['b', 'a']);
  assert.deepEqual(two, ['a', 'b']);
});

test('closing leaves the order of the others, and the next one in front', () => {
  assert.deepEqual(close(['a', 'b', 'c'], 'b'), ['a', 'c']);
  assert.equal(front(close(['a', 'b'], 'b')), 'a');
  assert.equal(front([]), undefined);
});

test('a new window takes the first free step of the cascade', () => {
  assert.equal(freeSlot([]), 0);
  assert.equal(freeSlot([0, 2]), 1);
  assert.equal(freeSlot([1, 0]), 2);
});
