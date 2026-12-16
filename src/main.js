// The desktop: an icon for every window in the configuration, and the windows that are open.
import { close, freeSlot, front, raise } from './desk.js';
import { el } from './dom.js';
import { ICONS } from './icons.js';
import { createWindow } from './window.js';

/** @type {import('./types.js').Config} */
const config = JSON.parse(
  document.getElementById('aero-config')?.textContent ?? '',
);
const desktop = /** @type {HTMLElement} */ (document.getElementById('desktop'));

/** @type {import('./desk.js').Desk} */
let desk = [];
/** @type {Map<string, { view: ReturnType<typeof createWindow>, slot: number, opener: Element | null }>} */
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
    item = { view, slot, opener: document.activeElement };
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
  // The keyboard goes on from the next window, or else from where this one was opened.
  const next = open.get(front(desk) ?? '')?.view.node;
  const opener = item.opener?.isConnected ? item.opener : null;
  const target = next ?? opener ?? desktop.querySelector('.icon');
  if (target instanceof HTMLElement) target.focus({ preventScroll: true });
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
    config.name,
  ),
);
document.addEventListener('keydown', (event) => {
  const id = front(desk);
  if (event.key === 'Escape' && id) closeWindow(id);
});
