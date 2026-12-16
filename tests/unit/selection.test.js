import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxBetween, nextTo, touched } from '../../src/selection.js';

/** A grid of 40 by 40 boxes, 50 apart: columns across, rows down. @param {number} columns @param {number} rows */
const grid = (columns, rows) =>
  Array.from({ length: columns * rows }, (_, i) => {
    const left = (i % columns) * 50;
    const top = Math.floor(i / columns) * 50;
    return { left, top, right: left + 40, bottom: top + 40 };
  });

test('a box is the same whichever way it was drawn', () => {
  const box = { left: 10, top: 20, right: 30, bottom: 40 };
  assert.deepEqual(boxBetween({ x: 10, y: 20 }, { x: 30, y: 40 }), box);
  assert.deepEqual(boxBetween({ x: 30, y: 40 }, { x: 10, y: 20 }), box);
  assert.deepEqual(boxBetween({ x: 30, y: 20 }, { x: 10, y: 40 }), box);
});

test('a box selects what it overlaps, and nothing it only meets at an edge', () => {
  const boxes = grid(3, 3);
  assert.deepEqual(
    touched({ left: 35, top: 35, right: 55, bottom: 55 }, boxes),
    [0, 1, 3, 4],
  );
  assert.deepEqual(
    touched({ left: 40, top: 0, right: 50, bottom: 140 }, boxes),
    [],
  );
  assert.deepEqual(
    touched({ left: -5, top: -5, right: 200, bottom: 200 }, boxes).length,
    9,
  );
});

test('an arrow key goes to the nearest box that way, in the same row or column first', () => {
  const boxes = grid(3, 3);
  assert.equal(nextTo(boxes, 4, 'left'), 3);
  assert.equal(nextTo(boxes, 4, 'right'), 5);
  assert.equal(nextTo(boxes, 4, 'up'), 1);
  assert.equal(nextTo(boxes, 4, 'down'), 7);
  assert.equal(nextTo(boxes, 0, 'left'), -1, 'nothing further that way');
  assert.equal(nextTo(boxes, 8, 'down'), -1);
  // A short last row: down from above an empty place goes to the nearest one below.
  const short = grid(3, 2).slice(0, 4);
  assert.equal(nextTo(short, 2, 'down'), 3);
});
