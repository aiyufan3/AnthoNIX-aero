// The desktop: an icon for every window in the configuration, and the windows that are open.
import { close, freeSlot, front, raise } from './desk.js';
import { el } from './dom.js';
import { ICONS } from './icons.js';
import { createWindow } from './window.js';

/** @type {import('./types.js').Config} */
const config = JSON.parse(document.getElementById('config')?.textContent ?? '');
const desktop = /** @type {HTMLElement} */ (document.getElementById('desktop'));

/** @type {import('./desk.js').Desk} */
let desk = [];
/** @type {Map<string, { view: ReturnType<typeof createWindow>, slot: number }>} */
const open = new Map();

/** Gives every open window its place in the stack. */
function arrange() {
  desk.forEach((id, index) => {
    const node = open.get(id)?.view.node;
    if (!node) return;
    node.style.zIndex = String(index + 1);
    node.toggleAttribute('data-front', id === front(desk));
  });
}

/** @param {string} id */
function bringToFront(id) {
  if (front(desk) === id || !open.has(id)) return;
  desk = raise(desk, id);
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
      { onClose: () => closeWindow(id), onFront: () => bringToFront(id) },
    );
    view.node.style.setProperty('--slot', String(slot % 6));
    item = { view, slot };
    open.set(id, item);
    desktop.append(view.node);
  }
  desk = raise(desk, id);
  arrange();
  item.view.node.focus({ preventScroll: true });
}

/** @param {string} id */
function closeWindow(id) {
  const item = open.get(id);
  if (!item) return;
  open.delete(id);
  desk = close(desk, id);
  item.view.remove();
  arrange();
  // The keyboard goes on from the next window, or else from this one's icon. (Asking what had the focus before
  // would not do: in Safari a click on a button does not give it any.)
  const next = open.get(front(desk) ?? '')?.view.node;
  const icon = /** @type {HTMLElement | null} */ (
    desktop.querySelector(`[data-opens="${id}"]`)
  );
  (next ?? icon)?.focus({ preventScroll: true });
}

/** @param {import('./types.js').WindowEntry} entry */
function icon(entry) {
  const tile = el('span', { class: 'icon-tile', 'aria-hidden': 'true' });
  // The only markup that is not built element by element: the project's own drawings.
  tile.innerHTML = `<svg viewBox="0 0 48 48">${ICONS[entry.icon]}</svg>`;
  const button = el(
    'button',
    { class: 'icon', type: 'button', 'data-opens': entry.id },
    tile,
    el('span', { class: 'icon-label' }, entry.title),
  );
  button.addEventListener('click', () => openWindow(entry.id));
  return el('li', {}, button);
}

document.documentElement.style.setProperty('--tint', config.tint);
document.documentElement.style.setProperty(
  '--wallpaper',
  `url("${new URL(config.wallpaper, document.baseURI).href}")`,
);
desktop.append(
  el(
    'nav',
    { 'aria-label': 'Desktop' },
    el('ul', { class: 'icons' }, ...config.windows.map(icon)),
  ),
  el(
    'p',
    { class: 'nameplate' },
    el('img', { src: config.logo, alt: '', width: '28', height: '28' }),
    el('span', {}, config.name),
  ),
);
document.addEventListener('keydown', (event) => {
  // Held down, Escape would close one window after another; while a word is being composed, it belongs to that.
  if (event.key !== 'Escape' || event.repeat || event.isComposing) return;
  const id = front(desk);
  if (id && !event.defaultPrevented) closeWindow(id);
});
