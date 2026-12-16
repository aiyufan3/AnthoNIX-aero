// Reads the configuration and checks every field.
import { basename } from 'node:path';
import { configProblems } from '../lib/config.js';
import { load } from '../lib/load.js';

/** @param {import('../build.js').Build} build */
export async function run(build) {
  const name = basename(build.configFile);
  const { default: config } = await load(build.configFile).catch((error) => {
    throw new Error(`${name} does not load: ${error.message}`);
  });
  const problems = await configProblems(config, build.root);
  if (problems.length)
    throw new Error(
      `Fix these in ${name}:\n${problems.map((x) => `  ${x}`).join('\n')}`,
    );
  build.config = config;
  return `${config.windows.length} windows`;
}
