// Follows one pointer from a press until it is let go. Escape, or a system that takes the pointer away, cancels.

/** Below this a press is still a click. */
const START = 4;

/**
 * @typedef {object} Drag
 * @property {(by: import('./geometry.js').Point, event: PointerEvent) => void} move How far the pointer is from the press.
 * @property {(done: boolean) => void} end Not done means cancelled: put everything back.
 */

/**
 * @param {HTMLElement} handle
 * @param {(press: PointerEvent) => Drag} begin Runs once the pointer has really moved.
 * @returns {() => void} Cancels what is going on, if anything is.
 */
export function onDrag(handle, begin) {
  let cancel = () => {};
  handle.addEventListener('pointerdown', (press) => {
    // On a Mac, Ctrl makes it a right click, and nobody says when that ends.
    if (press.button !== 0 || press.ctrlKey || !press.isPrimary) return;
    if (press.target instanceof Element && press.target.closest('button'))
      return;
    /** @type {Drag | null} */
    let drag = null;
    const stop = new AbortController();
    const { signal } = stop;

    /** @param {boolean} done */
    const finish = (done) => {
      if (signal.aborted) return;
      stop.abort();
      handle.removeAttribute('data-dragging');
      drag?.end(done);
    };
    cancel();
    cancel = () => finish(false);
    /** Other fingers may come and go on the same bar. @param {(event: PointerEvent) => void} then */
    const mine = (then) => (/** @type {PointerEvent} */ event) => {
      if (event.pointerId === press.pointerId) then(event);
    };
    const move = mine((event) => {
      if (event.buttons === 0) return finish(true);
      const by = {
        x: event.clientX - press.clientX,
        y: event.clientY - press.clientY,
      };
      if (!drag) {
        if (Math.hypot(by.x, by.y) < START) return;
        handle.setAttribute('data-dragging', '');
        drag = begin(press);
      }
      drag.move(by, event);
    });

    handle.setPointerCapture(press.pointerId);
    handle.addEventListener('pointermove', move, { signal });
    const drop = mine(() => finish(true));
    const lose = mine(() => finish(false));
    // Safari would select the text that the pointer passes on its way.
    addEventListener('selectstart', (event) => event.preventDefault(), {
      signal,
      capture: true,
    });
    handle.addEventListener('pointerup', drop, { signal });
    handle.addEventListener('pointercancel', lose, { signal });
    handle.addEventListener('lostpointercapture', lose, { signal });
    addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape') return;
        // Nothing has moved yet: the key means what it always means.
        if (drag) {
          event.preventDefault();
          event.stopPropagation();
        }
        finish(false);
      },
      { signal, capture: true },
    );
  });
  return () => cancel();
}
