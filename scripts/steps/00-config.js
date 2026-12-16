// Reads the configuration and checks every field.
import { relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { configProblems } from '../lib/config.js';

/** @param {import('../build.js').Build} build */
export async function run(build) {
  const { default: config } = await import(
    pathToFileURL(build.configFile).href
  );
  const problems = await configProblems(config, build.root);
  const name = relative(build.root, build.configFile);
  if (problems.length)
    throw new Error(
      `Fix these in ${name}:\n${problems.map((x) => `  ${x}`).join('\n')}`,
    );
  build.config = config;
  return `${config.windows.length} windows`;
}
