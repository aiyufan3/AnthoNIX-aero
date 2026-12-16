// The startup screen. The repository's own site has a sound and waits for a press; the test site has none.
import config from '../../aero.config.js';
import { expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

/** Keeps every sound the page asks to play, and notes when one begins, so that a test can look. @param {Page} page */
const listen = (page) =>
  page.addInitScript(() => {
    const sounds = /** @type {HTMLMediaElement[]} */ ([]);
    Object.assign(window, { sounds, begun: false });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      sounds.push(this);
      this.addEventListener('playing', () =>
        Object.assign(window, { begun: true }),
      );
      return play.call(this);
    };
  });

/** @param {Page} page */
const played = (page) =>
  page.evaluate(() =>
    /** @type {{ sounds: HTMLMediaElement[] }} */ (
      /** @type {unknown} */ (window)
    ).sounds.map((x) => x.src),
  );

/** @param {Page} page */
const sound = (page) =>
  page.evaluate(() => {
    const [audio] = /** @type {{ sounds: HTMLMediaElement[] }} */ (
      /** @type {unknown} */ (window)
    ).sounds;
    return { paused: audio.paused, src: audio.getAttribute('src') };
  });

/**
 * The page's clock stands still and moves only when a test moves it, so that a slow machine sees the same
 * moments as a fast one. Sounds still play in real time.
 * @param {Page} page
 */
async function stopClock(page) {
  await page.clock.install({ time: 0 });
  await page.clock.pauseAt(1_000);
}

/** @param {Page} page */
const state = (page) => page.locator('#startup').getAttribute('data-state');
/** Read at once: a waiting check would let the page's clock run on. @param {Page} page */
const gone = async (page) => (await page.locator('#startup').count()) === 0;

/** Whether everything on the page but the startup screen is out of reach. @param {Page} page */
const behind = (page) =>
  page.evaluate(() =>
    [...document.body.children]
      .filter((node) => node.id !== 'startup')
      .map((node) => /** @type {HTMLElement} */ (node).inert),
  );

test('with a sound it waits for a press, plays the sound once and brings up the desktop by itself', async ({
  page,
}, info) => {
  await listen(page);
  await stopClock(page);
  await page.goto(info.config.metadata.own);
  const startup = page.locator('#startup');
  const enter = startup.getByRole('button', { name: 'Enter' });
  await expect(enter).toBeFocused();
  await expect(startup.getByText(config.name)).toBeVisible();
  const covered = await behind(page);
  expect(covered.length).toBeGreaterThanOrEqual(3);
  expect(covered.every(Boolean)).toBe(true);
  await page.clock.runFor(10_000);
  expect(await state(page)).toBe('ready');
  expect(await played(page)).toEqual([]);

  await page.keyboard.press('Enter');
  expect(await played(page)).toEqual([
    new URL(config.sound ?? '', info.config.metadata.own).href,
  ]);
  await page.clock.runFor(4_700);
  expect(await state(page)).toBe('rising');
  await page.clock.runFor(200);
  expect(await state(page)).toBe('leaving');
  await page.clock.runFor(700);
  expect(await gone(page)).toBe(true);
  expect((await behind(page)).some(Boolean)).toBe(false);
  await expect(page.locator('.icon').first()).toBeFocused();
  expect(await played(page)).toHaveLength(1);
});

test('a sound that begins in time is not cut', async ({ page }, info) => {
  await listen(page);
  await stopClock(page);
  await page.goto(info.config.metadata.own);
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => 'begun' in window && window.begun))
    .toBe(true);
  await page.clock.runFor(1_100);
  expect(await sound(page)).toEqual({
    paused: false,
    src: expect.stringContaining('.mp3'),
  });
});

test('a sound that does not begin within a second is left out', async ({
  page,
  problems,
}, info) => {
  await listen(page);
  await stopClock(page);
  let release = () => {};
  const held = new Promise((resolve) => (release = () => resolve(null)));
  await page.route('**/*.mp3', async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  // Safari counts a sound that is still loading as part of the page.
  await page.goto(info.config.metadata.own, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Enter' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.clock.runFor(1_000);
  release();
  await page.waitForTimeout(1_000);
  expect(await sound(page)).toEqual({ paused: true, src: null });
  // The request that was given up.
  problems.splice(
    0,
    problems.length,
    ...problems.filter((x) => !/\.mp3/.test(x)),
  );
});

test('a skip lets the sound die away, and stops one that has not begun', async ({
  page,
  problems,
}, info) => {
  await listen(page);
  await stopClock(page);
  await page.goto(info.config.metadata.own);
  await page.keyboard.press('Enter');
  await expect
    .poll(() => page.evaluate(() => 'begun' in window && window.begun))
    .toBe(true);
  await page.keyboard.press('Escape');
  expect((await sound(page)).paused).toBe(false);
  await page.clock.runFor(500);
  expect((await sound(page)).paused).toBe(true);

  let release = () => {};
  const held = new Promise((resolve) => (release = () => resolve(null)));
  await page.route('**/*.mp3', async (route) => {
    await held;
    await route.continue().catch(() => {});
  });
  await page.goto(info.config.metadata.own, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Enter' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  release();
  await page.waitForTimeout(1_000);
  expect(await sound(page)).toMatchObject({ paused: true });
  expect(await page.evaluate(() => 'begun' in window && window.begun)).toBe(
    false,
  );
  problems.splice(
    0,
    problems.length,
    ...problems.filter((x) => !/\.mp3/.test(x)),
  );
});

test('a press while it runs goes straight to the desktop, but a double click only starts it', async ({
  page,
}, info) => {
  await page.goto(info.config.metadata.own);
  await page.getByRole('button', { name: 'Enter' }).dblclick();
  expect(await state(page)).toBe('rising');
  await page.locator('#startup').click();
  expect(await state(page)).toBe('leaving');
  await expect(page.locator('#startup')).toHaveCount(0);
  // After a mouse nothing has the focus, so no icon wears its ring.
  expect(
    await page.evaluate(() => document.activeElement === document.body),
  ).toBe(true);
});

test('the keyboard skips it from anywhere, and a held key does not', async ({
  page,
}, info) => {
  await page.goto(info.config.metadata.own);
  // Away from the button, Enter still starts it.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  expect(await state(page)).toBe('rising');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Escape');
  expect(await state(page)).toBe('leaving');

  await listen(page);
  await page.reload();
  await page.keyboard.press('Escape');
  expect(await state(page)).toBe('leaving');
  await expect(page.locator('#startup')).toHaveCount(0);
  expect(await played(page)).toEqual([]);
  await expect(page.locator('.icon').first()).toBeFocused();
});

test('without a sound it runs at once and plays nothing', async ({ page }) => {
  await listen(page);
  await stopClock(page);
  await page.goto('./');
  const startup = page.locator('#startup');
  expect(await state(page)).toBe('rising');
  await expect(startup.getByRole('button')).toHaveCount(0);
  await expect(startup).toBeFocused();
  // The bubbles set off one after another, not in a row.
  const delays = await startup
    .locator('.bubble:not(.lead)')
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        parseFloat(getComputedStyle(node).getPropertyValue('--delay')),
      ),
    );
  expect(Math.max(...delays) - Math.min(...delays)).toBeGreaterThan(0.8);
  await page.clock.runFor(2_100);
  expect(await state(page)).toBe('rising');
  await page.clock.runFor(800);
  expect(await gone(page)).toBe(true);
  expect(await played(page)).toEqual([]);
});

test('without movement nothing moves and it ends sooner', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stopClock(page);
  await page.goto('./');
  const moving = await page
    .locator('#startup')
    .evaluate((node) => node.getAnimations({ subtree: true }).length);
  expect(moving).toBe(0);
  await page.clock.runFor(1_400);
  expect(await state(page)).toBe('rising');
  await page.clock.runFor(700);
  expect(await gone(page)).toBe(true);
});

test('the screen is drawn before any code runs, and lets nothing show through', async ({
  page,
}, info) => {
  let release = () => {};
  const held = new Promise((resolve) => (release = () => resolve(null)));
  await page.route('**/src/main.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(info.config.metadata.own, { waitUntil: 'commit' });
  await expect(page.locator('.startup-name')).toHaveText(config.name);
  await expect(page.locator('#startup')).toBeVisible();
  await expect(page.locator('.icon')).toHaveCount(0);
  // Its place is kept, unseen, until the code that answers it runs.
  await expect(page.locator('.startup-enter')).toBeHidden();
  const name = await page.locator('.startup-name').boundingBox();
  release();
  await expect(page.getByRole('button', { name: 'Enter' })).toBeVisible();
  expect(await page.locator('.startup-name').boundingBox()).toEqual(name);

  await page.emulateMedia({ forcedColors: 'active' });
  const colour = await page
    .locator('#startup')
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  // Fully opaque: a colour that lets anything through is written with an alpha.
  expect(colour).toMatch(/^rgb\(/);
});

test('the screen stays within reach on small screens, with a long name', async ({
  page,
  problems,
}, info) => {
  for (const [width, height] of [
    [320, 568],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    const card = await page.locator('.startup-card').boundingBox();
    expect(card && card.x >= 0 && card.x + card.width <= width).toBe(true);
    expect(card && card.y >= 0 && card.y + card.height <= height).toBe(true);
    await page.goto(info.config.metadata.own);
    await expect(page.getByRole('button', { name: 'Enter' })).toBeInViewport({
      ratio: 1,
    });
  }
  // Leaving the page stops the sound that was loading, which is no fault.
  problems.splice(
    0,
    problems.length,
    ...problems.filter((x) => !/\.mp3/.test(x)),
  );
});
