// Builds the site into dist/. It runs the files of scripts/steps/ in the order of their numbers and stops at the
// first that fails; until all have passed, the last good dist/ stays as it was. Node alone is enough.
//   node scripts/build.js [--config other.config.js] [--out folder]
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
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

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values } = parseArgs({
  options: {
    config: { type: 'string', default: join(root, 'aero.config.js') },
    out: { type: 'string', default: join(root, 'dist') },
  },
});
const target = resolve(values.out);
// The folder is replaced whole, so it must be a new one or an earlier build, never anything else.
const holdsProject = !relative(target, root).startsWith('..');
if (
  holdsProject ||
  (existsSync(target) && !existsSync(join(target, 'index.html')))
) {
  console.error(
    `--out: "${values.out}" is not an earlier build, so it is left alone`,
  );
  process.exit(1);
}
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
  await rm(target, { recursive: true, force: true });
  await rename(draft, target);
} catch (error) {
  await rm(draft, { recursive: true, force: true });
  console.error(
    `\nNot built. ${error instanceof Error ? error.message : error}`,
  );
  process.exit(1);
}
