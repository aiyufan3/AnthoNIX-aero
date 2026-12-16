// What must never be published: keys, personal details, paths of somebody's computer, words from a private list,
// and pictures, sounds or documents that nobody has accounted for in media.json.

/**
 * @typedef {object} Finding
 * @property {string} where
 * @property {string} rule
 */

/** Where a value is read from somewhere else, or still has to be filled in. */
const PLACEHOLDER = /[:=]\s*["'`]?(?:\$|<|process\.env|import\.meta|your[-_])/i;

/**
 * `allow` looks at the match alone, never at the rest of the line. A rule marked `strict` is exact enough to be
 * used on files that are not text as well.
 * @type {readonly { rule: string, pattern: RegExp, allow?: RegExp, strict?: boolean }[]}
 */
const RULES = [
  {
    rule: 'private key',
    pattern: /-----BEGIN [A-Z ]*PRIVATE KEY/,
    strict: true,
  },
  {
    rule: 'GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/,
    strict: true,
  },
  {
    rule: 'API key',
    pattern:
      /\bsk-(?:(?:[a-z0-9]+-)*\w{20,}|(?=[\w-]*\d)(?=[\w-]*[A-Z])[\w-]{20,})/,
    strict: true,
  },
  {
    rule: 'payment key',
    pattern: /\b[srp]k_(?:live|test)_\w{16,}/,
    strict: true,
  },
  {
    rule: 'service token',
    pattern:
      /\b(?:npm_[A-Za-z0-9]{30,}|glpat-[\w-]{18,}|hf_[A-Za-z0-9]{30,}|GOCSPX-[\w-]{20,}|dop_v1_[a-f0-9]{40,}|xox[abeoprs]-[\w-]{10,})/,
    strict: true,
  },
  {
    rule: 'webhook address',
    pattern:
      /hooks\.slack\.com\/services\/\w+|discord(?:app)?\.com\/api\/webhooks\/\d+/,
    strict: true,
  },
  { rule: 'AWS key', pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/, strict: true },
  { rule: 'Google key', pattern: /\bAIza[\w-]{35}/, strict: true },
  {
    rule: 'signed web token',
    pattern: /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/,
    strict: true,
  },
  {
    rule: 'password',
    pattern:
      /(?:passw(?:or)?d|passphrase)["']?\s*[:=]\s*(["'`])(?=[^"'`]*[^A-Za-z"'`])[^"'`\s]{6,}\1/i,
    allow: PLACEHOLDER,
  },
  {
    // A name that says what it is, then a value with a digit in it, in quotes or not.
    rule: 'secret',
    pattern:
      /(?:secret|token|credential|passw(?:or)?d|(?:api|access|private|auth|client|signing|encryption)[_-]?key)\w*["']?\s*[:=]\s*(?:["'`](?=[^"'`]*\d)[\w+/=.~-]{12,}["'`]|(?=[\w+/=~-]*\d)[\w+/=~-]{16,}(?![\w.(]))/i,
    allow: PLACEHOLDER,
  },
  {
    // "key" alone names many harmless things, so here the value has to look like one.
    rule: 'key',
    pattern:
      /key["']?\s*[:=]\s*["'`]?(?=[\w+/=-]*\d)(?=[\w+/=-]*[a-z])(?=[\w+/=-]*[A-Z])[\w+/=-]{24,}/i,
    allow: /^[^:=]*[:=]\s*["'`]?(?:[^A-Z]*|[^a-z]*)$|your[-_]/,
  },
  {
    // NAME=value, as in an .env file.
    rule: 'secret in a setting',
    pattern:
      /^\s*(?:export\s+)?[A-Z0-9_]*(?:KEY|TOKEN|SECRET|PASSWORD|PASSWD)[A-Z0-9_]*=[^\s$<"'`]{8,}/,
  },
  {
    rule: 'sign-in header',
    pattern: /\b(?:bearer|basic)\s+(?=[\w.~+/=-]*\d)[\w.~+/=-]{16,}/i,
  },
  {
    rule: 'secret in an address',
    pattern:
      /[?&](?:\w*token|\w*key|\w*secret|password|sig|signature)=(?=[\w.%~+/-]*\d)[\w.%~+/-]{16,}/i,
  },
  {
    rule: 'email address',
    // It starts where such a word starts, or a long line of drawing data would take minutes.
    pattern: /(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i,
    allow:
      /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|users\.noreply\.github\.com)$|^git@|@\dx\.(?:png|webp|jpe?g|avif)$/i,
  },
  {
    rule: 'phone number',
    pattern:
      /(?:\+\d{1,3}[ .-]?)\(?\d{2,4}\)?(?:[ .-]?\d{3,4}){2}\b|\(\d{3}\) ?\d{3}-\d{4}\b|(?<![\d.-])\d{3}-\d{3}-\d{4}(?![\d-])|(?<![\w.+/=-])1[3-9]\d{9}(?![\w+/=-])/,
  },
  {
    rule: 'path of a personal folder',
    pattern:
      /(?:(?<=file:\/\/)|(?<![\w./-]))\/(?:Users|home)\/[\w.-]+|\b[A-Z]:\\+Users\\+[\w.-]+/,
    allow: /^\/home\/(?:runner|node|user)$/,
  },
  {
    rule: 'picture or sound written into text',
    pattern: /data:(?:image|audio|video|font)\/[\w.+-]+[;,]/,
  },
];

const MEDIA =
  /\.(?:svgz?|a?png|jpe?g|jfif|jxl|gif|webp|avif|heic|tiff?|ico|cur|icns|bmp|psd|ai|sketch|fig|mp3|wav|ogg|opus|m4a|aac|aiff?|flac|mid|mp4|m4v|webm|mov|avi|mkv|woff2?|ttf|otf|eot|pdf|docx?|pptx?|xlsx?|zip|gz|tgz|7z|rar|exe|dmg)$/i;

/** @param {string} path */
export const isMedia = (path) => MEDIA.test(path);

/** One way of writing for words that differ only in case, accents, hyphens or line ends.
 * @param {string} text
 */
const plain = (text) =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\s_\p{Pd}]+/gu, ' ');

/**
 * Finds the first match of every rule on every line. The match itself is never part of the answer, so the report
 * does not spread what it found.
 * @param {string} where
 * @param {string | Buffer} content
 * @param {readonly string[]} [words] A private list: matched anywhere in the text.
 * @returns {Finding[]}
 * @param {Set<string>} [published] Email addresses the owner chose to publish, in lower case.
 */
export function findLeaks(where, content, words = [], published = new Set()) {
  let strictOnly = false;
  if (Buffer.isBuffer(content)) {
    strictOnly = content.includes(0);
    // Without its zero bytes, text in two bytes a letter reads like any other, and so do the tags in a sound.
    if (strictOnly) content = Buffer.from(content.filter((byte) => byte !== 0));
    content = content.toString('utf8');
  }
  /** @type {Finding[]} */
  const found = [];
  const lines = content.split('\n');
  lines.forEach((line, index) => {
    const at = strictOnly ? where : `${where}:${index + 1}`;
    for (const { rule, pattern, allow, strict } of RULES) {
      if (strictOnly && !strict) continue;
      for (const [match] of line.matchAll(
        new RegExp(pattern, `${pattern.flags}g`),
      ))
        if (
          !allow?.test(match) &&
          !(rule === 'email address' && published.has(match.toLowerCase()))
        ) {
          found.push({ where: at, rule });
          break;
        }
    }
  });
  const whole = plain(content);
  words.forEach((word, number) => {
    const wanted = plain(word);
    if (!whole.includes(wanted)) return;
    const index = lines.findIndex((line) => plain(line).includes(wanted));
    found.push({
      where: index < 0 || strictOnly ? where : `${where}:${index + 1}`,
      rule: `private word ${number + 1} of the list`,
    });
  });
  return found;
}

/**
 * @param {Iterable<string>} paths
 * @param {Record<string, unknown>} register What media.json holds.
 * @returns {Finding[]}
 */
export function unregisteredMedia(paths, register) {
  /** @param {string} path */
  const isKnown = (path) => {
    const entry =
      /** @type {{ source?: string, terms?: string } | undefined} */ (
        Object.hasOwn(register, path) ? register[path] : undefined
      );
    return Boolean(entry?.source && entry.terms);
  };
  return [...paths]
    .filter((path) => isMedia(path) && !isKnown(path))
    .map((where) => ({
      where,
      rule: 'file with no source and terms in media.json',
    }));
}
