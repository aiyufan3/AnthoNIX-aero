// The arithmetic of picking icons: the box a drag draws, the icons it touches, and the icon an arrow key goes to.
// Only numbers, so that it can be tested without a page.

/**
 * @typedef {object} Box
 * @property {number} left
 * @property {number} top
 * @property {number} right
 * @property {number} bottom
 */

/** The box between two corners, whichever way it was drawn. @param {import('./geometry.js').Point} a @param {import('./geometry.js').Point} b @returns {Box} */
export const boxBetween = (a, b) => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});

/** Which of the boxes the area overlaps, by their places in the list. @param {Box} area @param {Box[]} boxes */
export const touched = (area, boxes) =>
  boxes.flatMap((box, i) =>
    box.left < area.right &&
    box.right > area.left &&
    box.top < area.bottom &&
    box.bottom > area.top
      ? [i]
      : [],
  );

/** @param {Box} box */
const middle = (box) => ({
  x: (box.left + box.right) / 2,
  y: (box.top + box.bottom) / 2,
});

/**
 * The box an arrow key goes to from another: the nearest one that lies that way, preferring one in the same row
 * or column. -1 when there is none.
 * @param {Box[]} boxes
 * @param {number} from
 * @param {'left' | 'right' | 'up' | 'down'} way
 */
export function nextTo(boxes, from, way) {
  const here = middle(boxes[from]);
  const across = way === 'left' || way === 'right';
  const sign = way === 'right' || way === 'down' ? 1 : -1;
  let best = -1;
  let bestScore = Infinity;
  boxes.forEach((box, i) => {
    if (i === from) return;
    const there = middle(box);
    const ahead = (across ? there.x - here.x : there.y - here.y) * sign;
    const aside = Math.abs(across ? there.y - here.y : there.x - here.x);
    if (ahead < 1) return;
    const score = ahead + aside * 3;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}
