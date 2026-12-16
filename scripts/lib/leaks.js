// What must never be published: keys, personal details, paths of somebody's computer, words from a private list,
// and pictures, sounds or fonts that nobody has accounted for in media.json.

/**
 * @typedef {object} Finding
 * @property {string} where
 * @property {string} rule
 */

/** @type {readonly { rule: string, pattern: RegExp, allow?: RegExp }[]} */
const RULES = [
  { rule: 'private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY/ },
  {
    rule: 'GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{30,})/,
  },
  { rule: 'API key', pattern: /\bsk-[A-Za-z0-9_-]{20,}/ },
  { rule: 'AWS key', pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/ },
  { rule: 'Google key', pattern: /\bAIza[\w-]{35}/ },
  { rule: 'Slack token', pattern: /\bxox[abeoprs]-[\w-]{10,}/ },
  {
    rule: 'signed web token',
    pattern: /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/,
  },
  {
    rule: 'value that looks like a secret',
    pattern:
      /(?:api[_-]?key|secret|token|passw(?:or)?d|authorization)["']?\s*[:=]\s*["']?(?:bearer\s+)?[A-Za-z0-9+/_.-]{20,}/i,
    // What a workflow writes when it names a secret without holding one.
    allow: /\$\{\{\s*(?:secrets|github)\./,
  },
  {
    rule: 'email address',
    pattern: /[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i,
    allow:
      /@(?:[\w-]+\.)*(?:example\.(?:com|org|net)|users\.noreply\.github\.com)$/i,
  },
  {
    rule: 'phone number',
    pattern:
      /(?:\+\d{1,3}[ .-]?)\(?\d{2,4}\)?(?:[ .-]?\d{3,4}){2}\b|\(\d{3}\) ?\d{3}-\d{4}\b|(?<![\d.-])\d{3}-\d{3}-\d{4}(?![\d-])|(?<![\w.+/=-])1[3-9]\d{9}(?![\w+/=-])/,
  },
  {
    rule: 'path of a personal folder',
    pattern: /(?:\/Users|\/home)\/[\w.-]+|[A-Z]:\\+Users\\+[\w.-]+/,
    allow: /^\/home\/runner$/,
  },
];

const MEDIA =
  /\.(?:svg|png|jpe?g|gif|webp|avif|ico|bmp|mp3|wav|ogg|m4a|aac|flac|mp4|webm|mov|woff2?|ttf|otf|pdf)$/i;

/** @param {string} path */
export const isMedia = (path) => MEDIA.test(path);

/**
 * Finds the first match of every rule on every line. The match itself is never part of the answer, so the report
 * does not spread what it found.
 * @param {string} where
 * @param {string | Buffer} content
 * @param {readonly string[]} [words] A private list: matched anywhere, whatever the case.
 * @returns {Finding[]}
 */
export function findLeaks(where, content, words = []) {
  if (Buffer.isBuffer(content)) {
    // Words are looked for in binary files too, since pictures and sounds carry tags.
    if (content.includes(0))
      return findWords(where, content.toString('latin1'), words);
    content = content.toString('utf8');
  }
  /** @type {Finding[]} */
  const found = [];
  content.split('\n').forEach((line, index) => {
    const at = `${where}:${index + 1}`;
    for (const { rule, pattern, allow } of RULES) {
      const matches = line.matchAll(new RegExp(pattern, `${pattern.flags}g`));
      for (const [match] of matches) {
        if (
          allow?.test(match) ||
          (allow && rule.startsWith('value') && allow.test(line))
        )
          continue;
        found.push({ where: at, rule });
        break;
      }
    }
    found.push(...findWords(at, line, words));
  });
  return found;
}

/** @param {string} where @param {string} text @param {readonly string[]} words @returns {Finding[]} */
function findWords(where, text, words) {
  const lower = text.toLowerCase();
  return words.flatMap((word, index) =>
    lower.includes(word.toLowerCase())
      ? [{ where, rule: `private word ${index + 1} of the list` }]
      : [],
  );
}

/**
 * @param {readonly string[]} paths
 * @param {unknown} register What media.json holds.
 * @returns {Finding[]}
 */
export function unregisteredMedia(paths, register) {
  const known =
    /** @type {Record<string, { source?: string, terms?: string }>} */ (
      register ?? {}
    );
  return paths
    .filter(
      (path) => isMedia(path) && !(known[path]?.source && known[path]?.terms),
    )
    .map((where) => ({
      where,
      rule: 'file with no source and terms in media.json',
    }));
}
