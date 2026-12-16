// A field of bubbles: where each one sets off, how big it is, when it goes and how far it sways. Only numbers, so
// that any page can draw them its own way. The same seed always gives the same field, and the same picture.

/**
 * @typedef {object} Bubble
 * @property {number} x Where it sets off, in percent of the width.
 * @property {number} size Across, in pixels.
 * @property {number} delay Seconds before it sets off.
 * @property {number} rise Seconds it takes to cross the screen.
 * @property {number} sway Pixels it moves to each side on its way.
 */

/** Numbers from 0 up to 1 that look random and are the same for the same seed: mulberry32, a generator in the
 * public domain. @param {number} seed */
export function numbers(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let x = Math.imul(state ^ (state >>> 15), state | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** @param {number} value */
const round = (value) => Math.round(value * 100) / 100;

/**
 * Each bubble has a lane of its own across the width, so that none hides another. Sizes are spread evenly on a
 * scale where each step is a multiple of the last, so there are more small ones than large ones; as in water, the
 * large ones rise faster.
 * @param {number} count
 * @param {{ seed?: number, from?: number, to?: number, smallest?: number, largest?: number }} [options]
 *   `from` and `to` are the first and the last moment, in seconds, at which one sets off.
 * @returns {Bubble[]}
 */
export function field(
  count,
  { seed = 1, from = 0, to = 2, smallest = 8, largest = 64 } = {},
) {
  const next = numbers(seed);
  return Array.from({ length: count }, (_, lane) => {
    const grown = next();
    const size = smallest * (largest / smallest) ** grown;
    return {
      x: round(((lane + 0.15 + 0.7 * next()) / count) * 100),
      size: round(size),
      delay: round(from + (to - from) * next()),
      rise: round(4.6 - 1.8 * grown + 0.6 * next()),
      sway: round((4 + size / 4) * (next() < 0.5 ? -1 : 1)),
    };
  });
}
