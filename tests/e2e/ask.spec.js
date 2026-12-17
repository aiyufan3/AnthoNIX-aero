// AskAnthony: it greets, offers questions, answers from the content, and opens the windows that say more.
import config from '../../aero.config.js';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { arrive, expect, openIcon, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */

const first = person.name.trim().split(/\s+/)[0];
const name = config.windows.find(({ id }) => id === 'ask')?.title ?? '';

/** @param {Page} page */
const box = (page) => page.getByRole('textbox', { name: 'Question' });
/** @param {Page} page */
const log = (page) => page.getByRole('log', { name: 'Conversation' });

/** Whether the page is on a touch screen. @param {Page} page */
const touched = (page) =>
  Boolean(test.info().project.use.hasTouch) || page.viewportSize() === null;

/** @param {Page} page @param {string} question */
async function ask(page, question) {
  await box(page).fill(question);
  await box(page).press('Enter');
}

test.beforeEach(async ({ page }, info) => {
  test.skip(!name, 'no ask window');
  await arrive(page, info.config.metadata.own);
  await openIcon(page, 'ask');
  await expect(log(page)).toContainText(`${name} says:`);
});

test('it greets, offers questions, and answers what is typed and what is chosen', async ({
  page,
}) => {
  const window = page.locator('[data-window="ask"]');
  await expect(log(page)).toContainText(`Hello, I am ${name}.`);
  await expect(window.locator('.notice')).toHaveCount(person.fictional ? 1 : 0);

  await page.getByRole('button', { name: `Who is ${person.name}?` }).click();
  await expect(log(page)).toContainText('You say:');
  await expect(log(page).locator('blockquote').last()).toHaveText(
    person.about[0],
  );
  // The line takes the focus back, but on a touch screen that would bring up the keyboard over the answer.
  if (touched(page)) await expect(box(page)).not.toBeFocused();
  else await expect(box(page)).toBeFocused();

  await ask(page, `What has ${first} made?`);
  await expect(box(page)).toHaveValue('');
  const list = log(page).locator('ul').last();
  for (const { title } of projects) await expect(list).toContainText(title);

  await ask(page, 'What is the meaning of life?');
  await expect(log(page)).toContainText(
    "I can't find that in what this desktop holds.",
  );
  // A question it cannot answer brings the questions it can.
  await expect(
    log(page)
      .locator('.ask-message')
      .last()
      .getByRole('button', {
        name: `What has ${person.name} written?`,
      }),
  ).toBeVisible();
});

test('a command link opens the window that says more, and links from the content open safely', async ({
  page,
}) => {
  await ask(page, 'How can I get in touch?');
  const answer = log(page).locator('.ask-message').last();
  for (const { label, href } of person.links) {
    const link = answer.getByRole('link', { name: label });
    await expect(link).toHaveAttribute('href', href);
    if (!/^mailto:/i.test(href)) {
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }
  }
  const about = config.windows.find(({ id }) => id === 'about');
  test.skip(!about, 'no about window');
  await answer.getByRole('button', { name: `Open ${about?.title}` }).click();
  await expect(page.locator('[data-window="about"]')).toBeVisible();
  await expect(page.locator('[data-window="about"]')).toHaveAttribute(
    'data-front',
  );
});

test('Escape clears a question being typed, and on an empty line closes the window', async ({
  page,
}) => {
  await box(page).fill('half a question');
  await box(page).press('Escape');
  await expect(box(page)).toHaveValue('');
  await expect(page.locator('[data-window="ask"]')).toBeVisible();
  await box(page).press('Escape');
  await expect(page.locator('[data-window="ask"]')).toHaveCount(0);
});

test('the line waits for a tap on a touch screen, and the conversation keeps its size as it grows', async ({
  page,
}) => {
  if (touched(page)) await expect(box(page)).not.toBeFocused();
  else await expect(box(page)).toBeFocused();
  const window = page.locator('[data-window="ask"]');
  const before = await window.boundingBox();
  for (const question of ['Who is it?', 'What has it made?', 'Where is it?'])
    await ask(page, question);
  await expect(log(page).locator('.ask-you')).toHaveCount(3);
  expect((await window.boundingBox())?.height).toBe(before?.height);
  // The newest answer is in sight, and the line to ask on too.
  await expect(log(page).locator('.ask-message').last()).toBeInViewport();
  await expect(box(page)).toBeInViewport();
});

test('a long answer is shown from its question down, and after a click on Ask the line has the focus again', async ({
  page,
}) => {
  await ask(page, `What has ${first} made?`);
  // However little room there is, the question and the start of the answer are in sight, whole.
  await expect(log(page).locator('.ask-you').last()).toBeInViewport({
    ratio: 1,
  });
  await expect(
    log(page).locator('.ask-them').last().locator('.ask-who'),
  ).toBeInViewport({ ratio: 1 });
  test.skip(touched(page), 'a touch screen keeps the keyboard down');
  await box(page).fill('Who is it?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(box(page)).toBeFocused();
});

test("with the reader's own colours the line shows where the typing goes", async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'forced colours are emulated in Chromium',
  );
  test.skip(
    touched(page),
    'the line takes no focus by itself on a touch screen',
  );
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(box(page)).toBeFocused();
  const outline = await box(page).evaluate((node) => {
    const style = getComputedStyle(node);
    return { style: style.outlineStyle, colour: style.outlineColor };
  });
  expect(outline.style).toBe('solid');
  expect(outline.colour).not.toBe('rgba(0, 0, 0, 0)');
});
