// Makes favicon.ico and apple-touch-icon.png from the logo in the configuration, and puts them next to it with
// icons.json, which says what they were made from. Run it after changing the logo. It draws them in the browser
// that the tests use, so that one has to be there: npx playwright install chromium.
//   node scripts/icons.js [--config other.config.js]
import { writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, posix, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
import { configProblems } from './lib/config.js';
import { ICO, STAMP, TOUCH, fingerprint, ico } from './lib/icons.js';

const root = resolve(import.meta.dirname, '..');
const { values } = parseArgs({
  options: {
    config: { type: 'string', default: join(root, 'aero.config.js') },
  },
});
/** @type {import('../src/types.js').Config} */
const config = (await import(pathToFileURL(resolve(values.config)).href))
  .default;

const problems = await configProblems(config, root);
if (problems.length) {
  console.error(
    `The configuration is not right yet:\n  ${problems.join('\n  ')}`,
  );
  process.exit(1);
}

const TYPES = {
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.avif': 'image/avif',
};
const ICO_SIZES = [16, 32, 48];
// A phone fills a clear corner with black, so this one stands on a light ground of the tint, a little inside.
const TOUCH_SIZE = 180;
const TOUCH_LOGO = 144;

const logo = join(root, config.logo);
const data = await readFile(logo);
const type =
  TYPES[/** @type {keyof typeof TYPES} */ (extname(logo).toLowerCase())];
if (!type) throw new Error(`${config.logo} is not a picture this can draw`);
const source = `data:${type};base64,${data.toString('base64')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  /** @param {number} size @param {number} inner @param {string | null} ground */
  const draw = async (size, inner, ground) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(
      `<body style="margin:0;display:grid;place-items:center;height:${size}px;background:${ground ?? 'transparent'}">` +
        `<img src="${source}" width="${inner}" height="${inner}" style="object-fit:contain"></body>`,
    );
    await page
      .locator('img')
      .evaluate((img) => /** @type {HTMLImageElement} */ (img).decode());
    return page.screenshot({ omitBackground: ground === null });
  };
  const folder = dirname(logo);
  const images = [];
  for (const size of ICO_SIZES)
    images.push({ size, png: await draw(size, size, null) });
  writeFileSync(join(folder, ICO), ico(images));
  writeFileSync(
    join(folder, TOUCH),
    await draw(
      TOUCH_SIZE,
      TOUCH_LOGO,
      `color-mix(in srgb, ${config.tint} 10%, #fff)`,
    ),
  );
  writeFileSync(
    join(folder, STAMP),
    `${JSON.stringify({ logo: posix.basename(config.logo), sha256: fingerprint(data) }, null, 2)}\n`,
  );
  console.log(
    `Made ${ICO} and ${TOUCH} from ${config.logo}, next to it, with ${STAMP}.`,
  );
} finally {
  await browser.close();
}
