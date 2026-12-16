// What the windows that show content/ share: the checks the build runs on those files, and the pieces they draw
// with. A check names the file and the field, so that whoever changes content/ knows what to fix.
import { el } from './dom.js';

/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
/** @param {unknown} value */
const isText = (value) => typeof value === 'string' && value.trim() !== '';

/** Each kind of field: whether a value is one, and what to say when it is not. */
const KINDS = {
  text: [isText, 'must be some text'],
  paragraphs: [
    (/** @type {unknown} */ v) =>
      Array.isArray(v) && v.length > 0 && v.every(isText),
    'must be a list of paragraphs, each some text',
  ],
  words: [
    (/** @type {unknown} */ v) => Array.isArray(v) && v.every(isText),
    'must be a list of words',
  ],
  flag: [
    (/** @type {unknown} */ v) => typeof v === 'boolean',
    'must be true or false',
  ],
  year: [
    (/** @type {unknown} */ v) =>
      Number.isInteger(v) && Number(v) >= 1900 && Number(v) < 3000,
    'must be a year such as 2026',
  ],
  date: [
    (/** @type {unknown} */ v) =>
      typeof v === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(v) &&
      !Number.isNaN(Date.parse(v)) &&
      new Date(v).toISOString().startsWith(v),
    'must be a date such as "2026-12-16"',
  ],
  address: [
    (/** @type {unknown} */ v) =>
      typeof v === 'string' && /^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i.test(v),
    'must be an address that starts with https://, http:// or mailto:',
  ],
};

/**
 * Problems with one record, each as "file: where: what is wrong". Each field has a kind from KINDS; "?" after it
 * means the field may be left out.
 * @param {string} file Such as `content/person.js`.
 * @param {string[]} where The way to the record inside the file, such as `["entry 2"]`.
 * @param {unknown} value
 * @param {Record<string, string>} fields
 * @param {string[]} [elsewhere] Fields that the caller checks itself.
 * @returns {string[]}
 */
function shapeProblems(file, where, value, fields, elsewhere = []) {
  /** @param {string[]} parts @param {string} text */
  const say = (parts, text) =>
    `${file}: ${parts.length ? `${parts.join(', ')}: ` : ''}${text}`;
  if (!isRecord(value)) return [say(where, 'must be an object')];
  const problems = Object.keys(value)
    .filter((name) => !(name in fields) && !elsewhere.includes(name))
    .map((name) => say([...where, name], 'is not a known field'));
  for (const [name, spec] of Object.entries(fields)) {
    const optional = spec.endsWith('?');
    const [fits, wrong] =
      KINDS[/** @type {keyof typeof KINDS} */ (spec.replace('?', ''))];
    if (!(name in value)) {
      if (!optional) problems.push(say([...where, name], 'is missing'));
    } else if (!(/** @type {(v: unknown) => boolean} */ (fits)(value[name])))
      problems.push(say([...where, name], /** @type {string} */ (wrong)));
  }
  return problems;
}

/**
 * Problems with a list of records, which needs at least one.
 * @param {string} file
 * @param {unknown} list
 * @param {Record<string, string>} fields
 */
function listProblems(file, list, fields) {
  if (!Array.isArray(list) || list.length === 0)
    return [`${file}: must be a list with at least one entry`];
  return list.flatMap((item, i) =>
    shapeProblems(file, [`entry ${i + 1}`], item, fields),
  );
}

/** @param {unknown} person */
export function personProblems(person) {
  const file = 'content/person.js';
  const problems = shapeProblems(
    file,
    [],
    person,
    {
      fictional: 'flag',
      name: 'text',
      role: 'text',
      place: 'text',
      about: 'paragraphs',
    },
    ['links'],
  );
  if (!isRecord(person)) return problems;
  // A person may have no links at all, but each one there needs both parts.
  if (!Array.isArray(person.links))
    problems.push(`${file}: links: must be a list, empty if there are none`);
  else
    person.links.forEach((link, i) =>
      problems.push(
        ...shapeProblems(file, ['links', `entry ${i + 1}`], link, {
          label: 'text',
          href: 'address',
        }),
      ),
    );
  return problems;
}

/** @param {unknown} projects */
export const projectProblems = (projects) =>
  listProblems('content/projects.js', projects, {
    title: 'text',
    year: 'year',
    summary: 'text',
    tags: 'words',
    href: 'address?',
  });

/** @param {unknown} notes */
export const noteProblems = (notes) =>
  listProblems('content/notes.js', notes, {
    date: 'date',
    title: 'text',
    text: 'paragraphs',
  });

/**
 * A line that says the person is made up, while they are; nothing once they are real.
 * @param {import('./types.js').Person} person
 * @param {string} [what] What else is made up, such as "These projects".
 */
export function fiction(person, what) {
  if (!person.fictional) return [];
  const text = what
    ? `${what} are made up, like ${person.name}.`
    : `${person.name} is made up: an example of what this desktop can hold.`;
  return [el('p', { class: 'notice' }, text)];
}

/**
 * An address opens in a tab of its own, and the page it opens learns nothing about this one.
 * @param {string} href
 * @returns {Record<string, string>}
 */
export const linkTo = (href) =>
  href.startsWith('mailto:')
    ? { href }
    : { href, target: '_blank', rel: 'noopener noreferrer' };

/** @param {import('./types.js').Link[]} list */
export const links = (list) =>
  el(
    'ul',
    { class: 'links' },
    ...list.map(({ label, href }) =>
      el('li', {}, el('a', linkTo(href), label)),
    ),
  );

/** The first letter of the first and the last word. @param {string} name */
export function initials(name) {
  const words = name.trim().split(/\s+/);
  return [words[0], words.length > 1 ? words.at(-1) : '']
    .map((word) => [...(word ?? '')][0] ?? '')
    .join('')
    .toUpperCase();
}

/** A day, written the way the page's language writes it. @param {string} date @param {string} lang */
export const day = (date, lang) =>
  el(
    'time',
    { datetime: date },
    new Date(`${date}T12:00:00`).toLocaleDateString(lang, {
      dateStyle: 'long',
    }),
  );
