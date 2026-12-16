// Where windows go, as plain numbers: pixels from the top left corner of the desktop. Nothing here touches the
// page.

/** @typedef {{ x: number, y: number }} Point */
/** @typedef {{ w: number, h: number }} Size */
/** @typedef {Point & Size} Rect */
/** @typedef {'left' | 'right' | 'full'} Zone A part of the desktop that a window can fill. */
/** @typedef {'low' | 'half' | 'full'} Sheet How far a window is pulled up on a phone. */

export const SMALLEST = Object.freeze({ w: 260, h: 150 });
/** How near the pointer has to be to an edge for a window to fill that side. */
const EDGE = 14;
/**
 * How much of a window always stays on the desktop, so that it can be taken hold of again: past the left edge its
 * buttons are what is left, so there it takes more.
 */
const HOLD = { left: 210, right: 90, bottom: 48 };
const STEP = 34;

/** @param {number} value @param {number} low @param {number} high */
const between = (value, low, high) => Math.max(low, Math.min(value, high));

/** The place of a new window, each a step further than the last, all of it on the desktop.
 * @param {number} slot
 * @param {Size} size
 * @param {Size} area
 * @returns {Rect}
 */
export function cascade(slot, size, area) {
  const step = (slot % 6) * (area.h < 520 ? 10 : STEP);
  const w = Math.min(size.w, area.w - 16);
  const h = Math.min(size.h, area.h - 16);
  return {
    x: between(Math.max(140, area.w / 2 - 300) + step, 8, area.w - w - 8),
    y: between((area.h < 520 ? 8 : 64) + step, 8, area.h - h - 8),
    w,
    h,
  };
}

/** The nearest place from which the window can still be dragged, and no size larger than the desktop.
 * @param {Rect} rect
 * @param {Size} area
 * @returns {Rect}
 */
export function keepInReach(rect, area) {
  const w = Math.min(rect.w, area.w);
  const h = Math.min(rect.h, area.h);
  return {
    x: between(rect.x, Math.min(0, HOLD.left - w), area.w - HOLD.right),
    y: between(rect.y, 0, Math.max(0, area.h - HOLD.bottom)),
    w,
    h,
  };
}

/** The nearest place with the whole window on the desktop, for a screen that has become smaller.
 * @param {Rect} rect
 * @param {Size} area
 * @returns {Rect}
 */
export function bringInside(rect, area) {
  const { w, h } = keepInReach(rect, area);
  return {
    x: between(rect.x, 0, area.w - w),
    y: between(rect.y, 0, area.h - h),
    w,
    h,
  };
}

/** Which edges a pointer on the rim of a window takes hold of: one, or the two that meet in a corner.
 * @param {Point} at Measured from the top left corner of the window.
 * @param {Size} size
 * @param {number} corner How far a corner reaches along the sides.
 */
export function edgesAt(at, size, corner) {
  const [left, right] = [at.x, size.w - at.x];
  const [top, bottom] = [at.y, size.h - at.y];
  const nearest = Math.min(left, right, top, bottom);
  const vertical =
    Math.min(top, bottom) <= corner || Math.min(top, bottom) === nearest;
  const sideways =
    Math.min(left, right) <= corner || Math.min(left, right) === nearest;
  return `${vertical ? (top < bottom ? 'n' : 's') : ''}${sideways ? (left < right ? 'w' : 'e') : ''}`;
}

/** Moves the named edges ("n", "se" and so on) and leaves the others where they are.
 * @param {Rect} rect
 * @param {string} edges
 * @param {Point} by
 * @param {Size} area
 * @returns {Rect}
 */
export function resize(rect, edges, by, area) {
  let { x, y } = rect;
  // A window with little in it may be lower than that already.
  const least = {
    w: Math.min(SMALLEST.w, rect.w),
    h: Math.min(SMALLEST.h, rect.h),
  };
  let right = x + rect.w;
  let bottom = y + rect.h;
  if (edges.includes('w'))
    x = between(x + by.x, Math.min(0, x), right - least.w);
  if (edges.includes('e'))
    right = between(right + by.x, x + least.w, Math.max(area.w, right));
  if (edges.includes('n')) y = between(y + by.y, 0, bottom - least.h);
  if (edges.includes('s'))
    bottom = between(bottom + by.y, y + least.h, Math.max(area.h, bottom));
  return { x, y, w: right - x, h: bottom - y };
}

/** @param {Point} pointer @param {Size} area @returns {Zone | null} */
export function zoneAt(pointer, area) {
  if (pointer.x <= EDGE) return 'left';
  if (pointer.x >= area.w - EDGE) return 'right';
  return pointer.y <= EDGE / 2 ? 'full' : null;
}

/** @param {Zone} zone @param {Size} area @returns {Rect} */
export function zoneRect(zone, area) {
  const half = Math.floor(area.w / 2);
  if (zone === 'left') return { x: 0, y: 0, w: half, h: area.h };
  if (zone === 'right') return { x: half, y: 0, w: area.w - half, h: area.h };
  return { x: 0, y: 0, ...area };
}

/** Where a window of its own size appears when it is dragged out of a zone: held at the same distance from the
 * nearer end of its title bar, so that the buttons never come under the pointer, or else in the middle.
 * @param {Size} size
 * @param {Rect} zone
 * @param {Point} pointer
 * @returns {Rect}
 */
export function dragOut(size, zone, pointer) {
  const fromLeft = pointer.x - zone.x;
  const fromRight = zone.x + zone.w - pointer.x;
  const middle = size.w / 2;
  const held =
    fromLeft < fromRight
      ? Math.min(fromLeft, middle)
      : size.w - Math.min(fromRight, middle);
  return { x: pointer.x - held, y: zone.y, w: size.w, h: size.h };
}

/** @type {readonly Sheet[]} */
const SHEETS = ['low', 'half', 'full'];
const SHARE = { low: 0.32, half: 0.6, full: 1 };
/** Pixels a millisecond: faster than this, a flick counts and not where it ended. */
const FLICK = 0.5;

/** @param {Sheet} sheet @param {Size} area */
export const sheetHeight = (sheet, area) => Math.round(area.h * SHARE[sheet]);

/** Where a sheet comes to rest when it is let go, or null when it was pulled off the screen.
 * @param {number} height
 * @param {number} speed Upwards, in pixels a millisecond.
 * @param {Size} area
 * @returns {Sheet | null}
 */
export function sheetAt(height, speed, area) {
  const heights = SHEETS.map((sheet) => sheetHeight(sheet, area));
  if (speed > FLICK)
    return SHEETS[heights.findIndex((h) => h > height)] ?? 'full';
  if (speed < -FLICK)
    return SHEETS[heights.findLastIndex((h) => h < height)] ?? null;
  if (height < heights[0] / 2) return null;
  return SHEETS.reduce((best, sheet, i) =>
    Math.abs(heights[i] - height) < Math.abs(sheetHeight(best, area) - height)
      ? sheet
      : best,
  );
}

/** @param {Sheet} sheet @param {1 | -1} by */
export const nextSheet = (sheet, by) =>
  SHEETS[between(SHEETS.indexOf(sheet) + by, 0, SHEETS.length - 1)];
