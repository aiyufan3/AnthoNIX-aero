// A window on a phone: a sheet with three heights.
import { expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @param {Page} page */
const sheet = (page) => page.locator('[data-window="first"]');
/** @param {Page} page */
const height = async (page) => (await sheet(page).boundingBox())?.height ?? 0;
/** Pulls the bar by so many pixels, rests, and lets go. */
async function pull(
  /** @type {Page} */ page,
  /** @type {number} */ by,
  rest = 120,
) {
  const bar = await sheet(page).locator('.window-title').boundingBox();
  if (!bar) throw new Error('No bar');
  const [x, y] = [bar.x + 20, bar.y + 10];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + by, { steps: 5 });
  await page.waitForTimeout(rest);
  await page.mouse.up();
}

test.beforeEach(async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'a wide screen has windows that float');
  await page.goto('./');
  await page.locator('[data-opens="first"]').click();
});

test('it rests at three heights, and goes to the taskbar when it is pulled down', async ({
  page,
}) => {
  const whole = (await page.locator('#desktop').boundingBox())?.height ?? 0;
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'half');
  await pull(page, -300);
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'full');
  await expect.poll(() => height(page)).toBe(whole);
  await pull(page, 560);
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'low');
  await expect.poll(() => height(page)).toBeLessThan(whole / 2);
  await pull(page, 240);
  await expect(sheet(page)).toBeHidden();
  await page.locator('[data-task="first"]').click();
  await expect(sheet(page)).toBeVisible();
});

test('a tap on the button and the arrow keys change the height too', async ({
  page,
}) => {
  await page.getByRole('button', { name: 'Maximise First' }).click();
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'full');
  await page.getByRole('button', { name: 'Restore First' }).click();
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'half');
  await sheet(page).press('ArrowDown');
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'low');
  await sheet(page).press('ArrowUp');
  await expect(sheet(page)).toHaveAttribute('data-sheet', 'half');
});

test('only the front window is there, and turning the phone makes it float', async ({
  page,
}) => {
  await sheet(page).getByRole('button', { name: 'Open the second' }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(page.locator('[data-window="second"]')).toBeVisible();
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(sheet(page)).toBeVisible();
  const box = await sheet(page).boundingBox();
  expect(box?.width).toBe(480);
});
