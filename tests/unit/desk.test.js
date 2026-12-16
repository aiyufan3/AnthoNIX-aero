import assert from 'node:assert/strict';
import { test } from 'node:test';
import { close, freeSlot, front, hide, show } from '../../src/desk.js';

/** @param {import('../../src/desk.js').Desk} desk */
const names = (desk) =>
  desk.map((x) => (x.hidden ? `(${x.id})` : x.id)).join(' ');
const three = show(show(show([], 'a'), 'b'), 'c');

test('a window opens in front, and opening it again only brings it forward', () => {
  assert.equal(names(three), 'a b c');
  assert.equal(names(show(three, 'a')), 'b c a');
  assert.equal(names(three), 'a b c');
});

test('a window that is put away gives the front to the next, and comes back in front', () => {
  const away = hide(three, 'c');
  assert.equal(names(away), '(c) a b');
  assert.equal(front(away), 'b');
  assert.equal(names(show(away, 'c')), 'a b c');
  assert.equal(front(hide(hide(away, 'a'), 'b')), undefined);
  assert.equal(hide(three, 'x'), three);
});

test('closing leaves the order of the others', () => {
  assert.equal(names(close(three, 'b')), 'a c');
  assert.equal(front([]), undefined);
});

test('a new window takes the first free step of the cascade', () => {
  assert.equal(freeSlot([]), 0);
  assert.equal(freeSlot([0, 2]), 1);
  assert.equal(freeSlot([1, 0]), 2);
});
