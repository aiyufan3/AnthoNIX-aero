// Builds the test site and serves it where playwright.config.js expects it.
import { createSite } from '../../scripts/serve.js';
import { buildProject, makeProject } from './make.js';

createSite(buildProject(makeProject()), '/some/path/').listen(
  4181,
  '127.0.0.1',
);
