// Builds the test site, serves it where playwright.config.js expects it, and takes it away again.
import { rmSync } from 'node:fs';
import { createSite } from '../../scripts/serve.js';
import { buildProject, makeProject } from './make.js';

const project = makeProject();
process.on('exit', () => rmSync(project, { recursive: true, force: true }));
process.on('SIGTERM', () => process.exit());
process.on('SIGINT', () => process.exit());
createSite(buildProject(project), '/some/path/').listen(4181, '127.0.0.1');
