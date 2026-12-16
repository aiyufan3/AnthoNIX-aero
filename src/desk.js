// Which windows are open, which are put away in the taskbar and which is in front, as plain data from back to
// front. Nothing here touches the page, and nothing changes a list it was given.

/** @typedef {readonly { readonly id: string, readonly hidden: boolean }[]} Desk */

/** Opens a window in front; one that is open or put away comes back to the front.
 * @param {Desk} desk
 * @param {string} id
 * @returns {Desk}
 */
export const show = (desk, id) => [...close(desk, id), { id, hidden: false }];

/** Puts a window away, behind the others.
 * @param {Desk} desk
 * @param {string} id
 * @returns {Desk}
 */
export const hide = (desk, id) =>
  desk.some((x) => x.id === id)
    ? [{ id, hidden: true }, ...close(desk, id)]
    : desk;

/**
 * @param {Desk} desk
 * @param {string} id
 * @returns {Desk}
 */
export const close = (desk, id) => desk.filter((x) => x.id !== id);

/** The window in front, if any can be seen.
 * @param {Desk} desk
 * @returns {string | undefined}
 */
export const front = (desk) => desk.findLast((x) => !x.hidden)?.id;

/** Where a new window goes: the first step of the cascade that no open window stands on.
 * @param {Iterable<number>} taken
 */
export function freeSlot(taken) {
  const used = new Set(taken);
  let slot = 0;
  while (used.has(slot)) slot += 1;
  return slot;
}
