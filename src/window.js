// One window: a glass frame with a title, three buttons and a body that the window's own file fills.
import { el } from './dom.js';
import { createFrame } from './frame.js';

/**
 * @param {import('./types.js').WindowEntry} entry
 * @param {Omit<import('./types.js').WindowContext, 'close'>} context What every window gets; this one adds `close`.
 * @param {object} options
 * @param {HTMLElement} options.desktop
 * @param {number} options.slot
 * @param {() => void} options.onClose
 * @param {() => void} options.onAway
 * @param {() => void} options.onFront
 */
export function createWindow(
  entry,
  context,
  { desktop, slot, onClose, onAway, onFront },
) {
  const titleId = `window-${entry.id}`;
  const body = el('div', { class: 'window-body' });
  /** @param {string} name @param {string} label */
  const button = (name, label) =>
    el('button', {
      class: `window-button window-${name}`,
      type: 'button',
      'aria-label': `${label} ${entry.title}`,
    });
  const awayButton = button('away', 'Minimise');
  const sizeButton = button('size', 'Maximise');
  const closeButton = button('close', 'Close');
  const bar = el(
    'header',
    { class: 'window-bar' },
    el('h2', { class: 'window-title', id: titleId }, entry.title),
    awayButton,
    sizeButton,
    closeButton,
  );
  const node = el(
    'section',
    {
      class: 'window',
      role: 'dialog',
      'aria-labelledby': titleId,
      'aria-describedby': 'window-keys',
      'data-window': entry.id,
      tabindex: '-1',
    },
    bar,
    body,
  );

  let closed = false;
  /** @type {unknown} */
  let cleanUp;
  const finish = () => {
    if (typeof cleanUp !== 'function') return;
    // A window that fails to tidy up must not keep the desktop from closing it.
    try {
      cleanUp();
    } catch (error) {
      console.error(error);
    }
  };

  const frame = createFrame(node, bar, {
    desktop,
    slot,
    onAway,
    onSize(large) {
      node.toggleAttribute('data-large', large);
      sizeButton.setAttribute(
        'aria-label',
        `${large ? 'Restore' : 'Maximise'} ${entry.title}`,
      );
    },
  });
  frame.draw();

  closeButton.addEventListener('click', onClose);
  awayButton.addEventListener('click', onAway);
  sizeButton.addEventListener('click', frame.toggleLarge);
  node.addEventListener('pointerdown', onFront);
  node.addEventListener('focusin', onFront);

  // The window is there at once; its file may come later, or after the window was closed again.
  const fill = async () => {
    try {
      /** @type {import('./types.js').WindowModule} */
      const module = await import(`../windows/${entry.id}.js`);
      if (closed) return;
      cleanUp = await module.render(body, { ...context, close: onClose });
      if (closed) finish();
    } catch (error) {
      console.error(error);
      if (!closed)
        body.replaceChildren(
          el('p', { role: 'alert' }, 'This window could not be loaded.'),
        );
    }
  };
  void fill();

  return {
    node,
    refit: frame.draw,
    stop: frame.stop,
    remove() {
      closed = true;
      frame.stop();
      node.remove();
      finish();
    },
  };
}
