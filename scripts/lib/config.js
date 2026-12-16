// Checks a configuration and says what is wrong with it, field by field, before anything is built.
import { isAbsolute, join, normalize } from 'node:path';
import { ICONS } from '../../src/icons.js';
import { isFile, load } from './load.js';

const TEXT = ['name', 'title', 'description'];
const FIELDS = [
  ...TEXT,
  'lang',
  'listed',
  'tint',
  'logo',
  'wallpaper',
  'sound',
  'repository',
  'windows',
];
const WINDOW_FIELDS = ['id', 'title', 'icon'];

/** @param {unknown} value */
const isText = (value) => typeof value === 'string' && value.trim() !== '';
/** @param {unknown} value @param {RegExp} pattern @returns {value is string} */
const fits = (value, pattern) =>
  typeof value === 'string' && pattern.test(value);
/** @param {unknown} value */
function isLanguage(value) {
  if (typeof value !== 'string') return false;
  try {
    return Intl.getCanonicalLocales(value).length === 1;
  } catch {
    return false;
  }
}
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
  if ('lang' in config && !isLanguage(config.lang))
    problems.push('lang: must be a language code such as "en"');
  if ('listed' in config && typeof config.listed !== 'boolean')
    problems.push('listed: must be true or false');
  if ('tint' in config && !fits(config.tint, /^#[0-9a-f]{6}$/i))
    problems.push('tint: must be a colour such as "#3aa0e8"');
  for (const field of ['logo', 'wallpaper'])
    if (field in config)
      problems.push(...fileProblems(field, config[field], root, PICTURE));
  if ('sound' in config && config.sound !== null)
    problems.push(...fileProblems('sound', config.sound, root, SOUND));
  if (
    'repository' in config &&
    config.repository !== null &&
    !fits(config.repository, /^https:\/\/[^\s"'<>]+$/)
  )
    problems.push(
      'repository: must be an address that starts with https://, or null for none',
    );

  if ('windows' in config) {
    if (!Array.isArray(config.windows) || config.windows.length === 0)
      problems.push('windows: must be a list with at least one window');
    else problems.push(...(await windowProblems(config.windows, root)));
  }
  return problems;
}

const PICTURE = {
  kinds: /\.(svg|png|webp|jpe?g|avif)$/i,
  wrong: 'must be the path of a picture',
};
const SOUND = {
  kinds: /\.(mp3|m4a|ogg|opus|wav)$/i,
  wrong: 'must be the path of a sound, or null for none',
};

/**
 * @param {string} field
 * @param {unknown} value
 * @param {string} root
 * @param {{ kinds: RegExp, wrong: string }} kind
 */
function fileProblems(field, value, root, { kinds, wrong }) {
  if (!fits(value, kinds)) return [`${field}: ${wrong}`];
  if (isAbsolute(value) || normalize(value).startsWith('..'))
    return [`${field}: must be a path inside the project`];
  // Anything else would need care in an address, and "#" or "%" would break it.
  if (!/^[\w./-]+$/.test(value))
    return [`${field}: use only letters, digits, ".", "-", "_" and "/"`];
  return isFile(root, value) ? [] : [`${field}: there is no file "${value}"`];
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
  const path = `windows/${id}.js`;
  if (!isFile(root, path)) return [`${at}.id: there is no file "${path}"`];
  try {
    const module = await load(join(root, path));
    if (typeof module.render !== 'function')
      return [`${at}.id: ${path} must export a function called render`];
    // A window may check the content it shows; its lines say which file and field are wrong.
    if (typeof module.problems !== 'function') return [];
    const found = module.problems();
    return Array.isArray(found)
      ? found.map(String)
      : [`${at}.id: ${path} problems() must return a list`];
  } catch (error) {
    return [
      `${at}.id: ${path} does not load (${error instanceof Error ? error.message : error}); ` +
        'anything that uses the page belongs inside render',
    ];
  }
}
