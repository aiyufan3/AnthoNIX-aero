// The logo and the icons made from it: the same picture in the tab, on a phone's home screen and on the startup
// screen.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import config from '../../aero.config.js';
import { buildProject, makeProject } from '../site/make.js';
import { expect, test } from './problems.js';

test('every icon the page names is there, and the startup screen shows the logo', async ({
  page,
  request,
}, info) => {
  await page.goto(info.config.metadata.own);
  const links = await page
    .locator('link[rel~="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((nodes) =>
      nodes.map((node) => /** @type {HTMLLinkElement} */ (node).href),
    );
  expect(links).toHaveLength(3);
  for (const link of links) {
    const response = await request.get(link);
    expect(response.status(), link).toBe(200);
    expect(response.headers()['content-type'], link).toMatch(/^image\//);
  }
  const logo = page.locator('.startup-logo img');
  await expect(logo).toHaveAttribute('src', config.logo);
  expect(
    await logo.evaluate(
      (img) => /** @type {HTMLImageElement} */ (img).naturalWidth,
    ),
  ).toBeGreaterThan(0);
  const mask = await page
    .locator('.startup-glint')
    .evaluate(
      (node) =>
        getComputedStyle(node).maskImage ||
        getComputedStyle(node).webkitMaskImage,
    );
  expect(mask).toContain(config.logo);
});

// Playwright hands the test its fixtures first; this one needs none of them.
// eslint-disable-next-line no-empty-pattern
test('npm run icons makes the icons from a new logo, and the build takes them', async ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'one browser makes them for all');
  const project = makeProject();
  try {
    symlinkSync(resolve('node_modules'), join(project, 'node_modules'), 'dir');
    const made = spawnSync('node', ['scripts/icons.js'], {
      cwd: project,
      encoding: 'utf8',
    });
    expect(made.status, made.stderr).toBe(0);
    const ico = readFileSync(join(project, 'pictures/favicon.ico'));
    expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, 3]);
    const sizes = [0, 1, 2].map((i) => {
      const offset = ico.readUInt32LE(6 + 16 * i + 12);
      const png = ico.subarray(offset, offset + 24);
      expect(png.subarray(1, 4).toString()).toBe('PNG');
      return [ico.readUInt8(6 + 16 * i), png.readUInt32BE(16)];
    });
    expect(sizes).toEqual([
      [16, 16],
      [32, 32],
      [48, 48],
    ]);
    const touch = readFileSync(join(project, 'pictures/apple-touch-icon.png'));
    expect([touch.readUInt32BE(16), touch.readUInt32BE(20)]).toEqual([
      180, 180,
    ]);
    const site = buildProject(project);
    expect(readFileSync(join(site, 'index.html'), 'utf8')).toContain(
      'href="pictures/favicon.ico"',
    );
    writeFileSync(
      join(project, 'pictures/logo.svg'),
      '<svg xmlns="http://www.w3.org/2000/svg"/>',
    );
    buildProject(project);
    expect(readFileSync(join(site, 'index.html'), 'utf8')).not.toContain(
      'favicon',
    );
  } finally {
    rmSync(project, { recursive: true, force: true });
  }
});
