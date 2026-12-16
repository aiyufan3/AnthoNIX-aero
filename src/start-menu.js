// The Start menu: every window of the configuration, under the desktop's name.
import { el } from './dom.js';
import { tile } from './tile.js';

/**
 * @param {import('./types.js').Config} config
 * @param {HTMLElement} button The Start button.
 * @param {(id: string) => void} onOpen
 */
export function createStartMenu(config, button, onOpen) {
  const items = config.windows.map((entry) => {
    const item = el(
      'button',
      { class: 'start-item', type: 'button', 'data-starts': entry.id },
      tile(entry.icon, 'small'),
      el('span', {}, entry.title),
    );
    item.addEventListener('click', () => {
      toggle(false);
      onOpen(entry.id);
    });
    return item;
  });
  const node = el(
    'nav',
    { class: 'start-menu', id: 'start-menu', 'aria-label': 'Start menu' },
    el(
      'p',
      { class: 'start-name' },
      el('img', { src: config.logo, alt: '' }),
      el('span', {}, config.name),
    ),
    el('ul', {}, ...items.map((item) => el('li', {}, item))),
  );
  node.hidden = true;

  /** @param {boolean} open */
  function toggle(open) {
    node.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) items[0].focus();
  }
  button.addEventListener('click', () => toggle(Boolean(node.hidden)));

  addEventListener('pointerdown', ({ target }) => {
    if (
      !node.hidden &&
      target instanceof Node &&
      !node.contains(target) &&
      !button.contains(target)
    )
      toggle(false);
  });
  node.addEventListener('focusout', ({ relatedTarget }) => {
    if (
      relatedTarget instanceof Node &&
      !node.contains(relatedTarget) &&
      relatedTarget !== button
    )
      toggle(false);
  });
  node.addEventListener('keydown', (event) => {
    const at = items.indexOf(
      /** @type {HTMLButtonElement} */ (document.activeElement),
    );
    /** @type {Record<string, number>} */
    const moves = {
      ArrowDown: at + 1,
      ArrowUp: at - 1,
      Home: 0,
      End: items.length - 1,
    };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    items.at(moves[event.key] % items.length)?.focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || node.hidden || event.isComposing) return;
    event.preventDefault();
    toggle(false);
    button.focus();
  });
  return node;
}
