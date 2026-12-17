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

  await page.getByRole('button', { name: `Who is ${first}?` }).click();
  await expect(log(page)).toContainText('You say:');
  await expect(log(page).locator('blockquote').last()).toHaveText(
    person.about[0],
  );
  await expect(box(page)).toBeFocused();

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
        name: `What has ${first} written?`,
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
}, info) => {
  const touch = Boolean(info.project.use.hasTouch);
  if (touch) await expect(box(page)).not.toBeFocused();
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
