// Writes what programs read instead of the desktop: content.json, with the person, the projects and the notes
// from content/, and llms.txt, the same as plain text for language models. Both point to each window by its link,
// such as ./#projects, and to the source. The text of other windows is not in them. A project without content/
// gets the windows alone.
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  noteProblems,
  personProblems,
  projectProblems,
} from '../../src/content.js';
import { load } from '../lib/load.js';

/**
 * Text as Markdown reads it word for word: on one line, with the marks that would make a link, emphasis, a
 * heading, a table, a list, a rule, a struck word or an entity escaped.
 * @param {string} text
 */
const md = (text) =>
  text
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\\`*_[\]<>#|~&]/g, '\\$&')
    // A line that would begin a numbered list, a list or a rule.
    .replace(/^(\d+)([.)])(?= |$)/, '$1\\$2')
    .replace(/^[-+=]/, '\\$&');
/** An address, which a space or a bracket would end. @param {string} href */
const address = (href) =>
  href.replace(
    /[\s()<>]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  );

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

  const lines = [`# ${md(config.name)}`, '', `> ${md(config.description)}`, ''];
  if (person) {
    lines.push(
      person.fictional
        ? `This desktop belongs to ${md(person.name)}, who is made up: an example of what it can hold.`
        : `This desktop belongs to ${md(person.name)}.`,
      '',
      '## Person',
      '',
      `- Name: ${md(person.name)}${person.fictional ? ' (made up)' : ''}`,
      `- Role: ${md(person.role)}`,
      ...(person.place ? [`- Place: ${md(person.place)}`] : []),
      ...person.links.map(
        ({ label, href }) => `- [${md(label)}](${address(href)})`,
      ),
      '',
      ...person.about.flatMap((text) => [md(text), '']),
    );
  }
  if (projects?.length)
    lines.push(
      '## Projects',
      '',
      ...projects.map(
        ({ title, year, summary, tags, href }) =>
          `- ${href ? `[${md(title)}](${address(href)})` : md(title)} (${year}): ${md(summary)}${tags.length ? ` Tags: ${tags.map(md).join(', ')}.` : ''}`,
      ),
      '',
    );
  if (notes?.length)
    lines.push(
      '## Notes',
      '',
      ...notes.flatMap(({ date, title, text }) => [
        `### ${md(title)} (${date})`,
        '',
        ...text.flatMap((paragraph) => [md(paragraph), '']),
      ]),
    );
  lines.push(
    '## Windows',
    '',
    'Each opens on the desktop from its link.',
    '',
    ...windows.map(({ title, link }) => `- [${md(title)}](${address(link)})`),
    '',
    '## Optional',
    '',
    '- [content.json](content.json): everything above, as JSON',
    ...(config.repository ? [`- [Source](${address(config.repository)})`] : []),
    '',
  );
  await writeFile(join(out, 'llms.txt'), lines.join('\n'));
  return person
    ? 'content.json and llms.txt'
    : 'content.json and llms.txt, with the windows alone';
}
