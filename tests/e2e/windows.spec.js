// Moving, sizing and putting away windows on a wide screen.
import { expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @param {Page} page @param {string} [id] */
const win = (page, id = 'first') => page.locator(`[data-window="${id}"]`);
/** @param {Page} page @param {string} [id] */
async function box(page, id) {
  const found = await win(page, id).boundingBox();
  if (!found) throw new Error('No box');
  return found;
}
/** Presses the title bar and moves the pointer there, without letting go. @param {Page} page */
async function take(page, /** @type {[number, number][]} */ ...path) {
  const at = await box(page);
  await page.mouse.move(at.x + 80, at.y + 15);
  await page.mouse.down();
  for (const [x, y] of path) await page.mouse.move(x, y, { steps: 6 });
}

test.beforeEach(async ({ page, hasTouch }) => {
  test.skip(hasTouch, 'a phone has sheets');
  await page.goto('./');
  await page.locator('[data-opens="first"]').press('Enter');
  await expect(win(page).getByRole('heading', { level: 3 })).toBeVisible();
});

test('a window follows its bar, keeps its size, and Escape puts it back', async ({
  page,
}) => {
  const before = await box(page);
  await take(page, [before.x + 180, before.y + 515]);
  const moved = await box(page);
  expect(moved).toEqual({ ...before, x: before.x + 100, y: before.y + 500 });
  await page.keyboard.press('Escape');
  expect(await box(page)).toEqual(before);
  await page.mouse.up();
  await expect(win(page)).toHaveCount(1);

  await take(page, [before.x + 180, before.y + 45]);
  await page.mouse.up();
  expect(await box(page)).toEqual({
    ...before,
    x: before.x + 100,
    y: before.y + 30,
  });
});

test('the sides and the top are offered after a moment, and the size comes back', async ({
  page,
}) => {
  const before = await box(page);
  const { width, height } =
    (await page.locator('#desktop').boundingBox()) ?? before;
  const preview = page.locator('.snap-preview');

  await take(page, [4, 300]);
  await expect(preview).toBeVisible();
  await page.mouse.up();
  await expect(preview).toHaveCount(0);
  expect(await box(page)).toEqual({ x: 0, y: 0, width: width / 2, height });

  await take(page, [600, 300]);
  await page.mouse.up();
  const free = await box(page);
  expect([free.width, free.height]).toEqual([before.width, before.height]);

  await take(page, [600, 2]);
  await expect(preview).toBeVisible();
  await page.mouse.up();
  expect(await box(page)).toEqual({ x: 0, y: 0, width, height });

  // Passing an edge quickly does nothing.
  await take(page, [600, 300]);
  await page.mouse.move(width - 2, 300);
  await page.mouse.up();
  expect((await box(page)).width).toBe(before.width);
});

test('the button and a double click fill the desktop and give the old place back', async ({
  page,
}) => {
  const before = await box(page);
  await page.getByRole('button', { name: 'Maximise First' }).click();
  const size = await page.locator('#desktop').boundingBox();
  expect(await box(page)).toEqual(size);
  await page.getByRole('button', { name: 'Restore First' }).click();
  expect(await box(page)).toEqual(before);
  await win(page).locator('.window-title').dblclick();
  expect(await box(page)).toEqual(size);

  // It goes on filling the desktop when that changes its size.
  await page.setViewportSize({ width: 900, height: 600 });
  await expect.poll(async () => (await box(page)).width).toBe(900);
});

test('edges and corners size a window', async ({ page }) => {
  const before = await box(page);
  const corner = [before.x + before.width - 1, before.y + before.height - 1];
  await page.mouse.move(corner[0], corner[1]);
  await page.mouse.down();
  await page.mouse.move(corner[0] + 60, corner[1] + 40, { steps: 4 });
  await page.mouse.up();
  expect(await box(page)).toEqual({
    ...before,
    width: before.width + 60,
    height: before.height + 40,
  });

  await page.mouse.move(before.x + 1, before.y + 80);
  await page.mouse.down();
  await page.mouse.move(before.x + 31, before.y + 80, { steps: 4 });
  await page.mouse.up();
  expect(await box(page)).toEqual({
    x: before.x + 30,
    y: before.y,
    width: before.width + 30,
    height: before.height + 40,
  });
});

test('arrow keys move a window, and with Shift size it, but not from inside it', async ({
  page,
}) => {
  const before = await box(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowDown');
  expect(await box(page)).toEqual({
    ...before,
    x: before.x + 16,
    y: before.y + 16,
  });
  await page.keyboard.press('Shift+ArrowRight');
  expect((await box(page)).width).toBe(before.width + 16);
  await win(page).getByRole('button', { name: 'Open the second' }).focus();
  const now = await box(page);
  await page.keyboard.press('ArrowRight');
  expect(await box(page)).toEqual(now);
});

test('a smaller screen leaves every window within reach', async ({ page }) => {
  await take(page, [1270, 700]);
  await page.mouse.move(1200, 700);
  await page.mouse.up();
  await page.setViewportSize({ width: 720, height: 500 });
  await expect
    .poll(async () => (await box(page)).x)
    .toBeLessThanOrEqual(720 - 80);
  expect((await box(page)).y).toBeLessThanOrEqual(500 - 44 - 30);

  // And the larger screen gives the old place back.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect.poll(async () => (await box(page)).x).toBeGreaterThan(1000);
});
