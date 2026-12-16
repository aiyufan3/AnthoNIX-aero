// Builds the site into dist/. It runs the files of scripts/steps/ in the order of their numbers and stops at the
// first that fails; until all have passed, the last good dist/ stays as it was. Node alone is enough.
//   node scripts/build.js [--config other.config.js] [--out folder]
import { existsSync, realpathSync, rmSync, statSync } from 'node:fs';
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

/**
 * What the steps share. A step reads the project from `root` and writes only into `out`.
 * @typedef {object} Build
 * @property {string} root
 * @property {string} out
 * @property {string} configFile
 * @property {import('../src/types.js').Config} config Set by the first step.
 */

/** Every build carries this list of its own files. A folder is replaced only when it holds nothing else. */
const MARK = '.aero-build';
/** What a computer may put into any folder by itself. */
const IGNORED = ['.DS_Store', 'Thumbs.db'];

const root = realpathSync.native(
  resolve(dirname(fileURLToPath(import.meta.url)), '..'),
);
const { values } = parseArgs({
  options: {
    config: { type: 'string', default: join(root, 'aero.config.js') },
    out: { type: 'string', default: join(root, 'dist') },
  },
});

/** @param {string} reason @returns {never} */
function stop(reason) {
  console.error(`\nNot built. ${reason}`);
  process.exit(1);
}

/** The files in a folder, with "/" between the parts of a path. Links count as files. @param {string} folder */
const filesIn = async (folder) =>
  (await readdir(folder, { recursive: true, withFileTypes: true }))
    .filter((entry) => !entry.isDirectory() && !IGNORED.includes(entry.name))
    .map((entry) =>
      relative(folder, join(entry.parentPath, entry.name)).split(sep).join('/'),
    );

const asked = resolve(values.out);
if (existsSync(asked)) {
  const inside = statSync(asked).isDirectory() ? await filesIn(asked) : ['it'];
  const own = new Set(
    inside.includes(MARK)
      ? (await readFile(join(asked, MARK), 'utf8')).split('\n')
      : [],
  );
  const foreign = inside.find((name) => name !== MARK && !own.has(name));
  if (foreign)
    stop(
      `"${values.out}" holds something that no build made (${foreign}), so it is left alone.`,
    );
}
/** @type {string} */
let target;
/** @type {string} */
let draft;
try {
  await mkdir(dirname(asked), { recursive: true });
  target = join(realpathSync.native(dirname(asked)), basename(asked));
  draft = await mkdtemp(`${target}-draft-`);
} catch (error) {
  stop(
    `"${values.out}" cannot be made: ${error instanceof Error ? error.message : error}`,
  );
}
const build = /** @type {Build} */ ({
  root,
  out: draft,
  configFile: resolve(values.config),
});
// Node leaves with this code when a file waits, at its top, for something that never comes.
process.on('exit', (code) => {
  if (code !== 13) return;
  rmSync(draft, { recursive: true, force: true });
  console.error('\nNot built. A file waits for something that never comes.');
});

const steps = (await readdir(join(root, 'scripts/steps')))
  .filter((name) => /^\d\d-.+\.js$/.test(name))
  .sort();
try {
  for (const name of steps) {
    const { run } = await import(`./steps/${name}`);
    console.log(`${name.replace('.js', '').padEnd(12)} ${await run(build)}`);
  }
  await writeFile(join(draft, MARK), (await filesIn(draft)).sort().join('\n'));
  // A temporary folder opens for its owner only; a web server may run as somebody else.
  await chmod(draft, 0o755);
  const old = `${draft}-old`;
  if (existsSync(target)) await rename(target, old);
  await rename(draft, target);
  await rm(old, { recursive: true, force: true });
} catch (error) {
  await rm(draft, { recursive: true, force: true });
  stop(error instanceof Error ? error.message : String(error));
}
