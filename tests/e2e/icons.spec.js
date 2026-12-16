// The logo and the icons made from it: the same picture in the tab, on a phone's home screen and on the startup
// screen.
import { spawnSync } from 'node:child_process';
import { readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import config from '../../aero.config.js';
import { iconsFor } from '../../scripts/lib/icons.js';
import { buildProject, makeProject } from '../site/make.js';
import { expect, test } from './problems.js';

/**
 * The colour of each pixel of a PNG with 8 bits to a channel, as [red, green, blue, alpha].
 * @param {Buffer} png
 * @returns {(x: number, y: number) => number[]}
 */
function pixels(png) {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const [depth, type] = [png[24], png[25]];
  if (depth !== 8 || ![2, 6].includes(type))
    throw new Error(`a PNG of type ${type} with ${depth} bits`);
  const channels = type === 6 ? 4 : 3;
  const parts = [];
  for (let at = 8; at < png.length;) {
    const length = png.readUInt32BE(at);
    if (png.toString('latin1', at + 4, at + 8) === 'IDAT')
      parts.push(png.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner =
        x >= channels && y > 0 ? out[(y - 1) * stride + x - channels] : 0;
      const guess = left + up - corner;
      const [a, b, c] = [left, up, corner].map((v) => Math.abs(guess - v));
      const paeth = a <= b && a <= c ? left : b <= c ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter];
      out[y * stride + x] = (raw[y * (stride + 1) + 1 + x] + predicted) & 255;
    }
  }
  return (x, y) => {
    const i = y * stride + x * channels;
    return [out[i], out[i + 1], out[i + 2], channels === 4 ? out[i + 3] : 255];
  };
}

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
  // A site whose logo has no icons made from it yet shows the logo alone.
  expect(links).toHaveLength(iconsFor(resolve('.'), config.logo) ? 3 : 1);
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
  // With colours of the reader's own, no glow smudges the ground around it.
  await page.emulateMedia({ forcedColors: 'active' });
  const glow = await logo.evaluate((img) =>
    matchMedia('(forced-colors: active)').matches
      ? getComputedStyle(img).filter
      : 'none',
  );
  expect(glow).toBe('none');
  await page.emulateMedia({ forcedColors: 'none' });
  // The light keeps to the logo: its box is the logo's.
  expect(await page.locator('.startup-glint').boundingBox()).toEqual(
    await logo.boundingBox(),
  );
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
    // The test site's logo is a square of one colour, so the icon is that colour from edge to edge.
    const offset = ico.readUInt32LE(6 + 16 + 12);
    const small = pixels(
      ico.subarray(offset, offset + ico.readUInt32LE(6 + 16 + 8)),
    );
    for (const x of [1, 16, 30])
      expect(small(x, 16)[3], `x ${x}`).toBeGreaterThan(200);
    const touch = readFileSync(join(project, 'pictures/apple-touch-icon.png'));
    expect([touch.readUInt32BE(16), touch.readUInt32BE(20)]).toEqual([
      180, 180,
    ]);
    // On a light ground with no clear corner, which a phone would fill with black, and the logo a little inside.
    const home = pixels(touch);
    const ground = home(0, 0);
    expect(ground[3]).toBe(255);
    expect(Math.min(...ground.slice(0, 3))).toBeGreaterThan(200);
    expect(home(179, 179)).toEqual(ground);
    expect(home(10, 90)).toEqual(ground);
    const inside = home(90, 30);
    expect(
      Math.abs(inside[0] - 0x1c) +
        Math.abs(inside[1] - 0x9f) +
        Math.abs(inside[2] - 0xe6),
    ).toBeLessThan(12);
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
