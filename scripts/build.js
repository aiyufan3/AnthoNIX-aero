// Builds the site into dist/. It runs the files of scripts/steps/ in the order of their numbers and stops at the
// first that fails; until all have passed, the last good dist/ stays as it was. Node alone is enough.
//   node scripts/build.js [--config other.config.js] [--out folder]
import { existsSync, realpathSync } from 'node:fs';
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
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

/** Every build carries this file, and only a folder that has it is ever replaced. */
const MARK = '.aero-build';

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

const asked = resolve(values.out);
if (existsSync(asked)) {
  const inside = await readdir(asked).catch(() => null);
  if (!inside || (inside.length > 0 && !inside.includes(MARK)))
    stop(`"${values.out}" is not an earlier build, so it is left alone.`);
}
await mkdir(dirname(asked), { recursive: true });
const target = join(realpathSync.native(dirname(asked)), basename(asked));
const draft = await mkdtemp(`${target}-draft-`);
const build = /** @type {Build} */ ({
  root,
  out: draft,
  configFile: resolve(values.config),
});

const steps = (await readdir(join(root, 'scripts/steps')))
  .filter((name) => /^\d\d-.+\.js$/.test(name))
  .sort();
try {
  for (const name of steps) {
    const { run } = await import(`./steps/${name}`);
    console.log(`${name.replace('.js', '').padEnd(12)} ${await run(build)}`);
  }
  await writeFile(join(draft, MARK), '');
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
