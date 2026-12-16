// Checks a configuration and says what is wrong with it, field by field, before anything is built.
import { existsSync } from 'node:fs';
import { isAbsolute, join, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ICONS } from '../../src/icons.js';

const TEXT = ['name', 'title', 'description'];
const FIELDS = [
  ...TEXT,
  'lang',
  'listed',
  'tint',
  'logo',
  'wallpaper',
  'windows',
];
const WINDOW_FIELDS = ['id', 'title', 'icon'];

/** @param {unknown} value */
const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** @param {unknown} value @returns {value is Record<string, unknown>} */
const isRecord = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * @param {unknown} config
 * @param {string} root The folder that holds windows/ and the pictures.
 * @returns {Promise<string[]>} One line for each problem; empty when there is none.
 */
export async function configProblems(config, root) {
  if (!isRecord(config)) return ['the file must export an object by default'];
  /** @type {string[]} */
  const problems = [];
  for (const field of FIELDS)
    if (!(field in config)) problems.push(`${field}: is missing`);
  for (const field of Object.keys(config))
    if (!FIELDS.includes(field))
      problems.push(`${field}: is not a known field`);

  for (const field of TEXT)
    if (field in config && !isText(config[field]))
      problems.push(`${field}: must be some text`);
  if (
    'lang' in config &&
    !/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/.test(String(config.lang))
  )
    problems.push('lang: must be a language code such as "en"');
  if ('listed' in config && typeof config.listed !== 'boolean')
    problems.push('listed: must be true or false');
  if ('tint' in config && !/^#[0-9a-f]{6}$/i.test(String(config.tint)))
    problems.push('tint: must be a colour such as "#3aa0e8"');
  for (const field of ['logo', 'wallpaper'])
    if (field in config)
      problems.push(...pictureProblems(field, config[field], root));

  if ('windows' in config) {
    if (!Array.isArray(config.windows) || config.windows.length === 0)
      problems.push('windows: must be a list with at least one window');
    else problems.push(...(await windowProblems(config.windows, root)));
  }
  return problems;
}

/** @param {string} field @param {unknown} value @param {string} root */
function pictureProblems(field, value, root) {
  if (typeof value !== 'string' || !/\.(svg|png|webp|jpe?g|avif)$/i.test(value))
    return [`${field}: must be the path of a picture`];
  if (isAbsolute(value) || normalize(value).startsWith('..'))
    return [`${field}: must be a path inside the project`];
  return existsSync(join(root, value))
    ? []
    : [`${field}: there is no file "${value}"`];
}

/** @param {unknown[]} windows @param {string} root */
async function windowProblems(windows, root) {
  /** @type {string[]} */
  const problems = [];
  const seen = new Set();
  for (const [index, entry] of windows.entries()) {
    const at = `windows[${index}]`;
    if (!isRecord(entry)) {
      problems.push(`${at}: must be an object`);
      continue;
    }
    for (const field of Object.keys(entry))
      if (!WINDOW_FIELDS.includes(field))
        problems.push(`${at}.${field}: is not a known field`);
    if (!isText(entry.title)) problems.push(`${at}.title: must be some text`);
    if (typeof entry.icon !== 'string' || !Object.hasOwn(ICONS, entry.icon))
      problems.push(
        `${at}.icon: must be one of ${Object.keys(ICONS).join(', ')}`,
      );
    const { id } = entry;
    if (typeof id !== 'string' || !/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(id)) {
      problems.push(`${at}.id: must be lowercase words joined by hyphens`);
      continue;
    }
    if (seen.has(id)) problems.push(`${at}.id: "${id}" is used twice`);
    seen.add(id);
    problems.push(...(await moduleProblems(at, id, root)));
  }
  return problems;
}

/** @param {string} at @param {string} id @param {string} root */
async function moduleProblems(at, id, root) {
  const file = join(root, 'windows', `${id}.js`);
  if (!existsSync(file))
    return [`${at}.id: there is no file "windows/${id}.js"`];
  try {
    const module = await import(pathToFileURL(file).href);
    return typeof module.render === 'function'
      ? []
      : [`${at}.id: windows/${id}.js must export a function called render`];
  } catch (error) {
    return [
      `${at}.id: windows/${id}.js does not load (${error instanceof Error ? error.message : error}); ` +
        'anything that uses the page belongs inside render',
    ];
  }
}
