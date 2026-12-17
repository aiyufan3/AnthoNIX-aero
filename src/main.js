// The desktop: an icon for every window in the configuration, the windows that are open, and the taskbar.
import { close, freeSlot, front, hide, show } from './desk.js';
import { createDesktopIcons } from './desktop-icons.js';
import { el } from './dom.js';
import { phone } from './frame.js';
import { createStartMenu } from './start-menu.js';
import { startup } from './startup.js';
import { createTaskbar } from './taskbar.js';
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

desktop.append(createDesktopIcons(config.windows, openWindow).node);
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
  taskbar.flyout,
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

/** A link such as #projects opens that window, for people who share one and for programs that follow one. */
function follow() {
  let id = '';
  try {
    id = decodeURIComponent(location.hash.slice(1));
  } catch {
    // A link written wrong opens nothing, and the next one still works.
    return;
  }
  if (config.windows.some((entry) => entry.id === id)) openWindow(id);
}

const layer = document.getElementById('startup');
const ready = (layer ? startup(layer, config) : Promise.resolve(false)).then(
  (byKeys) => {
    // The keyboard goes on from the first icon; after a mouse or a finger nothing needs the focus, or its ring.
    if (byKeys)
      /** @type {HTMLElement | null} */ (desktop.querySelector('.icon'))?.focus(
        {
          preventScroll: true,
        },
      );
    follow();
    addEventListener('hashchange', follow);
  },
);

// For programs and AI agents that drive the page: what a visitor can do, by name. `ready` settles once the
// startup screen has gone; Escape makes it go at once.
Object.assign(window, {
  aero: Object.freeze({
    windows: () =>
      config.windows.map(({ id, title }) => ({
        id,
        title,
        open: open.has(id),
      })),
    /** @param {string} id */
    open: (id) => openWindow(id),
    /** @param {string} id */
    close: (id) => closeWindow(id),
    /**
     * Answers a question from what the desktop holds, as its assistant does on its own: never through a model.
     * @param {string} question
     */
    ask: async (question) => {
      const [{ answerer }, person, projects, notes] = await Promise.all([
        import('./answers.js'),
        import('../content/person.js'),
        import('../content/projects.js'),
        import('../content/notes.js'),
      ]);
      // A copy: what a program does with the answer never reaches the windows.
      return structuredClone(
        answerer({
          config,
          person: person.default,
          projects: projects.default,
          notes: notes.default,
        }).answer(String(question)),
      );
    },
    ready,
  }),
});
