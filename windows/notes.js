// Short pieces of writing, newest first: content/notes.js.
import notes from '../content/notes.js';
import person from '../content/person.js';
import { day, fiction, noteProblems, personProblems } from '../src/content.js';
import { el } from '../src/dom.js';

export const problems = () => [
  ...personProblems(person),
  ...noteProblems(notes),
];

/** @type {import('../src/types.js').WindowModule['render']} */
export function render(host, { config }) {
  host.append(
    ...fiction(person, 'These notes'),
    ...notes
      .toSorted((a, b) => b.date.localeCompare(a.date))
      .map(({ date, title, text }) =>
        el(
          'article',
          { class: 'note' },
          el('h3', {}, title),
          el('p', { class: 'meta' }, day(date, config.lang)),
          ...text.map((paragraph) => el('p', {}, paragraph)),
        ),
      ),
  );
}
