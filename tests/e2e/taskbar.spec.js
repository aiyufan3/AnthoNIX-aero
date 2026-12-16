import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @param {Page} page @param {string} id */
const win = (page, id) => page.locator(`[data-window="${id}"]`);
/** @param {Page} page @param {string} id */
const task = (page, id) => page.locator(`[data-task="${id}"]`);
/** @param {Page} page */
const start = (page) => page.getByRole('button', { name: 'Start' });
/** @param {Page} page */
const menu = (page) => page.getByRole('navigation', { name: 'Start menu' });

test.beforeEach(({ page }) => arrive(page));

test('the taskbar shows every open window, puts the front one away and brings it back', async ({
  page,
}) => {
  await page.locator('[data-opens="first"]').press('Enter');
  await page.locator('[data-opens="second"]').press('Enter');
  await expect(page.locator('.task')).toHaveText(['First', 'Second']);
  await expect(task(page, 'second')).toHaveAttribute('aria-pressed', 'true');
  await expect(task(page, 'first')).toHaveAttribute('aria-pressed', 'false');

  await task(page, 'second').click();
  await expect(win(page, 'second')).toBeHidden();
  await expect(win(page, 'first')).toBeFocused();
  await task(page, 'second').click();
  await expect(win(page, 'second')).toBeFocused();
  await task(page, 'first').click();
  await expect(win(page, 'first')).toHaveAttribute('data-front');

  await page.getByRole('button', { name: 'Minimise First' }).click();
  await page.getByRole('button', { name: 'Minimise Second' }).click();
  await expect(task(page, 'second')).toBeFocused();
  // Escape closes what can be seen, and not what was put away.
  await page.keyboard.press('Escape');
  await expect(page.locator('.task')).toHaveCount(2);

  await task(page, 'first').click();
  await page.getByRole('button', { name: 'Close First' }).click();
  await expect(page.locator('.task')).toHaveText(['Second']);
});

test('a window that was put away keeps what was in it', async ({ page }) => {
  await page.locator('[data-opens="first"]').press('Enter');
  await win(page, 'first')
    .locator('h3')
    .evaluate((x) => (x.textContent = 'Changed'));
  await task(page, 'first').click();
  await page.locator('[data-opens="first"]').click();
  await expect(win(page, 'first').locator('h3')).toHaveText('Changed');
});

test('the Start menu opens windows, by pointer and by keys', async ({
  page,
}) => {
  await start(page).click();
  await expect(start(page)).toHaveAttribute('aria-expanded', 'true');
  await expect(menu(page).getByRole('button')).toHaveCount(12);
  await expect(menu(page).getByRole('button', { name: 'First' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(
    menu(page).getByRole('button', { name: 'Second' }),
  ).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await expect(menu(page).getByRole('button').last()).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(menu(page)).toBeHidden();
  await expect(win(page, 'first')).toBeFocused();

  await start(page).click();
  await page.keyboard.press('Escape');
  await expect(menu(page)).toBeHidden();
  await expect(start(page)).toBeFocused();
  await expect(win(page, 'first')).toHaveCount(1);

  await start(page).click();
  await page.mouse.click(380, 20);
  await expect(menu(page)).toBeHidden();
  await start(page).click();
  await start(page).click();
  await expect(menu(page)).toBeHidden();
});

test('the whole Start menu is within reach on a low screen', async ({
  page,
}) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await start(page).click();
  const box = await menu(page).boundingBox();
  expect(box?.y).toBeGreaterThanOrEqual(0);
  await menu(page).getByRole('button').last().click({ timeout: 3000 });
  await expect(win(page, 'more-8')).toBeVisible();
});

test('the clock shows the time and goes on', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-16T09:41:30') });
  await page.goto('./');
  await expect(page.locator('.clock')).toHaveText(/9:41/);
  await page.clock.runFor(31_000);
  await expect(page.locator('.clock')).toHaveText(/9:42/);
});

test('the Start menu lies over every window, and the taskbar too', async ({
  page,
}) => {
  await page.locator('[data-opens="first"]').press('Enter');
  await page.locator('[data-opens="second"]').press('Enter');
  await page.getByRole('button', { name: 'Maximise Second' }).click();
  await start(page).click();
  const covered = await page.evaluate(() =>
    [...document.querySelectorAll('.start-name, .start-button, .start-item')]
      .filter((x) => {
        const { left, top, width, height } = x.getBoundingClientRect();
        const list = x.closest('ul')?.getBoundingClientRect();
        if (list && top + height > list.bottom) return false;
        return !x.contains(
          document.elementFromPoint(left + width / 2, top + height / 2),
        );
      })
      .map((x) => x.className),
  );
  expect(covered).toEqual([]);
});

test('the button of the front window can be seen among many', async ({
  page,
}) => {
  const ids = await page
    .locator('[data-opens]')
    .evaluateAll((all) => all.map((x) => x.getAttribute('data-opens') ?? ''));
  for (const id of ids)
    await page.locator(`[data-opens="${id}"]`).press('Enter');
  const strip = await page.locator('.tasks').boundingBox();
  for (const id of [ids[11], ids[0]]) {
    await page.locator(`[data-opens="${id}"]`).press('Enter');
    const box = await task(page, id).boundingBox();
    if (!strip || !box) throw new Error('No box');
    expect(box.x).toBeGreaterThanOrEqual(strip.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(strip.x + strip.width + 1);
  }
});
