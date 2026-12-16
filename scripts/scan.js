// Looks for anything that must not be published, and fails when it finds something.
//   node scripts/scan.js                  the files that git tracks or would add
//   node scripts/scan.js --history        and every commit, tag and branch
//   node scripts/scan.js --dir dist       and a built folder
//   node scripts/scan.js --words list.txt and words of your own, one a line; keep that list out of the repository
// A finding that turns out to be harmless goes into scan-allow.txt, as it is printed, under a "#" line that says
// why. An email address that is meant to be public goes there as "email you@example.org", and is then allowed
// wherever it is: in the files, the history and the build. Private words cannot be allowed there.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  readlinkSync,
} from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { findLeaks, unregisteredMedia } from './lib/leaks.js';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: '.' },
    history: { type: 'boolean', default: false },
    dir: { type: 'string' },
    words: { type: 'string' },
  },
});
const root = resolve(values.root);

/** @param {string} file */
const listIn = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
const words = values.words ? listIn(values.words) : [];
if (values.words && words.length === 0)
  throw new Error('The word list is empty');
const allowFile = join(root, 'scan-allow.txt');
/** The commit in front says only where a finding was seen last, so it does not count. @param {string} line */
const withoutCommit = (line) => line.replace(/^[0-9a-f]{7} /, '');
const allowList = existsSync(allowFile)
  ? listIn(allowFile).filter((line) => !line.startsWith('#'))
  : [];
const PUBLISHED = /^email\s+(\S+@\S+)$/i;
/** Addresses meant to be public, as "email you@example.org" lines. */
const published = new Set(
  allowList.flatMap((line) => {
    const address = PUBLISHED.exec(line)?.[1];
    return address ? [address.toLowerCase()] : [];
  }),
);
const allowed = new Set(
  allowList.filter((line) => !PUBLISHED.test(line)).map(withoutCommit),
);

/** @param {string[]} args */
const git = (args) =>
  execFileSync('git', ['-C', root, ...args], {
    maxBuffer: 2 ** 30,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
/** @param {string[]} args */
const list = (args) => git(args).toString().split('\0').filter(Boolean);

/** @param {string | Buffer} text @returns {Record<string, unknown>} */
function register(text) {
  try {
    const value = JSON.parse(text.toString());
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/** @type {string[]} */
const report = [];
/** @type {string[]} */
const covered = [];
/** Paths that are findings themselves, so the report must not spell them out. @type {Map<string, string>} */
const hidden = new Map();

/** @param {string} path */
function checkName(path) {
  const found = findLeaks('', path, words, published);
  if (found.length && !hidden.has(path))
    hidden.set(path, `[hidden name ${hidden.size + 1}]`);
  add(found.map(({ rule }) => ({ where: path, rule: `${rule}, in the name` })));
}
/**
 * @param {import('./lib/leaks.js').Finding[]} findings
 * @param {string} [before]
 * @param {(rule: string, line: number) => boolean} [skip]
 */
function add(findings, before = '', skip = () => false) {
  for (const { where, rule } of findings) {
    const [, path, line = ''] = /^(.*?)(:\d+)?$/s.exec(where) ?? ['', where];
    if (skip(rule, Number(line.slice(1)))) continue;
    const text = `${before}${hidden.get(path) ?? path}${line}  ${rule}`;
    if (rule.startsWith('private word') || !allowed.has(withoutCommit(text)))
      report.push(text);
  }
}

/** The contents of many versions of files, from one run of git. Each comes as "id type size", the bytes, a line end.
 * @template T
 * @param {Map<string, T>} versions
 * @returns {Generator<[T, Buffer]>}
 */
function* contents(versions) {
  const ids = [...versions.keys()];
  for (let first = 0; first < ids.length; first += 500) {
    const some = ids.slice(first, first + 500);
    const all = execFileSync('git', ['-C', root, 'cat-file', '--batch'], {
      input: some.join('\n'),
      maxBuffer: 2 ** 31 - 1,
    });
    let at = 0;
    for (const id of some) {
      const start = all.indexOf(10, at) + 1;
      const end =
        start + Number(all.toString('utf8', at, start - 1).split(' ')[2]);
      yield [/** @type {T} */ (versions.get(id)), all.subarray(start, end)];
      at = end + 1;
    }
  }
}

const files = list([
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
]);
let looked = 0;
for (const path of new Set(files)) {
  checkName(path);
  const full = join(root, path);
  const kind = lstatSync(full, { throwIfNoEntry: false });
  if (kind?.isSymbolicLink())
    add(findLeaks(path, readlinkSync(full), words, published));
  else if (kind?.isFile())
    add(findLeaks(path, readFileSync(full), words, published));
  else continue;
  looked += 1;
}
const mediaFile = join(root, 'media.json');
let known = existsSync(mediaFile) ? register(readFileSync(mediaFile)) : {};
if (existsSync(mediaFile) && Object.keys(known).length === 0)
  add([{ where: 'media.json', rule: 'cannot be read, or is empty' }]);
add(
  unregisteredMedia(
    files.filter((path) => existsSync(join(root, path))),
    known,
  ),
);
covered.push(`${looked} files`);

if (values.history) {
  const commits = git(['rev-list', '--all'])
    .toString()
    .split('\n')
    .filter(Boolean);
  /** Each version of a file once, with a commit that has it. @type {Map<string, { commit: string, path: string }>} */
  const versions = new Map();
  /** Each path once, with a commit that has it. @type {Map<string, string>} */
  const paths = new Map();
  for (const id of commits) {
    const commit = id.slice(0, 7);
    const message = git(['log', '-1', '--format=%an%n%cn%n%B', id]).toString();
    add(
      findLeaks('message', message, words, published),
      `${commit} `,
      (rule, at) =>
        // People who signed a commit off chose to put their address there.
        rule === 'email address' &&
        /^[A-Z][a-z]+(?:-[a-z]+)*-by: /.test(message.split('\n')[at - 1]),
    );
    for (const line of list(['ls-tree', '-r', '-z', id])) {
      const tab = line.indexOf('\t');
      const [, type, blob] = line.slice(0, tab).split(' ');
      const path = line.slice(tab + 1);
      if (!paths.has(path)) paths.set(path, commit);
      if (type === 'blob' && !versions.has(blob))
        versions.set(blob, { commit, path });
    }
  }
  for (const path of paths.keys()) checkName(path);
  for (const [{ commit, path }, content] of contents(versions)) {
    add(findLeaks(path, content, words, published), `${commit} `);
    // A picture that has left the project is accounted for by the register it was in.
    if (path === 'media.json') known = { ...register(content), ...known };
  }
  for (const [path, commit] of paths)
    add(unregisteredMedia([path], known), `${commit} `);
  const refs = list([
    'for-each-ref',
    '--format=%(refname:short)%0a%(if:equals=tag)%(objecttype)%(then)%(contents)%(end)%00',
  ]).filter((text) => text.trim());
  refs.forEach((text, index) =>
    add(findLeaks(`branch or tag ${index + 1}`, text.trim(), words, published)),
  );
  covered.push(
    `${commits.length} commits with ${versions.size} versions of files`,
    `${refs.length} branches and tags`,
  );
}

if (values.dir) {
  const dir = resolve(root, values.dir);
  const built = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)));
  for (const path of built) {
    checkName(path);
    add(
      findLeaks(path, readFileSync(join(dir, path)), words, published),
      `${values.dir}/`,
    );
  }
  // A picture is built under the path it has in the project.
  add(unregisteredMedia(built, known), `${values.dir}/`);
  covered.push(`${built.length} built files`);
}
if (words.length) covered.push(`${words.length} private words`);

const lines = [...new Set(report)];
console.log(`Scanned ${covered.join(', ')}: ${lines.length} found`);
if (lines.length) {
  console.log(lines.map((line) => `  ${line}`).join('\n'));
  process.exit(1);
}
