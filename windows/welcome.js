// The first window: what this desktop is.
import { el } from '../src/dom.js';

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host, { config, open }) {
  const next = config.windows.find((entry) => entry.id === 'make-it-yours');
  host.append(
    el('h3', {}, `Welcome to ${config.name}`),
    el('p', {}, config.description),
    el(
      'p',
      {},
      'Everything you see is drawn by the page itself. There is nothing to install.',
    ),
  );
  if (!next) return;
  const button = el(
    'button',
    { class: 'glass-button', type: 'button' },
    next.title,
  );
  button.addEventListener('click', () => open(next.id));
  host.append(button);
}
