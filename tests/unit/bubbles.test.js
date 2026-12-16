import assert from 'node:assert/strict';
import { test } from 'node:test';
import { field } from '../../src/bubbles.js';

const options = { seed: 3, from: 1, to: 2 };

test('the same seed gives the same field, and another seed another', () => {
  assert.deepEqual(field(20, options), field(20, options));
  assert.notDeepEqual(field(20, options), field(20, { ...options, seed: 4 }));
});

test('each bubble keeps to its lane, its size and its time', () => {
  field(20, options).forEach((bubble, lane) => {
    assert.ok(bubble.x >= lane * 5 && bubble.x <= (lane + 1) * 5, 'lane');
    assert.ok(bubble.size >= 8 && bubble.size <= 64, 'size');
    assert.ok(bubble.delay >= 1 && bubble.delay <= 2, 'delay');
    assert.ok(bubble.rise > 0, 'rise');
  });
});

test('large bubbles rise faster than small ones', () => {
  const all = field(400).toSorted((a, b) => a.size - b.size);
  /** @param {typeof all} some */
  const mean = (some) => some.reduce((sum, x) => sum + x.rise, 0) / some.length;
  assert.ok(mean(all.slice(-100)) < mean(all.slice(0, 100)));
});
