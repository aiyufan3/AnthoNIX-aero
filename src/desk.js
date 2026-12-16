// Which windows are open and which is in front, as plain data: ids from back to front. Nothing here touches the
// page, and nothing changes a list it was given.

/** @typedef {readonly string[]} Desk */

/** Opens a window, or brings it to the front when it is open already.
 * @param {Desk} desk
 * @param {string} id
 * @returns {Desk}
 */
export const raise = (desk, id) => [...desk.filter((x) => x !== id), id];

/**
 * @param {Desk} desk
 * @param {string} id
 * @returns {Desk}
 */
export const close = (desk, id) => desk.filter((x) => x !== id);

/**
 * @param {Desk} desk
 * @returns {string | undefined}
 */
export const front = (desk) => desk.at(-1);

/** Where a new window goes: the first step of the cascade that no open window stands on.
 * @param {Iterable<number>} taken
 */
export function freeSlot(taken) {
  const used = new Set(taken);
  let slot = 0;
  while (used.has(slot)) slot += 1;
  return slot;
}
