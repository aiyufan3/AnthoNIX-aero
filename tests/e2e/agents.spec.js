// What programs and AI agents use: links that open a window, window.aero, content.json and llms.txt.
import config from '../../aero.config.js';
import person from '../../content/person.js';
import { expect, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

const has = (/** @type {string} */ id) =>
  config.windows.some((entry) => entry.id === id);

test('a link with a window in it opens that window once the startup screen has gone, and so does a new one', async ({
  page,
}, info) => {
  test.skip(!has('projects') || !has('notes'), 'no such windows');
  await page.goto(`${info.config.metadata.own}#projects`);
  await page.keyboard.press('Escape');
  await expect(page.locator('#startup')).toHaveCount(0);
  await expect(page.locator('[data-window="projects"]')).toBeVisible();
  await page.evaluate(() => {
    location.hash = '#notes';
  });
  await expect(page.locator('[data-window="notes"][data-front]')).toBeVisible();
  // A link to no window does nothing.
  await page.evaluate(() => {
    location.hash = '#nowhere';
  });
  await expect(page.locator('[data-window]')).toHaveCount(2);
  // A name written with escapes is still the name.
  if (has('make-it-yours')) {
    await page.evaluate(() => {
      location.hash = '#make%2Dit%2Dyours';
    });
    await expect(page.locator('[data-window="make-it-yours"]')).toBeVisible();
  }
});

test('a link written wrong opens nothing and breaks nothing', async ({
  page,
}, info) => {
  test.skip(!has('notes'), 'no such window');
  await page.goto(`${info.config.metadata.own}#%E0%A4%A`);
  await page.keyboard.press('Escape');
  await expect(page.locator('#startup')).toHaveCount(0);
  await expect(page.locator('[data-window]')).toHaveCount(0);
  await page.evaluate(() => {
    location.hash = '#notes';
  });
  await expect(page.locator('[data-window="notes"]')).toBeVisible();
});

test('window.aero lists the windows, opens and closes them by name, and says when the desktop is ready', async ({
  page,
}, info) => {
  await page.goto(info.config.metadata.own);
  // While the startup screen waits for its press, the desktop is not ready.
  const early = await page.evaluate(() =>
    Promise.race([
      /** @type {any} */ (window).aero.ready.then(() => 'ready'),
      new Promise((resolve) => setTimeout(() => resolve('waiting'), 400)),
    ]),
  );
  expect(early).toBe('waiting');
  await page.keyboard.press('Escape');
  const listed = await page.evaluate(async () => {
    const aero = /** @type {any} */ (window).aero;
    await aero.ready;
    return aero.windows();
  });
  expect(listed).toEqual(
    config.windows.map(({ id, title }) => ({ id, title, open: false })),
  );
  const id = config.windows[0].id;
  await page.evaluate(
    (name) => /** @type {any} */ (window).aero.open(name),
    id,
  );
  await expect(page.locator(`[data-window="${id}"]`)).toBeVisible();
  expect(
    await page.evaluate(
      () => /** @type {any} */ (window).aero.windows()[0].open,
    ),
  ).toBe(true);
  await page.evaluate(
    (name) => /** @type {any} */ (window).aero.close(name),
    id,
  );
  await expect(page.locator(`[data-window="${id}"]`)).toHaveCount(0);
  const wrong = await page.evaluate(() => {
    try {
      /** @type {any} */ (window).aero.open('nowhere');
      return 'opened';
    } catch (error) {
      return String(error);
    }
  });
  expect(wrong).toMatch(/nowhere/);

  // It answers a question as the assistant does on its own, from the content, never through a model.
  const first = person.name.trim().split(/\s+/)[0];
  const answer = await page.evaluate(
    (question) => /** @type {any} */ (window).aero.ask(question),
    `Who is ${first}?`,
  );
  expect(answer.known).toBe(true);
  expect(answer.text).toContainEqual({ quote: person.about[0] });
  const nothing = await page.evaluate(() =>
    /** @type {any} */ (window).aero.ask('What is the meaning of life?'),
  );
  expect(nothing.known).toBe(false);
  // What a program does with an answer stays with the program.
  const links = await page.evaluate(async () => {
    const aero = /** @type {any} */ (window).aero;
    const reach = await aero.ask('How can I get in touch?');
    reach.links.length = 0;
    return (await aero.ask('How can I get in touch?')).links.length;
  });
  expect(links).toBe(person.links.length);
});

test('content.json and llms.txt are there for programs, as JSON and as text', async ({
  request,
}, info) => {
  const json = await request.get(`${info.config.metadata.own}content.json`);
  expect(json.status()).toBe(200);
  expect(json.headers()['content-type']).toMatch(/^application\/json/);
  expect((await json.json()).name).toBe(config.name);
  const text = await request.get(`${info.config.metadata.own}llms.txt`);
  expect(text.status()).toBe(200);
  expect(text.headers()['content-type']).toMatch(/^text\/plain/);
  expect(await text.text()).toContain(`# ${config.name}`);
});
