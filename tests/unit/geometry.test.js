import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SMALLEST,
  bringInside,
  cascade,
  dragOut,
  edgesAt,
  keepInReach,
  nextSheet,
  resize,
  sheetAt,
  sheetHeight,
  zoneAt,
  zoneRect,
} from '../../src/geometry.js';

const area = { w: 1000, h: 700 };
const rect = { x: 100, y: 100, w: 400, h: 300 };

test('every step of the cascade is on the desktop, on any screen', () => {
  for (const screen of [
    area,
    { w: 1280, h: 756 },
    { w: 768, h: 972 },
    { w: 844, h: 338 },
    { w: 700, h: 300 },
  ])
    for (let slot = 0; slot < 14; slot += 1) {
      const { x, y, w, h } = cascade(slot, { w: 480, h: 200 }, screen);
      assert.ok(
        x >= 0 && y >= 0 && x + w <= screen.w && y + h <= screen.h,
        `${screen.w} ${slot}`,
      );
    }
  assert.notDeepEqual(cascade(0, rect, area), cascade(1, rect, area));
});

test('a window can always be taken hold of again', () => {
  for (const [x, y] of [
    [-5000, -5000],
    [5000, 5000],
    [-5000, 5000],
  ]) {
    const kept = keepInReach({ ...rect, x, y }, area);
    assert.ok(kept.x + kept.w >= 200 && kept.x <= area.w - 80);
    assert.ok(kept.y >= 0 && kept.y <= area.h - 30);
  }
  assert.deepEqual(keepInReach(rect, area), rect);
  assert.equal(keepInReach({ ...rect, w: 3000, h: 3000 }, area).w, area.w);
});

test('sizing moves the named edges only, down to the smallest size and no further than the desktop', () => {
  assert.deepEqual(resize(rect, 'se', { x: 50, y: 20 }, area), {
    ...rect,
    w: 450,
    h: 320,
  });
  assert.deepEqual(resize(rect, 'nw', { x: 50, y: 20 }, area), {
    x: 150,
    y: 120,
    w: 350,
    h: 280,
  });
  assert.deepEqual(resize(rect, 'n', { x: 50, y: 0 }, area), rect);
  const small = resize(rect, 'nw', { x: 900, y: 900 }, area);
  assert.deepEqual({ w: small.w, h: small.h }, SMALLEST);
  assert.equal(small.x + small.w, rect.x + rect.w);
  assert.equal(small.y + small.h, rect.y + rect.h);
  const large = resize(rect, 'se', { x: 9000, y: 9000 }, area);
  assert.equal(large.x + large.w, area.w);
  assert.equal(large.y + large.h, area.h);
  assert.equal(resize(rect, 'n', { x: 0, y: -900 }, area).y, 0);
});

test('the sides are offered at the edges, and fill the desktop between them', () => {
  assert.equal(zoneAt({ x: 5, y: 5 }, area), 'left');
  assert.equal(zoneAt({ x: 995, y: 300 }, area), 'right');
  assert.equal(zoneAt({ x: 500, y: 0 }, area), 'full');
  assert.equal(zoneAt({ x: 500, y: 60 }, area), null);
  const odd = { w: 1001, h: 700 };
  const [left, right] = [zoneRect('left', odd), zoneRect('right', odd)];
  assert.equal(left.w + right.w, odd.w);
  assert.equal(right.x, left.w);
});

test('a window that is dragged out of a zone is held where it was, away from its buttons', () => {
  const size = { w: 400, h: 300 };
  const full = zoneRect('full', area);
  assert.equal(dragOut(size, full, { x: 50, y: 10 }).x, 0);
  assert.equal(dragOut(size, full, { x: 500, y: 10 }).x, 300);
  const right = dragOut(size, full, { x: 850, y: 10 });
  assert.equal(right.x + right.w - 850, 150);
  assert.deepEqual([right.w, right.h], [400, 300]);
});

test('a smaller screen takes the whole window in', () => {
  const small = { w: 768, h: 900 };
  const wide = bringInside({ x: 212, y: 700, w: 700, h: 400 }, small);
  assert.deepEqual(wide, { x: 68, y: 500, w: 700, h: 400 });
  assert.deepEqual(bringInside({ x: 10, y: 10, w: 2000, h: 2000 }, small), {
    x: 0,
    y: 0,
    ...small,
  });
});

test('the rim knows its four edges and four corners', () => {
  const size = { w: 400, h: 300 };
  for (const [x, y, edges] of /** @type {[number, number, string][]} */ ([
    [200, -3, 'n'],
    [200, 302, 's'],
    [-3, 150, 'w'],
    [402, 150, 'e'],
    [-3, 5, 'nw'],
    [395, -3, 'ne'],
    [402, 295, 'se'],
    [10, 302, 'sw'],
  ]))
    assert.equal(edgesAt({ x, y }, size, 18), edges);
});

test('a low window can be sized without a jump', () => {
  const low = { ...rect, h: 110 };
  assert.equal(resize(low, 'se', { x: 16, y: 0 }, area).h, 110);
  assert.equal(resize(low, 's', { x: 0, y: -10 }, area).h, 110);
});

test('a sheet rests at the nearest height, follows a flick, and leaves when it is pulled down', () => {
  const at = (/** @type {'low' | 'half' | 'full'} */ x) => sheetHeight(x, area);
  assert.equal(sheetAt(at('half') + 20, 0, area), 'half');
  assert.equal(sheetAt(at('full') - 20, 0, area), 'full');
  assert.equal(sheetAt(at('half') + 5, 1, area), 'full');
  assert.equal(sheetAt(at('half') - 5, -1, area), 'low');
  assert.equal(sheetAt(at('low') - 5, -1, area), null);
  assert.equal(sheetAt(20, 0, area), null);
  assert.equal(nextSheet('half', 1), 'full');
  assert.equal(nextSheet('full', 1), 'full');
  assert.equal(nextSheet('low', -1), 'low');
});
