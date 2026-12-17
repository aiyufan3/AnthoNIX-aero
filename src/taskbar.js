// The bar at the foot of the screen: the Start button, a button for every open window, and the time, which opens
// the calendar.
import { createClock } from './clock.js';
import { el } from './dom.js';
import { tile } from './tile.js';

/**
 * @param {import('./types.js').Config} config
 * @param {(id: string) => void} onWindow
 */
export function createTaskbar(config, onWindow) {
  const start = el(
    'button',
    {
      class: 'start-button',
      type: 'button',
      'aria-label': 'Start',
      'aria-expanded': 'false',
      'aria-controls': 'start-menu',
    },
    el('img', { src: config.logo, alt: '', draggable: 'false' }),
  );
  const strip = el('ul', { class: 'tasks', 'aria-label': 'Open windows' });
  const clock = createClock(config);
  const node = el('footer', { class: 'taskbar' }, start, strip, clock.button);

  /** @type {Map<string, HTMLButtonElement>} */
  const buttons = new Map();
  return {
    node,
    start,
    /** What the time opens: it goes into the page beside the Start menu. */
    flyout: clock.flyout,
    /** @param {string} id */
    button: (id) => buttons.get(id),
    /** @param {import('./types.js').WindowEntry} entry */
    add(entry) {
      const button = el(
        'button',
        {
          class: 'task',
          type: 'button',
          'data-task': entry.id,
          title: entry.title,
        },
        tile(entry.icon, 'small'),
        el('span', { class: 'task-label' }, entry.title),
      );
      button.addEventListener('click', () => onWindow(entry.id));
      buttons.set(entry.id, button);
      strip.append(el('li', {}, button));
    },
    /** @param {string} id */
    remove(id) {
      buttons.get(id)?.parentElement?.remove();
      buttons.delete(id);
    },
    /** @param {string | undefined} id The window in front. */
    mark(id) {
      for (const [key, button] of buttons)
        button.setAttribute('aria-pressed', String(key === id));
      if (id)
        buttons
          .get(id)
          ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    },
  };
}
