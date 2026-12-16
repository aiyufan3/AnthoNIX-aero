// The first window: what this desktop is, and whose.
import person from '../content/person.js';
import { personProblems } from '../src/content.js';
import { el } from '../src/dom.js';

export const problems = () => personProblems(person);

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
    el(
      'p',
      {},
      person.fictional
        ? `It belongs to ${person.name}, a made-up person who shows what it can hold.`
        : `It belongs to ${person.name}.`,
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
