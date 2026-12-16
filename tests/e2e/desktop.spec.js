import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @param {Page} page @param {string} id */
const win = (page, id) => page.locator(`[data-window="${id}"]`);
/** @param {Page} page @param {string} id */
const icon = (page, id) => page.locator(`[data-opens="${id}"]`);

test.beforeEach(async ({ page }) => {
  await arrive(page);
});

test('a window opens from its icon with the focus in it, and closing gives the focus back', async ({
  page,
}) => {
  await icon(page, 'first').click();
  await expect(page.getByRole('dialog', { name: 'First' })).toBeFocused();
  await expect(
    win(page, 'first').getByRole('heading', { level: 3 }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Close First' }).click();
  await expect(win(page, 'first')).toHaveCount(0);
  await expect(icon(page, 'first')).toBeFocused();
});

test('a window opens another in front of it, and Escape closes the front one only', async ({
  page,
}) => {
  await icon(page, 'first').press('Enter');
  await win(page, 'first')
    .getByRole('button', { name: 'Open the second' })
    .click();
  await expect(win(page, 'second')).toHaveAttribute('data-front');
  await expect(win(page, 'first')).not.toHaveAttribute('data-front');

  // Held down, the key repeats.
  await page.keyboard.down('Escape');
  await page.keyboard.down('Escape');
  await page.keyboard.up('Escape');
  await expect(win(page, 'second')).toHaveCount(0);
  await expect(win(page, 'first')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('windows stand apart, and a press on one behind brings it to the front', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a phone shows one window at a time');
  await icon(page, 'first').press('Enter');
  await icon(page, 'second').press('Enter');
  const behind = await win(page, 'first').boundingBox();
  const before = await win(page, 'second').boundingBox();
  if (!behind || !before) throw new Error('No box');
  expect(before.y).toBeGreaterThan(behind.y);
  /** What can be seen at a place that both windows cover. */
  const seen = () =>
    page.evaluate(
      ([x, y]) =>
        document
          .elementFromPoint(x, y)
          ?.closest('[data-window]')
          ?.getAttribute('data-window'),
      [before.x + 60, before.y + 20],
    );
  expect(await seen()).toBe('second');
  await page.mouse.click(behind.x + 60, behind.y + 5);
  await expect(win(page, 'first')).toHaveAttribute('data-front');
  expect(await seen()).toBe('first');
});

test('an icon brings its open window back instead of opening a second', async ({
  page,
}) => {
  await icon(page, 'first').press('Enter');
  await icon(page, 'second').press('Enter');
  await icon(page, 'first').press('Enter');
  await expect(win(page, 'first')).toHaveCount(1);
  await expect(win(page, 'first')).toHaveAttribute('data-front');
});

test('a window may draw late, and is tidied up even when it was closed before that', async ({
  page,
}) => {
  const draw = () =>
    page.evaluate(() => dispatchEvent(new Event('let-slow-draw')));
  const tidied = () =>
    page.evaluate(() => document.body.dataset.tidied ?? 'no');
  const loaded = page.waitForResponse(/slow\.js$/);
  await icon(page, 'slow').press('Enter');
  await loaded;
  await expect
    .poll(async () => {
      await draw();
      return win(page, 'slow').locator('.window-body').textContent();
    })
    .toBe('Drawn late');
  expect(await tidied()).toBe('no');
  await page.keyboard.press('Escape');
  expect(await tidied()).toBe('yes');

  await page.evaluate(() => delete document.body.dataset.tidied);
  await icon(page, 'slow').press('Enter');
  await page.waitForTimeout(100);
  await page.keyboard.press('Escape');
  expect(await tidied()).toBe('no');
  await draw();
  await expect.poll(tidied).toBe('yes');
});

test('a window that fails while it closes still closes', async ({
  page,
  problems,
}) => {
  await icon(page, 'first').press('Enter');
  await icon(page, 'broken').press('Enter');
  await expect(win(page, 'broken')).toContainText('Fine so far');
  await page.keyboard.press('Escape');
  await expect(win(page, 'broken')).toHaveCount(0);
  await expect(win(page, 'first')).toBeFocused();
  expect(problems.splice(0).join()).toContain('on purpose');
});

test('a window whose file does not come says so', async ({
  page,
  problems,
}) => {
  await page.route('**/windows/second.js', (route) => route.abort());
  await icon(page, 'second').press('Enter');
  await expect(win(page, 'second').getByRole('alert')).toBeVisible();
  expect(problems.splice(0).length).toBeGreaterThan(0);
});

for (const [width, height] of [
  [0, 0],
  [320, 568],
  [568, 320],
  [768, 1024],
  [844, 390],
])
  test(`everything stays within reach at ${width ? `${width} by ${height}` : 'the usual size'}`, async ({
    page,
  }) => {
    if (width) await page.setViewportSize({ width, height });
    const ids = await page
      .locator('[data-opens]')
      .evaluateAll((all) => all.map((x) => x.getAttribute('data-opens') ?? ''));
    expect(ids).toHaveLength(12);
    // An icon that is off the screen can be scrolled to, and then pressed.
    await icon(page, ids[11]).click({ timeout: 3000 });
    await page.keyboard.press('Escape');
    for (const id of ids.slice(0, 7)) await icon(page, id).press('Enter');

    const outside = await page.evaluate(() =>
      [
        ...document.querySelectorAll(
          '.window, .window-button, .window-body, .taskbar, .taskbar > *',
        ),
      ]
        .filter((node) => {
          const box = node.getBoundingClientRect();
          return (
            box.left < 0 ||
            box.top < 0 ||
            box.right > innerWidth ||
            box.bottom > innerHeight
          );
        })
        .map((node) => node.className),
    );
    expect(outside).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(0);
  });

test('Escape is left to a word that is being composed, and to a window that uses it', async ({
  page,
}) => {
  await icon(page, 'first').press('Enter');
  await page.evaluate(() => {
    const press = { key: 'Escape', bubbles: true, cancelable: true };
    document.body.dispatchEvent(
      new KeyboardEvent('keydown', { ...press, isComposing: true }),
    );
    document.body.addEventListener(
      'keydown',
      (event) => event.preventDefault(),
      { once: true },
    );
    document.body.dispatchEvent(new KeyboardEvent('keydown', press));
  });
  await expect(win(page, 'first')).toHaveCount(1);
});

test("with colours of the reader's own, no window is see-through", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: 'active' });
  const forced = await page.evaluate(
    () => matchMedia('(forced-colors: active)').matches,
  );
  test.skip(!forced, 'this browser has no such mode');
  await icon(page, 'first').press('Enter');
  await icon(page, 'second').press('Enter');
  const images = await page
    .locator('.window')
    .evaluateAll((all) => all.map((x) => getComputedStyle(x).backgroundImage));
  expect(images).toEqual(['none', 'none']);
});

test('a finger gets a close button of 44 pixels', async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, 'only where there are fingers');
  await page.setViewportSize({ width: 844, height: 390 });
  await icon(page, 'first').click();
  const box = await win(page, 'first').locator('.window-close').boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(44);
  expect(box?.width).toBeGreaterThanOrEqual(44);
});
