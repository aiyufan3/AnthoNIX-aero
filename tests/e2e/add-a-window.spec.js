import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { createSite } from '../../scripts/serve.js';

test('a new window takes one entry and one file', async ({ page }) => {
  const copy = mkdtempSync(join(tmpdir(), 'aero-'));
  for (const path of [
    'aero.config.js',
    'package.json',
    'LICENSE',
    'src',
    'windows',
    'scripts',
    'brand',
  ])
    cpSync(path, join(copy, path), { recursive: true });

  const config = join(copy, 'aero.config.js');
  writeFileSync(
    config,
    readFileSync(config, 'utf8').replace(
      'windows: [',
      "windows: [\n    { id: 'notes', title: 'Notes', icon: 'book' },",
    ),
  );
  writeFileSync(
    join(copy, 'windows/notes.js'),
    "export function render(host) {\n  host.textContent = 'A window of my own';\n}\n",
  );
  execFileSync('node', ['scripts/build.js'], { cwd: copy });

  const server = createSite(join(copy, 'dist'), '/').listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  const address = /** @type {import('node:net').AddressInfo} */ (
    server.address()
  );
  await page.goto(`http://127.0.0.1:${address.port}/`);
  await page.getByRole('button', { name: 'Notes', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Notes' })).toContainText(
    'A window of my own',
  );

  server.closeAllConnections();
  server.close();
  rmSync(copy, { recursive: true, force: true });
});
