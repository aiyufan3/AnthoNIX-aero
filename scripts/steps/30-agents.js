// Writes what programs read instead of the desktop: content.json, with everything the windows show, and llms.txt,
// the same as plain text for language models. Both point to each window by its link, such as ./#projects, and to
// the source. A project without content/ gets the windows alone.
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  noteProblems,
  personProblems,
  projectProblems,
} from '../../src/content.js';
import { load } from '../lib/load.js';

/** @param {string} root @param {string} name @param {(value: unknown) => string[]} check */
async function read(root, name, check) {
  const file = join(root, 'content', `${name}.js`);
  if (!existsSync(file)) return undefined;
  const { default: value } = await load(file);
  const problems = check(value);
  if (problems.length) throw new Error(problems.join('\n'));
  return value;
}

/** @param {import('../build.js').Build} build */
export async function run({ root, out, config }) {
  /** @type {import('../../src/types.js').Person | undefined} */
  const person = await read(root, 'person', personProblems);
  /** @type {import('../../src/types.js').Project[] | undefined} */
  const projects = (await read(root, 'projects', projectProblems))?.toSorted(
    (/** @type {{ year: number }} */ a, /** @type {{ year: number }} */ b) =>
      b.year - a.year,
  );
  /** @type {import('../../src/types.js').Note[] | undefined} */
  const notes = (await read(root, 'notes', noteProblems))?.toSorted(
    (/** @type {{ date: string }} */ a, /** @type {{ date: string }} */ b) =>
      b.date.localeCompare(a.date),
  );
  const windows = config.windows.map(({ id, title }) => ({
    id,
    title,
    link: `./#${id}`,
  }));

  const data = {
    format: 1,
    name: config.name,
    title: config.title,
    description: config.description,
    lang: config.lang,
    repository: config.repository,
    windows,
    ...(person && { person }),
    ...(projects && { projects }),
    ...(notes && { notes }),
  };
  await writeFile(
    join(out, 'content.json'),
    `${JSON.stringify(data, null, 2)}\n`,
  );

  const lines = [`# ${config.name}`, '', `> ${config.description}`, ''];
  if (person) {
    lines.push(
      person.fictional
        ? `This desktop belongs to ${person.name}, who is made up: an example of what it can hold.`
        : `This desktop belongs to ${person.name}.`,
      '',
      '## Person',
      '',
      `- Name: ${person.name}${person.fictional ? ' (made up)' : ''}`,
      `- Role: ${person.role}`,
      ...(person.place ? [`- Place: ${person.place}`] : []),
      ...person.links.map(({ label, href }) => `- [${label}](${href})`),
      '',
      ...person.about.flatMap((text) => [text, '']),
    );
  }
  if (projects?.length)
    lines.push(
      '## Projects',
      '',
      ...projects.map(
        ({ title, year, summary, tags, href }) =>
          `- ${href ? `[${title}](${href})` : title} (${year}): ${summary}${tags.length ? ` Tags: ${tags.join(', ')}.` : ''}`,
      ),
      '',
    );
  if (notes?.length)
    lines.push(
      '## Notes',
      '',
      ...notes.flatMap(({ date, title, text }) => [
        `### ${title} (${date})`,
        '',
        ...text.flatMap((paragraph) => [paragraph, '']),
      ]),
    );
  lines.push(
    '## Windows',
    '',
    'Each opens on the desktop from its link.',
    '',
    ...windows.map(({ title, link }) => `- [${title}](${link})`),
    '',
    '## Optional',
    '',
    '- [content.json](content.json): everything above, as JSON',
    ...(config.repository ? [`- [Source](${config.repository})`] : []),
    '',
  );
  await writeFile(join(out, 'llms.txt'), lines.join('\n'));
  return person
    ? 'content.json and llms.txt'
    : 'content.json and llms.txt, with the windows alone';
}
