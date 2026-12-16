// The desktop: an icon for every window in the configuration, the windows that are open, and the taskbar.
import { close, freeSlot, front, hide, show } from './desk.js';
import { el } from './dom.js';
import { phone } from './frame.js';
import { createStartMenu } from './start-menu.js';
import { startup } from './startup.js';
import { createTaskbar } from './taskbar.js';
import { tile } from './tile.js';
import { createWindow } from './window.js';

/** @type {import('./types.js').Config} */
const config = JSON.parse(document.getElementById('config')?.textContent ?? '');
const desktop = /** @type {HTMLElement} */ (document.getElementById('desktop'));

/** @type {import('./desk.js').Desk} */
let desk = [];
/** @type {Map<string, { view: ReturnType<typeof createWindow>, slot: number }>} */
const open = new Map();

const taskbar = createTaskbar(config, (id) =>
  id === front(desk) ? putAway(id) : openWindow(id),
);

/** Gives every open window its place in the stack. */
function arrange() {
  const first = front(desk);
  desk.forEach(({ id, hidden }, index) => {
    const node = open.get(id)?.view.node;
    if (!node) return;
    node.hidden = hidden;
    node.style.zIndex = String(index + 1);
    node.toggleAttribute('data-front', id === first);
  });
  taskbar.mark(first);
}

/** @param {string} id */
function bringToFront(id) {
  if (front(desk) === id || !open.has(id)) return;
  desk = show(desk, id);
  arrange();
}

/** @param {string} id */
function openWindow(id) {
  const entry = config.windows.find((x) => x.id === id);
  if (!entry) throw new Error(`No window is called "${id}"`);
  let item = open.get(id);
  if (!item) {
    const slot = freeSlot([...open.values()].map((x) => x.slot));
    const view = createWindow(
      entry,
      { config, open: openWindow },
      {
        desktop,
        slot,
        onClose: () => closeWindow(id),
        onAway: () => putAway(id),
        onFront: () => bringToFront(id),
      },
    );
    item = { view, slot };
    open.set(id, item);
    desktop.append(view.node);
    taskbar.add(entry);
  }
  desk = show(desk, id);
  arrange();
  item.view.node.focus({ preventScroll: true });
}

/** The keyboard goes on from the window that is in front now, or else from the given place.
 * @param {Element | null | undefined} place
 */
function handOn(place) {
  const next = open.get(front(desk) ?? '')?.view.node ?? place;
  if (next instanceof HTMLElement) next.focus({ preventScroll: true });
}

/** @param {string} id */
function putAway(id) {
  open.get(id)?.view.stop();
  desk = hide(desk, id);
  arrange();
  handOn(taskbar.button(id));
}

/** @param {string} id */
function closeWindow(id) {
  const item = open.get(id);
  if (!item) return;
  open.delete(id);
  desk = close(desk, id);
  item.view.remove();
  taskbar.remove(id);
  arrange();
  // Asking what had the focus before the window opened would not do: in Safari a click gives a button none.
  handOn(desktop.querySelector(`[data-opens="${id}"]`));
}

/** @param {import('./types.js').WindowEntry} entry */
function icon(entry) {
  const button = el(
    'button',
    { class: 'icon', type: 'button', 'data-opens': entry.id },
    tile(entry.icon),
    el('span', { class: 'icon-label' }, entry.title),
  );
  button.addEventListener('click', () => openWindow(entry.id));
  return el('li', {}, button);
}

desktop.append(
  el(
    'nav',
    { 'aria-label': 'Desktop' },
    el('ul', { class: 'icons' }, ...config.windows.map(icon)),
  ),
);
// Read out with a window when it gets the focus.
const keys = el('p', { id: 'window-keys' });
keys.hidden = true;
const explainKeys = () => {
  keys.textContent = phone.matches
    ? 'Up and down arrow keys change its height.'
    : 'Arrow keys move it. Shift and arrow keys change its size.';
};
explainKeys();
phone.addEventListener('change', explainKeys);
document.body.append(
  createStartMenu(config, taskbar.start, openWindow),
  taskbar.node,
  keys,
);

new ResizeObserver(() => {
  for (const { view } of open.values()) view.refit();
}).observe(desktop);

document.addEventListener('keydown', (event) => {
  // Held down, Escape would close one window after another; while a word is being composed, it belongs to that.
  if (event.key !== 'Escape' || event.repeat || event.isComposing) return;
  const id = front(desk);
  if (id && !event.defaultPrevented) closeWindow(id);
});

const layer = document.getElementById('startup');
// The keyboard goes on from the first icon; after a mouse or a finger nothing needs the focus, or its ring.
if (layer)
  void startup(layer, config).then((byKeys) => {
    if (byKeys)
      /** @type {HTMLElement | null} */ (desktop.querySelector('.icon'))?.focus(
        { preventScroll: true },
      );
  });
