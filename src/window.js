// One window: a glass frame with a title, a close button and a body that the window's own file fills.
import { el } from './dom.js';

/**
 * @param {import('./types.js').WindowEntry} entry
 * @param {import('./types.js').WindowContext} context
 * @param {{ onClose: () => void, onFront: () => void }} events
 */
export function createWindow(entry, context, { onClose, onFront }) {
  const titleId = `window-${entry.id}`;
  const body = el('div', { class: 'window-body' });
  const closeButton = el('button', {
    class: 'window-close',
    type: 'button',
    'aria-label': `Close ${entry.title}`,
  });
  const node = el(
    'section',
    {
      class: 'window',
      role: 'dialog',
      'aria-labelledby': titleId,
      'data-window': entry.id,
      tabindex: '-1',
    },
    el(
      'header',
      { class: 'window-bar' },
      el('h2', { class: 'window-title', id: titleId }, entry.title),
      closeButton,
    ),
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

  closeButton.addEventListener('click', onClose);
  node.addEventListener('pointerdown', onFront);
  node.addEventListener('focusin', onFront);

  // The window is there at once; its file may come later, or after the window was closed again.
  const fill = async () => {
    try {
      /** @type {import('./types.js').WindowModule} */
      const module = await import(`../windows/${entry.id}.js`);
      if (closed) return;
      cleanUp = await module.render(body, context);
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
    remove() {
      closed = true;
      node.remove();
      finish();
    },
  };
}
