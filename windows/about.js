// Who this desktop belongs to: content/person.js.
import person from '../content/person.js';
import { fiction, initials, links, personProblems } from '../src/content.js';
import { el } from '../src/dom.js';

export const problems = () => personProblems(person);

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host) {
  host.append(
    ...fiction(person),
    el(
      'header',
      { class: 'profile' },
      el(
        'span',
        { class: 'monogram', 'aria-hidden': 'true' },
        initials(person.name),
      ),
      el(
        'div',
        {},
        el('h3', {}, person.name),
        el(
          'p',
          { class: 'meta' },
          person.place ? `${person.role} · ${person.place}` : person.role,
        ),
      ),
    ),
    ...person.about.map((text) => el('p', {}, text)),
  );
  if (person.links.length)
    host.append(el('h4', {}, 'Elsewhere'), links(person.links));
}
