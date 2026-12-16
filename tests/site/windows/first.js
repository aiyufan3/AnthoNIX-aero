import { el } from '../src/dom.js';

/** @type {import('../../../src/types.js').WindowModule['render']} */
export function render(host, { open }) {
  const button = el('button', { type: 'button' }, 'Open the second');
  button.addEventListener('click', () => open('second'));
  host.append(el('h3', {}, 'The first window'), button);
}
