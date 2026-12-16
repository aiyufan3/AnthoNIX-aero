// A window's icon: its drawing on a glossy tile.
import { el } from './dom.js';
import { ICONS } from './icons.js';

/** @param {string} icon @param {string} [kind] */
export function tile(icon, kind = '') {
  const node = el('span', {
    class: `icon-tile ${kind}`.trim(),
    'aria-hidden': 'true',
  });
  // The only markup that is not built element by element: the project's own drawings.
  node.innerHTML = `<svg viewBox="0 0 48 48">${ICONS[icon]}</svg>`;
  return node;
}
