// Loads a module of the project, remembers which files it imports, and says where it goes wrong.
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** What each module imports, as Node itself resolved it. @type {Map<string, Map<string, string>>} */
const imports = new Map();
registerHooks({
  resolve(name, context, next) {
    const result = next(name, context);
    if (context.parentURL) {
      const known = imports.get(context.parentURL) ?? new Map();
      imports.set(context.parentURL, known.set(name, result.url));
    }
    return result;
  },
});

/**
 * The imports of a file that was loaded, and of the files it imports, and so on.
 * @param {string} file
 * @returns {{ from: string, name: string, url: string }[]}
 */
export function importsOf(file) {
  /** @type {{ from: string, name: string, url: string }[]} */
  const found = [];
  const seen = new Set([pathToFileURL(file).href]);
  for (const from of seen)
    for (const [name, url] of imports.get(from) ?? []) {
      found.push({ from, name, url });
      if (url.startsWith('file:')) seen.add(url);
    }
  return found;
}

/** @param {string} file */
export async function load(file) {
  try {
    return await import(pathToFileURL(file).href);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    if (!(error instanceof SyntaxError)) {
      // A mistake that shows only when a file runs is named by the place it ran in, the first in the stack.
      const place = /file:\/\/[^\s)]+?\.js:(\d+):\d+/.exec(
        error instanceof Error ? (error.stack ?? '') : '',
      );
      const path = place && fileURLToPath(place[0].replace(/:\d+:\d+$/, ''));
      throw new Error(
        path ? `${reason}, in ${path}, in line ${place[1]}` : reason,
        { cause: error },
      );
    }
    // A file that another imports and that lacks what it asks for: named by the import that asked.
    const asked = /The requested module '([^']+)' does not provide/.exec(
      reason,
    );
    const lacking =
      asked &&
      importsOf(file).find(
        ({ name, url }) => name === asked[1] && url.startsWith('file:'),
      );
    if (lacking)
      throw new Error(`${reason}, in ${fileURLToPath(lacking.url)}`, {
        cause: error,
      });
    // A file that cannot be read as code does not say which one it is, nor where. Node's own check does.
    const files = importsOf(file)
      .filter(({ url }) => url.endsWith('.js') && url.startsWith('file:'))
      .map(({ url }) => fileURLToPath(url));
    for (const path of [file, ...files]) {
      const check = spawnSync(process.execPath, ['--check', path], {
        encoding: 'utf8',
      });
      const line = /^.*\.js:(\d+)\s*$/m.exec(check.stderr)?.[1];
      if (check.status !== 0)
        throw new Error(
          `${reason}${path === file ? '' : `, in ${path}`}${line ? `, in line ${line}` : ''}`,
          { cause: error },
        );
    }
    throw new Error(reason, { cause: error });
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
