// Reads the configuration and checks every field, then the content the windows show.
import { basename } from 'node:path';
import { configProblems, contentProblems } from '../lib/config.js';
import { load } from '../lib/load.js';

/** @param {import('../build.js').Build} build */
export async function run(build) {
  const name = basename(build.configFile);
  const { default: config } = await load(build.configFile).catch((error) => {
    throw new Error(`${name} does not load: ${error.message}`);
  });
  // Each line names the file to fix: the configuration's own lines get its name in front.
  const problems = (await configProblems(config, build.root)).map((line) =>
    /^(windows|content)\/[^\s:]+: /.test(line) ? line : `${name}: ${line}`,
  );
  // The content is checked once the configuration is right.
  if (!problems.length)
    problems.push(...(await contentProblems(config, build.root)));
  if (problems.length)
    throw new Error(`Fix these:\n${problems.map((x) => `  ${x}`).join('\n')}`);
  build.config = config;
  return `${config.windows.length} windows`;
}
