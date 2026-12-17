// Desktop icons as on a desktop of the time: a click selects, a double click or Enter opens, a drag on the empty
// desktop draws a box, and the arrow keys walk between icons.
import { arrive, expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

/** @param {Page} page @param {string} id */
const icon = (page, id) => page.locator(`[data-opens="${id}"]`);
/** @param {Page} page */
const chosen = (page) =>
  page
    .locator('[data-opens][aria-selected="true"]')
    .evaluateAll((all) => all.map((x) => x.getAttribute('data-opens')));
/** @param {Page} page */
const windows = (page) => page.locator('[data-window]').count();

test.beforeEach(async ({ page }) => {
  await arrive(page);
});

test('a click selects, a double click opens, and Ctrl or ⌘ adds and takes away', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger opens with one tap');
  await icon(page, 'first').click();
  expect(await chosen(page)).toEqual(['first']);
  expect(await windows(page)).toBe(0);
  await icon(page, 'second').click();
  expect(await chosen(page)).toEqual(['second']);
  await icon(page, 'first').click({ modifiers: ['ControlOrMeta'] });
  expect(await chosen(page)).toEqual(['first', 'second']);
  await icon(page, 'second').click({ modifiers: ['ControlOrMeta'] });
  expect(await chosen(page)).toEqual(['first']);
  await icon(page, 'second').dblclick();
  await expect(page.locator('[data-window="second"]')).toBeVisible();
  expect(await windows(page)).toBe(1);
});

test('a finger opens an icon with one tap', async ({ page, hasTouch }) => {
  test.skip(!hasTouch, 'a mouse selects first');
  await icon(page, 'first').tap();
  await expect(page.locator('[data-window="first"]')).toBeVisible();
});

test('a drag on the empty desktop draws a box and selects what it touches; Escape puts it back', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger scrolls the desktop instead');
  const first = await icon(page, 'first').boundingBox();
  if (!first) throw new Error('no icon');
  const boxes = await page
    .locator('[data-opens]')
    .evaluateAll((all) =>
      all.map((x) => [
        x.getAttribute('data-opens'),
        x.getBoundingClientRect().toJSON(),
      ]),
    );
  // From the empty right of the desktop to the middle of the first icon: the first row of icons.
  const from = { x: 1200, y: first.y + 6 };
  const to = { x: first.x + first.width / 2, y: first.y + first.height / 2 };
  const expected = boxes
    .filter(
      ([, r]) =>
        r.left < from.x && r.right > to.x && r.top < to.y && r.bottom > from.y,
    )
    .map(([id]) => id);
  expect(expected.length).toBeGreaterThan(1);

  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await expect(page.locator('.marquee')).toBeVisible();
  expect((await chosen(page)).toSorted()).toEqual(expected.toSorted());
  await page.mouse.up();
  await expect(page.locator('.marquee')).toHaveCount(0);
  expect((await chosen(page)).toSorted()).toEqual(expected.toSorted());

  // Escape in the middle of a drag puts the selection back as it was.
  await page.mouse.move(1200, 700);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, {
    steps: 8,
  });
  expect((await chosen(page)).toSorted()).not.toEqual(expected.toSorted());
  await page.keyboard.press('Escape');
  await expect(page.locator('.marquee')).toHaveCount(0);
  await page.mouse.up();
  expect((await chosen(page)).toSorted()).toEqual(expected.toSorted());

  // With Shift a box keeps what was selected before; without, a box that touches nothing lets it go.
  await page.keyboard.down('Shift');
  await page.mouse.move(1200, 700);
  await page.mouse.down();
  await page.mouse.move(1180, 680, { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up('Shift');
  expect((await chosen(page)).toSorted()).toEqual(expected.toSorted());
  await page.mouse.move(1200, 700);
  await page.mouse.down();
  await page.mouse.move(1180, 680, { steps: 4 });
  await page.mouse.up();
  expect(await chosen(page)).toEqual([]);
  await icon(page, 'first').click();

  // A click on the empty desktop lets go of them all.
  await page.mouse.click(1200, 700);
  expect(await chosen(page)).toEqual([]);
});

test('Tab comes to the icons once, the arrow keys walk them, Enter opens and Escape lets go', async ({
  page,
}) => {
  // The keyboard skipped the startup screen, so it starts on the first icon.
  await expect(icon(page, 'first')).toBeFocused();
  // Only one icon is in the Tab order: Tab leaves them, and Shift and Tab comes back to the same one.
  expect(await page.locator('[data-opens][tabindex="0"]').count()).toBe(1);
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-opens]:focus')).toHaveCount(0);
  await page.keyboard.press('Shift+Tab');
  await expect(icon(page, 'first')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  const below = await page.evaluate(() =>
    document.activeElement?.getAttribute('data-opens'),
  );
  expect(below).not.toBe('first');
  expect(await chosen(page)).toEqual([below]);
  await page.keyboard.press('Home');
  await expect(icon(page, 'first')).toBeFocused();
  await page.keyboard.press('ControlOrMeta+a');
  expect((await chosen(page)).length).toBe(12);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  // Ctrl or ⌘ with Space picks a second one without letting go of the first.
  await page.keyboard.press('Space');
  await page.keyboard.press('ControlOrMeta+End');
  await expect(icon(page, 'more-8')).toBeFocused();
  expect(await chosen(page)).toEqual(['first']);
  await page.keyboard.press('ControlOrMeta+Space');
  expect(await chosen(page)).toEqual(['first', 'more-8']);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-window]')).toHaveCount(2);
  // Escape on a window closes it, as before.
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-window]')).toHaveCount(1);
});

test('Escape lets go of the icons and leaves the window behind open, also in the middle of a drag', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger neither selects nor draws a box');
  await icon(page, 'first').press('Enter');
  await expect(page.locator('[data-window="first"]')).toBeVisible();
  await icon(page, 'second').click();
  expect(await chosen(page)).toEqual(['second']);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  await expect(page.locator('[data-window="first"]')).toBeVisible();

  await page.mouse.move(1240, 720);
  await page.mouse.down();
  await page.mouse.move(1180, 660, { steps: 5 });
  await expect(page.locator('.marquee')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('.marquee')).toHaveCount(0);
  await expect(page.locator('[data-window="first"]')).toBeVisible();
});

test('Shift stretches the selection, by click and by arrow keys', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger opens instead');
  await icon(page, 'first').click();
  await icon(page, 'slow').click({ modifiers: ['Shift'] });
  expect(await chosen(page)).toEqual(['first', 'second', 'slow']);
  await icon(page, 'second').click();
  await page.keyboard.press('Shift+ArrowUp');
  expect(await chosen(page)).toEqual(['first', 'second']);
});

test('a drag from the desktop over a window selects none of its text, and a selected icon looks selected', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger scrolls the desktop instead');
  await icon(page, 'first').press('Enter');
  const box = await page.locator('[data-window="first"]').boundingBox();
  if (!box) throw new Error('no window');
  // Across the window's text, the way Safari would select it: from an icon, and from the empty desktop.
  for (const from of [
    await icon(page, 'more-8').boundingBox(),
    { x: 1240, y: 740, width: 0, height: 0 },
  ]) {
    if (!from) throw new Error('no icon');
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + 12, box.y + box.height / 2, { steps: 12 });
    await page.mouse.move(box.x + box.width - 20, box.y + box.height / 2, {
      steps: 12,
    });
    await page.mouse.up();
    expect(await page.evaluate(() => getSelection()?.toString() ?? '')).toBe(
      '',
    );
  }
  const look = (/** @type {string} */ id) =>
    icon(page, id).evaluate((node) => {
      const style = getComputedStyle(node);
      return `${style.backgroundImage} ${style.borderColor}`;
    });
  await icon(page, 'second').click();
  // Away from both, so that only being selected can tell them apart.
  await page.mouse.move(1240, 740);
  expect(await look('second')).not.toBe(await look('slow'));
});

test('after a box, Escape lets go of what it chose and leaves the window open; so it does while the button is held', async ({
  page,
  hasTouch,
}) => {
  test.skip(hasTouch, 'a finger draws no box');
  await icon(page, 'more-8').press('Enter');
  await expect(page.locator('[data-window="more-8"]')).toBeVisible();
  const first = await icon(page, 'first').boundingBox();
  if (!first) throw new Error('no icon');
  // A box over the first row of icons, from the empty right of the desktop.
  await page.mouse.move(1240, first.y + 6);
  await page.mouse.down();
  await page.mouse.move(first.x + first.width / 2, first.y + first.height / 2, {
    steps: 8,
  });
  await page.mouse.up();
  expect((await chosen(page)).length).toBeGreaterThan(0);
  await page.keyboard.press('Escape');
  expect(await chosen(page)).toEqual([]);
  await expect(page.locator('[data-window="more-8"]')).toBeVisible();

  // The button held on the desktop, not yet moved far enough for a box.
  await page.mouse.move(1240, 740);
  await page.mouse.down();
  await page.mouse.move(1238, 739);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(page.locator('[data-window="more-8"]')).toBeVisible();
});

test('a selected icon wears white and a darker edge, a moved focus shows its ring, and in own colours the two differ', async ({
  page,
  hasTouch,
  browserName,
}) => {
  test.skip(hasTouch, 'the mouse and keys are what this is about');
  /** @param {string} id */
  const style = (id) =>
    icon(page, id).evaluate((node) => {
      const s = getComputedStyle(node);
      return {
        border: s.borderTopColor,
        borderStyle: s.borderTopStyle,
        shadow: s.boxShadow,
        outline: s.outlineStyle,
      };
    });
  // A run of three; the middle one is selected without the focus, so its look is the selection's alone.
  await icon(page, 'first').click();
  await icon(page, 'slow').click({ modifiers: ['Shift'] });
  await page.mouse.move(1240, 740);
  const look = await style('second');
  expect(look.border).toBe('rgb(255, 255, 255)');
  expect(look.shadow).toContain('rgba(0, 60, 130');
  // With Ctrl or ⌘ the focus moves on alone, and is marked so that it shows where it is.
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  const moved = /** @type {string} */ (
    await page.evaluate(() =>
      document.activeElement?.getAttribute('data-opens'),
    )
  );
  expect(moved).not.toBe('slow');
  await expect(icon(page, moved)).toHaveAttribute('data-keyed', '');
  expect((await style(moved)).outline).not.toBe('none');
  // A press with the mouse takes the mark away again.
  await icon(page, 'first').click();
  await expect(icon(page, moved)).not.toHaveAttribute('data-keyed', '');

  test.skip(browserName !== 'chromium', 'only Chromium plays own colours');
  await page.emulateMedia({ forcedColors: 'active' });
  await page.keyboard.press('ControlOrMeta+ArrowDown');
  const now = /** @type {string} */ (
    await page.evaluate(() =>
      document.activeElement?.getAttribute('data-opens'),
    )
  );
  await page.keyboard.press('ControlOrMeta+Space');
  const own = await style(now);
  expect(own.outline).toBe('dashed');
  expect(own.borderStyle).toBe('solid');
});
