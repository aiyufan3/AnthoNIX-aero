// The command line: it opens windows, reads the content as text, and keeps what was typed.
import config from '../../aero.config.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {Page} page @param {string} line */
async function type(page, line) {
  await page.getByRole('textbox', { name: 'Command' }).fill(line);
  await page.keyboard.press('Enter');
}

test.beforeEach(async ({ page }, info) => {
  test.skip(
    !config.windows.some(({ id }) => id === 'shell'),
    'no shell window',
  );
  await arrive(page, info.config.metadata.own);
  await page.locator('[data-opens="shell"]').press('Enter');
  await expect(page.getByRole('textbox', { name: 'Command' })).toBeFocused();
});

test('it lists the windows, opens one by name, and reads the content as text', async ({
  page,
}) => {
  const log = page.getByRole('log', { name: 'Output' });
  await type(page, 'help');
  for (const word of ['dir', 'start', 'type', 'exit'])
    await expect(log).toContainText(word);
  await type(page, 'dir');
  for (const { id } of config.windows) await expect(log).toContainText(id);
  await type(page, 'type about');
  await expect(log).toContainText(person.name);
  await expect(log).toContainText(person.about[0]);
  await type(page, 'type projects');
  for (const { title } of projects) await expect(log).toContainText(title);
  await type(page, 'date');
  await expect(log).toContainText(`${new Date().getFullYear()}`);
  await type(page, 'frobnicate');
  await expect(log).toContainText("'frobnicate' is not a command here");
  await type(page, 'start Projects');
  await expect(page.locator('[data-window="projects"]')).toBeVisible();
});

test('ask answers from what the desktop holds, and says how to open the window that says more', async ({
  page,
}) => {
  const log = page.getByRole('log', { name: 'Output' });
  const first = person.name.trim().split(/\s+/)[0];
  await type(page, 'ask');
  await expect(log).toContainText('Ask what?');
  await type(page, `ask who is ${first}`);
  await expect(log).toContainText(`“${person.about[0]}”`);
  const about = config.windows.find(({ id }) => id === 'about');
  if (about)
    await expect(log).toContainText(`Type start about to open ${about.title}.`);
  await type(page, 'ask how can I get in touch?');
  for (const { label, href } of person.links)
    await expect(log).toContainText(`${label}: ${href}`);
});

test('Up brings back what was typed, cls clears, Escape clears the line and then closes, exit closes', async ({
  page,
}) => {
  const input = page.getByRole('textbox', { name: 'Command' });
  const log = page.getByRole('log', { name: 'Output' });
  await type(page, 'echo one');
  await type(page, 'echo two');
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue('echo two');
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue('echo one');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await expect(input).toHaveValue('');
  await type(page, 'cls');
  await expect(log.locator('p')).toHaveCount(0);
  await input.fill('half a line');
  await page.keyboard.press('Escape');
  await expect(input).toHaveValue('');
  await expect(page.locator('[data-window="shell"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-window="shell"]')).toHaveCount(0);

  await page.locator('[data-opens="shell"]').press('Enter');
  await type(page, 'exit');
  await expect(page.locator('[data-window="shell"]')).toHaveCount(0);
});

test('odd words are only words, and the screen keeps at most 400 lines', async ({
  page,
}) => {
  const log = page.getByRole('log', { name: 'Output' });
  for (const word of ['__proto__', 'constructor', 'toString'])
    await type(page, word);
  for (const word of ['__proto__', 'constructor', 'toString'])
    await expect(log).toContainText(`'${word}' is not a command here`);
  for (let i = 0; i < 45; i += 1) await type(page, 'dir');
  expect(await log.locator('p').count()).toBeLessThanOrEqual(400);
});

test('Up and Down keep the line that was being typed', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'Command' });
  await input.fill('half a word');
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue('half a word');
  await type(page, 'echo one');
  await input.fill('a draft');
  await page.keyboard.press('ArrowUp');
  await expect(input).toHaveValue('echo one');
  await page.keyboard.press('ArrowDown');
  await expect(input).toHaveValue('a draft');
  await page.keyboard.press('ArrowDown');
  await expect(input).toHaveValue('a draft');
});

test('it looks like a command line, and a window opened while it loads keeps the front', async ({
  page,
}, info) => {
  const body = page.locator('[data-window="shell"] .window-body');
  expect(
    await body.evaluate((node) => getComputedStyle(node).backgroundColor),
  ).toBe('rgb(12, 12, 12)');
  await page.locator('[data-window="shell"] .window-close').click();
  // The shell's code comes late; About is opened before it does.
  await page.route('**/windows/shell.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.reload();
  await arrive(page, info.config.metadata.own);
  await page.locator('[data-opens="shell"]').press('Enter');
  await page.locator('[data-opens="about"]').press('Enter');
  // On a phone the shell is behind, out of sight, but its line is there.
  await expect(page.locator('.shell-input')).toBeAttached();
  await page.waitForTimeout(200);
  await expect(page.locator('[data-window="about"][data-front]')).toBeVisible();
  expect(
    await page.evaluate(() =>
      document.activeElement
        ?.closest('[data-window]')
        ?.getAttribute('data-window'),
    ),
  ).toBe('about');
});
