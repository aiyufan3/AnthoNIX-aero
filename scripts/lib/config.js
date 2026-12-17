// Checks a configuration and says what is wrong with it, field by field, before anything is built.
import { realpathSync } from 'node:fs';
import { isAbsolute, join, normalize, sep } from 'node:path';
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
/** Fields a configuration may leave out: one made before they came still builds. */
const OPTIONAL = ['proxy'];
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
 * An https address, or one on this computer to try a proxy on before it is deployed; a path may follow it, and
 * nothing else: no query, no fragment, no name or password.
 * @param {unknown} value
 */
const isProxy = (value) =>
  fits(
    value,
    /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?(\/[\w.~/-]*)?$/i,
  ) ||
  fits(
    value,
    /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[\w.~/-]*)?$/i,
  );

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
    if (!FIELDS.includes(field) && !OPTIONAL.includes(field))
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
  // The page may talk to this address, and the address goes into its security policy: nothing but a plain address.
  if ('proxy' in config && config.proxy !== null && !isProxy(config.proxy))
    problems.push(
      'proxy: must be the address of your proxy, such as "https://ask.example.workers.dev", or null for none',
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
  /** @type {Set<string>} */
  const said = new Set();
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
    problems.push(...(await moduleProblems(at, id, root, said)));
  }
  return problems;
}

/** Names a window may only use inside render, because only a page has them. */
const PAGE =
  /\b(?:document|window|navigator|location|localStorage|sessionStorage|matchMedia|getComputedStyle|requestAnimationFrame|HTMLElement|customElements|Audio|Image) is not defined/;

/**
 * @param {string} at
 * @param {string} id
 * @param {string} root
 * @param {Set<string>} said A broken file that several windows import is named once.
 */
async function moduleProblems(at, id, root, said) {
  const path = `windows/${id}.js`;
  if (!isFile(root, path)) return [`${at}.id: there is no file "${path}"`];
  let module;
  try {
    module = await load(join(root, path));
  } catch (error) {
    // Paths inside the project are told from it, whichever way the system wrote its folder.
    const reason = [realpathSync(root), root].reduce(
      (text, folder) => text.split(`${folder}${sep}`).join(''),
      error instanceof Error ? error.message : String(error),
    );
    const other = /, in ([^,]+\.js)(?=, in line \d+$|$)/.exec(reason)?.[1];
    if (other && other.split(sep).join('/') !== path) {
      const line = `${other.split(sep).join('/')}: ${reason.replace(`, in ${other}`, '')}`;
      if (said.has(line)) return [];
      said.add(line);
      return [line];
    }
    return [
      `${at}.id: ${path} does not load (${reason})` +
        (PAGE.test(reason)
          ? '; anything that uses the page belongs inside render'
          : ''),
    ];
  }
  /** @type {string[]} */
  const problems =
    typeof module.render === 'function'
      ? []
      : [`${at}.id: ${path} must export a function called render`];
  if (
    'frames' in module &&
    !(
      Array.isArray(module.frames) &&
      module.frames.every((address) =>
        fits(address, /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?$/i),
      )
    )
  )
    problems.push(
      `${at}.id: ${path} exports frames, which must be a list of addresses such as "https://www.example.com", each "https://" and a host alone`,
    );
  return problems;
}

/**
 * What the windows say is wrong with the content they show, each line once. Each line names its file. Run it on a
 * configuration that has no problems of its own.
 * @param {import('../../src/types.js').Config} config
 * @param {string} root
 */
export async function contentProblems(config, root) {
  /** @type {Set<string>} */
  const found = new Set();
  for (const { id } of config.windows) {
    const path = `windows/${id}.js`;
    const module = await load(join(root, path));
    if (typeof module.problems !== 'function') continue;
    try {
      const lines = module.problems();
      if (Array.isArray(lines))
        for (const line of lines) found.add(String(line));
      else found.add(`${path}: problems() must return a list`);
    } catch (error) {
      found.add(
        `${path}: checking its content failed: ${error instanceof Error ? error.message : error}`,
      );
    }
  }
  return [...found];
}
