// The time on the taskbar opens the date, a month and a clock face.
import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

/** How far a hand has turned, in degrees. @param {Page} page @param {string} hand */
const turned = (page, hand) =>
  page
    .locator(`.dial .${hand}`)
    .evaluate((node) =>
      parseFloat(
        /rotate\(([\d.]+)deg\)/.exec(node.getAttribute('style') ?? '')?.[1] ??
          'NaN',
      ),
    );

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-16T09:41:30') });
  await arrive(page);
});

test('a click on the time shows the date, the month with today marked, and the clock face', async ({
  page,
}) => {
  const clock = page.locator('.clock');
  await expect(clock).toHaveText(/9:41/);
  await clock.click();
  const flyout = page.getByRole('dialog', {
    name: 'Wednesday, December 16, 2026',
  });
  await expect(flyout).toBeVisible();
  await expect(flyout).toBeFocused();
  await expect(clock).toHaveAttribute('aria-expanded', 'true');
  await expect(flyout.locator('.calendar-month')).toHaveText('December 2026');
  await expect(flyout.locator('td[aria-current="date"]')).toHaveText('16');
  await expect(flyout.locator('td:not(.other)')).toHaveCount(31);
  expect(await turned(page, 'hour')).toBeCloseTo(290.75, 0);
  expect(await turned(page, 'minute')).toBeCloseTo(249, 0);

  // The face goes on with the time.
  await page.clock.runFor(60_000);
  expect(await turned(page, 'minute')).toBeCloseTo(255, 0);
  await expect(flyout.locator('.dial-time')).toHaveText(/9:42:3/);

  await flyout.getByRole('button', { name: 'Next month' }).click();
  await expect(flyout.locator('.calendar-month')).toHaveText('January 2027');
  await expect(flyout.locator('td[aria-current="date"]')).toHaveCount(0);
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  await expect(flyout.locator('.calendar-month')).toHaveText('November 2026');
});

test('Escape closes it and gives the time the focus back, leaving the window behind alone', async ({
  page,
}) => {
  await page.locator('[data-opens="first"]').press('Enter');
  await page.locator('.clock').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('.clock-flyout')).toBeHidden();
  await expect(page.locator('.clock')).toBeFocused();
  await expect(page.locator('.clock')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.locator('[data-window="first"]')).toBeVisible();

  // A click anywhere else closes it too, and so does the time again.
  await page.locator('.clock').click();
  await page.mouse.click(600, 300);
  await expect(page.locator('.clock-flyout')).toBeHidden();
  await page.locator('.clock').click();
  await page.locator('.clock').click();
  await expect(page.locator('.clock-flyout')).toBeHidden();
});

test('it fits the screen it is on', async ({ page }) => {
  await page.locator('.clock').click();
  const box = await page.locator('.clock-flyout').boundingBox();
  const size = page.viewportSize();
  expect(box && size && box.x >= 0 && box.x + box.width <= size.width).toBe(
    true,
  );
  expect(box && box.y >= 0).toBe(true);
});
