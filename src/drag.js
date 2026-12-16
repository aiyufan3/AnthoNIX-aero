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
 */
export function onDrag(handle, begin) {
  handle.addEventListener('pointerdown', (press) => {
    if (press.button !== 0 || !press.isPrimary) return;
    if (press.target instanceof Element && press.target.closest('button'))
      return;
    /** @type {Drag | null} */
    let drag = null;
    const stop = new AbortController();
    const { signal } = stop;

    /** @param {boolean} done */
    const finish = (done) => {
      stop.abort();
      handle.removeAttribute('data-dragging');
      drag?.end(done);
    };
    /** @param {PointerEvent} event */
    const move = (event) => {
      if (event.pointerId !== press.pointerId) return;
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
    };

    handle.setPointerCapture(press.pointerId);
    handle.addEventListener('pointermove', move, { signal });
    handle.addEventListener(
      'pointerup',
      (event) => event.pointerId === press.pointerId && finish(true),
      { signal },
    );
    handle.addEventListener('pointercancel', () => finish(false), { signal });
    handle.addEventListener('lostpointercapture', () => finish(false), {
      signal,
    });
    addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Escape' || !drag) return;
        event.preventDefault();
        event.stopPropagation();
        finish(false);
      },
      { signal, capture: true },
    );
  });
}
