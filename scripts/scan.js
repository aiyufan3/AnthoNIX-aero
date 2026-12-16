// Looks for anything that must not be published, and fails when it finds something.
//   node scripts/scan.js                  the files that git tracks or would add
//   node scripts/scan.js --history        and every file and message of every commit
//   node scripts/scan.js --dir dist       and a built folder
//   node scripts/scan.js --words list.txt and words of your own, one a line; keep that list out of the repository
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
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
const words = values.words
  ? readFileSync(values.words, 'utf8')
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  : [];
if (values.words && words.length === 0)
  throw new Error('The word list is empty');

/** @param {string[]} args @param {string} [input] */
const git = (args, input) =>
  execFileSync('git', ['-C', root, ...args], { input, maxBuffer: 2 ** 30 });
/** @param {string[]} args */
const names = (args) => git(args).toString().split('\0').filter(Boolean);

/** @type {import('./lib/leaks.js').Finding[]} */
const findings = [];
/** @type {string[]} */
const covered = [];

const files = names([
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
]).filter((path) => existsSync(join(root, path)));
for (const path of files) {
  findings.push(...findLeaks(path, path, words));
  findings.push(...findLeaks(path, readFileSync(join(root, path)), words));
}
const register = join(root, 'media.json');
findings.push(
  ...unregisteredMedia(
    files,
    existsSync(register) ? JSON.parse(readFileSync(register, 'utf8')) : {},
  ),
);
covered.push(`${files.length} files`);

if (values.history) {
  const commits = git(['rev-list', '--all'])
    .toString()
    .split('\n')
    .filter(Boolean);
  /** @type {Map<string, string>} */
  const blobs = new Map();
  for (const commit of commits) {
    const short = commit.slice(0, 7);
    findings.push(
      ...findLeaks(
        `${short} message`,
        git(['log', '-1', '--format=%an%n%cn%n%B', commit]),
        words,
      ),
    );
    const paths = [];
    for (const line of names(['ls-tree', '-r', '-z', commit])) {
      const [meta, path] = line.split('\t');
      paths.push(path);
      const blob = meta.split(' ')[2];
      if (!blobs.has(blob)) blobs.set(blob, `${short} ${path}`);
    }
    if (paths.includes('media.json'))
      findings.push(
        ...unregisteredMedia(
          paths,
          JSON.parse(git(['show', `${commit}:media.json`]).toString()),
        ).map(({ where, rule }) => ({ where: `${short} ${where}`, rule })),
      );
    else
      findings.push(
        ...unregisteredMedia(paths, {}).map(({ where, rule }) => ({
          where: `${short} ${where}`,
          rule,
        })),
      );
  }
  for (const [blob, where] of blobs) {
    findings.push(...findLeaks(where, where.slice(8), words));
    findings.push(...findLeaks(where, git(['cat-file', 'blob', blob]), words));
  }
  covered.push(
    `${commits.length} commits with ${blobs.size} versions of files`,
  );
}

if (values.dir) {
  const dir = resolve(root, values.dir);
  const built = readdirSync(dir, {
    recursive: true,
    withFileTypes: true,
  }).filter((x) => x.isFile());
  for (const entry of built) {
    const path = join(entry.parentPath, entry.name);
    findings.push(
      ...findLeaks(path.slice(root.length + 1), readFileSync(path), words),
    );
  }
  covered.push(`${built.length} built files`);
}
if (words.length) covered.push(`${words.length} private words`);

const lines = [
  ...new Set(findings.map(({ where, rule }) => `  ${where}  ${rule}`)),
];
console.log(`Scanned ${covered.join(', ')}: ${lines.length} found`);
if (lines.length) {
  console.log(lines.join('\n'));
  process.exit(1);
}
