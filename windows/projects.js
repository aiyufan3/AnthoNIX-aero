// What the person has made, newest first: content/projects.js.
import person from '../content/person.js';
import projects from '../content/projects.js';
import { fiction, linkTo, projectProblems } from '../src/content.js';
import { el } from '../src/dom.js';

export const problems = () => projectProblems(projects);

/** @param {import('../src/types.js').Project} project */
const card = ({ title, year, summary, tags, href }) =>
  el(
    'li',
    { class: 'card' },
    el('h3', {}, href ? el('a', linkTo(href), title) : title),
    el('p', { class: 'meta' }, String(year)),
    el('p', {}, summary),
    ...(tags.length
      ? [
          el(
            'ul',
            { class: 'tags', 'aria-label': 'Tags' },
            ...tags.map((tag) => el('li', {}, tag)),
          ),
        ]
      : []),
  );

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host) {
  host.append(
    ...fiction(person, 'These projects'),
    el(
      'ul',
      { class: 'cards' },
      ...projects.toSorted((a, b) => b.year - a.year).map(card),
    ),
  );
}
