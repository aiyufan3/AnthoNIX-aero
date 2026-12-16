// Loads a module of the project, or says in which line it goes wrong.
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** @param {string} file */
export async function load(file) {
  try {
    return await import(pathToFileURL(file).href);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    // An import that fails to parse does not say where; Node's own check does.
    const check = spawnSync(process.execPath, ['--check', file], {
      encoding: 'utf8',
    });
    const line = /^.*\.js:(\d+)\s*$/m.exec(check.stderr)?.[1];
    throw new Error(line ? `${reason}, in line ${line}` : reason, {
      cause: error,
    });
  }
}

/**
 * Whether a file is there under exactly this name. Some systems also find "Logo.svg" when asked for "logo.svg",
 * and then the published site, which does not, would miss it.
 * @param {string} root
 * @param {string} path
 */
export function isFile(root, path) {
  let folder = root;
  for (const part of path.split('/').filter((x) => x && x !== '.')) {
    if (part !== '..') {
      const names = statSync(folder, { throwIfNoEntry: false })?.isDirectory()
        ? readdirSync(folder)
        : [];
      if (!names.includes(part)) return false;
    }
    folder = join(folder, part);
  }
  return statSync(folder, { throwIfNoEntry: false })?.isFile() ?? false;
}
