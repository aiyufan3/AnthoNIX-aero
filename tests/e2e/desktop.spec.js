import { expect, test } from '@playwright/test';

/** @param {import('@playwright/test').Page} page @param {string} title */
const win = (page, title) => page.getByRole('dialog', { name: title });

/** @type {string[]} */
let problems = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning')
      problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(String(error)));
  page.on('requestfailed', (request) =>
    problems.push(`failed ${request.url()}`),
  );
  page.on('response', (response) => {
    if (response.status() >= 400)
      problems.push(`${response.status()} ${response.url()}`);
  });
  await page.goto('./');
});

test.afterEach(() => expect(problems).toEqual([]));

test('every window opens from its icon, closes, and gives the keyboard back', async ({
  page,
}) => {
  for (const title of ['Welcome', 'Make it yours']) {
    const icon = page.getByRole('button', { name: title, exact: true });
    await icon.click();
    await expect(win(page, title)).toBeFocused();
    await expect(
      win(page, title).getByRole('heading', { level: 3 }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: `Close ${title}` }).click();
    await expect(win(page, title)).toHaveCount(0);
    await expect(icon).toBeFocused();
  }
});

test('a window opens another in front of it, and Escape closes the front one first', async ({
  page,
}) => {
  await page
    .getByRole('button', { name: 'Welcome', exact: true })
    .press('Enter');
  await win(page, 'Welcome')
    .getByRole('button', { name: 'Make it yours' })
    .click();
  await expect(win(page, 'Make it yours')).toHaveAttribute('data-front');
  await expect(win(page, 'Welcome')).not.toHaveAttribute('data-front');

  await page.keyboard.press('Escape');
  await expect(win(page, 'Make it yours')).toHaveCount(0);
  await expect(win(page, 'Welcome')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('an icon brings its open window back to the front instead of opening a second', async ({
  page,
}) => {
  const welcome = page.getByRole('button', { name: 'Welcome', exact: true });
  await welcome.press('Enter');
  await page.locator('[data-opens="make-it-yours"]').press('Enter');
  await welcome.press('Enter');
  await expect(win(page, 'Welcome')).toHaveCount(1);
  await expect(win(page, 'Welcome')).toHaveAttribute('data-front');
});

test('nothing is wider than the screen, with or without windows', async ({
  page,
}) => {
  /** The widest reach of anything on the page, and the screen's own width. */
  const reach = () =>
    page.evaluate(() => ({
      widest: Math.max(
        document.documentElement.scrollWidth,
        ...[
          ...document.querySelectorAll(
            '#desktop > *, .icon, .window, .window-close',
          ),
        ]
          .filter((x) => !x.matches('.visually-hidden, noscript'))
          .map((x) => x.getBoundingClientRect().right),
      ),
      screen: innerWidth,
    }));
  let size = await reach();
  expect(size.widest).toBeLessThanOrEqual(size.screen);
  await page
    .getByRole('button', { name: 'Welcome', exact: true })
    .press('Enter');
  await page.locator('[data-opens="make-it-yours"]').press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(2);
  size = await reach();
  expect(size.widest).toBeLessThanOrEqual(size.screen);
});
