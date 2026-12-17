// AskAnthony with a proxy in the configuration: a language model answers first, and the desktop answers whenever it
// cannot. The site is this one, built with a proxy's address; the proxy is a stand-in that keeps to docs/proxy.md.
import { once } from 'node:events';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import person from '../../content/person.js';
import projects from '../../content/projects.js';
import { createSite } from '../../scripts/serve.js';
import { AGREED } from '../../src/proxy.js';
import { buildProject, copyProject } from '../site/make.js';
import { arrive, expect, openIcon, test } from './problems.js';

/** @typedef {import('@playwright/test').Page} Page */
/** @typedef {{ question: string, history: { from: string, text: string }[] }} Asked */

const PROXY = 'https://ask.example.com/api/ask';
const linked = projects.find((project) => project.href);

/** @type {import('node:http').Server | undefined} */
let server;
let project = '';
let site = '';

test.beforeAll(async () => {
  project = copyProject();
  const file = join(project, 'aero.config.js');
  const config = readFileSync(file, 'utf8');
  if (!config.includes('\n  proxy: null,'))
    throw new Error('aero.config.js has no "proxy: null," to change');
  writeFileSync(
    file,
    config.replace('\n  proxy: null,', `\n  proxy: '${PROXY}',`),
  );
  server = createSite(buildProject(project), '/proxied/').listen(
    0,
    '127.0.0.1',
  );
  await once(server, 'listening');
  const address = server.address();
  site = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/proxied/`;
});

test.afterAll(() => {
  server?.close();
  if (project) rmSync(project, { recursive: true, force: true });
});

/**
 * Answers for the proxy as a stand-in would, and keeps what the page sent it.
 * @param {Page} page
 * @param {(asked: Asked) => { status?: number, body?: unknown, wait?: Promise<unknown> }} answer
 */
async function standIn(page, answer) {
  /** @type {{ asked: Asked, headers: Record<string, string> }[]} */
  const sent = [];
  const cors = {
    'Access-Control-Allow-Origin': new URL(site).origin,
    Vary: 'Origin',
  };
  await page.route(PROXY, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          ...cors,
          'Access-Control-Allow-Methods': 'POST',
          'Access-Control-Allow-Headers': 'Content-Type',
        },
      });
    const asked = request.postDataJSON();
    sent.push({ asked, headers: await request.allHeaders() });
    const { status = 200, body = { answer: 'Hello.' }, wait } = answer(asked);
    await wait;
    return route
      .fulfill({
        status,
        headers: {
          ...cors,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        },
        body: typeof body === 'string' ? body : JSON.stringify(body),
      })
      .catch(() => {});
  });
  return sent;
}

/** @param {Page} page */
const box = (page) => page.getByRole('textbox', { name: 'Question' });
/** @param {Page} page */
const log = (page) => page.getByRole('log', { name: 'Conversation' });
/** @param {Page} page @param {string} question */
async function ask(page, question) {
  await box(page).fill(question);
  await box(page).press('Enter');
}
/** @param {Page} page */
async function arriveAtAsk(page) {
  await arrive(page, site);
  await openIcon(page, 'ask');
  await expect(log(page)).toContainText('AskAnthony says:');
}

/**
 * Takes out of the test's problems what a refusal is meant to cause, and nothing else.
 * @param {string[]} problems
 */
const forgive = (problems) =>
  problems.splice(
    0,
    problems.length,
    ...problems.filter(
      (problem) =>
        !problem.includes(PROXY) &&
        !/^Failed to load resource: the server responded with a status of (429|500|503)/.test(
          problem,
        ),
    ),
  );

test('the greeting says that a language model helps, and its answer comes as text, pointing only to what the desktop has', async ({
  page,
}) => {
  const sent = await standIn(page, ({ question }) => ({
    body: {
      answer: `${question} has an answer.\n\nIt is:\n- one thing\n- <b>another</b>`,
      open: ['projects', 'nowhere'],
      links: [linked?.href, 'https://elsewhere.example/'].filter(Boolean),
    },
  }));
  await arriveAtAsk(page);
  await expect(log(page)).toContainText(
    'A language model helps me answer here, and it can be wrong',
  );
  expect(sent).toHaveLength(0);

  await ask(page, 'What is there?');
  const said = log(page).locator('.ask-them').last();
  await expect(said.locator('p').nth(1)).toHaveText(
    'What is there? has an answer.',
  );
  await expect(said.locator('ul:not(.links) > li')).toHaveText([
    'one thing',
    '<b>another</b>',
  ]);
  await expect(said.locator('b')).toHaveCount(0);
  await expect(said.getByRole('button')).toHaveText(['Open Projects']);
  await expect(said.getByRole('link')).toHaveCount(linked ? 1 : 0);
  if (linked)
    await expect(said.getByRole('link')).toHaveAttribute(
      'href',
      linked.href ?? '',
    );

  await said.getByRole('button', { name: 'Open Projects' }).click();
  await expect(page.getByRole('dialog', { name: 'Projects' })).toBeVisible();
});

test('a question goes with the conversation so far, as JSON, and with no cookie', async ({
  page,
}) => {
  const sent = await standIn(page, () => ({ body: { answer: 'First.' } }));
  await arriveAtAsk(page);
  await page.evaluate(() => {
    document.cookie = 'kept=1; path=/';
  });
  await ask(page, 'One?');
  await expect(log(page)).toContainText('First.');
  await ask(page, 'And two?');
  await expect(log(page).locator('.ask-you')).toHaveCount(2);
  await expect.poll(() => sent.length).toBe(2);
  expect(sent[0].asked).toEqual({ question: 'One?', history: [] });
  expect(sent[1].asked).toEqual({
    question: 'And two?',
    history: [
      { from: 'you', text: 'One?' },
      { from: 'them', text: 'First.' },
    ],
  });
  expect(sent[1].headers['content-type']).toBe('application/json');
  expect(sent[1].headers.cookie).toBeUndefined();
});

test('while the answer is on its way it says so and Ask waits, and a question typed meanwhile stays on the line', async ({
  page,
}) => {
  /** @type {() => void} */
  let release = () => {};
  const held = new Promise((resolve) => {
    release = () => resolve(undefined);
  });
  await standIn(page, () => ({ body: { answer: 'At last.' }, wait: held }));
  await arriveAtAsk(page);
  await ask(page, 'Slow?');
  const writing = log(page).getByText('AskAnthony is writing…');
  await expect(writing).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Ask', exact: true }),
  ).toBeDisabled();
  await box(page).fill('Next?');
  await box(page).press('Enter');
  await expect(box(page)).toHaveValue('Next?');
  await log(page)
    .getByRole('button', { name: `Who is ${person.name}?` })
    .first()
    .click();
  await expect(log(page).locator('.ask-you')).toHaveCount(1);

  release();
  await expect(log(page)).toContainText('At last.');
  await expect(writing).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Ask', exact: true }),
  ).toBeEnabled();
});

test('when the proxy refuses, fails, or answers otherwise, the desktop answers', async ({
  page,
  problems,
}) => {
  const replies = [
    { status: 429, body: { answer: 'Too many.' } },
    { status: 503, body: { answer: 'Spent.' } },
    { status: 500, body: 'Broken' },
    { body: '<p>Not JSON</p>' },
    { body: { answer: '' } },
    { body: { text: 'Not as agreed.' } },
  ];
  let next = 0;
  await standIn(page, () => replies[next++ % replies.length]);
  await arriveAtAsk(page);
  for (let i = 0; i < replies.length; i += 1) {
    await ask(page, `Who is ${person.name}?`);
    await expect(log(page).locator('.ask-them blockquote')).toHaveCount(i + 1);
    await expect(log(page).locator('.ask-them blockquote').last()).toHaveText(
      person.about[0],
    );
  }
  forgive(problems);
});

test(`no answer within ${AGREED.wait / 1000} seconds, and the desktop answers`, async ({
  page,
  problems,
}) => {
  await standIn(page, () => ({ wait: new Promise(() => {}) }));
  // As arriveAt does, on this site: the clock runs while the startup screen leaves, then stands still.
  const now = new Date('2026-12-17T12:00:00');
  await page.clock.install({ time: new Date(now.getTime() - 60_000) });
  await arrive(page, site);
  await page.clock.pauseAt(now);
  await openIcon(page, 'ask');
  await expect(log(page)).toContainText('AskAnthony says:');
  await ask(page, `Who is ${person.name}?`);
  await expect(log(page).getByText('AskAnthony is writing…')).toBeVisible();
  await page.clock.runFor(AGREED.wait - 1000);
  await expect(log(page).getByText('AskAnthony is writing…')).toBeVisible();
  await page.clock.runFor(1500);
  await expect(log(page).locator('.ask-them blockquote').last()).toHaveText(
    person.about[0],
  );
  forgive(problems);
});

test('closing the window stops the question, and nothing is said after', async ({
  page,
  problems,
}) => {
  /** @type {() => void} */
  let release = () => {};
  const held = new Promise((resolve) => {
    release = () => resolve(undefined);
  });
  const sent = await standIn(page, () => ({
    body: { answer: 'Too late.' },
    wait: held,
  }));
  await arriveAtAsk(page);
  await ask(page, 'Slow?');
  await expect(log(page).getByText('AskAnthony is writing…')).toBeVisible();
  // The question is called off as the window closes, before any answer could come.
  // Well before the 12 seconds after which it would be given up anyway.
  const calledOff = page.waitForEvent('requestfailed', {
    predicate: (request) => request.url() === PROXY,
    timeout: 5_000,
  });
  await page
    .getByRole('dialog', { name: 'AskAnthony' })
    .getByRole('button', { name: 'Close' })
    .click();
  await expect(page.getByRole('dialog', { name: 'AskAnthony' })).toHaveCount(0);
  await calledOff;
  release();
  await openIcon(page, 'ask');
  await expect(log(page).locator('.ask-message')).toHaveCount(1);
  await expect(log(page)).not.toContainText('Too late.');
  expect(sent).toHaveLength(1);
  forgive(problems);
});

test('programs and the Shell still answer from the desktop, and nothing goes to the proxy', async ({
  page,
}) => {
  const sent = await standIn(page, () => ({
    body: { answer: 'From the model.' },
  }));
  await arrive(page, site);
  const answer = await page.evaluate(() =>
    // @ts-expect-error The page adds it.
    window.aero.ask('Who are you?'),
  );
  expect(answer.known).toBe(true);
  await openIcon(page, 'shell');
  const line = page.getByRole('textbox', { name: 'Command' });
  await line.fill(`ask who is ${person.name}`);
  await line.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Shell' })).toContainText(
    person.about[0].slice(0, 30),
  );
  expect(sent).toHaveLength(0);
});

test('without a proxy, AskAnthony sends nothing anywhere and says nothing of a model', async ({
  page,
}, info) => {
  /** @type {string[]} */
  const elsewhere = [];
  const own = new URL(String(info.config.metadata.own)).origin;
  page.on('request', (request) => {
    if (new URL(request.url()).origin !== own) elsewhere.push(request.url());
  });
  await arrive(page, String(info.config.metadata.own));
  await openIcon(page, 'ask');
  await expect(log(page)).toContainText('AskAnthony says:');
  await expect(log(page)).not.toContainText('language model');
  await ask(page, `Who is ${person.name}?`);
  await expect(log(page).locator('.ask-them blockquote').last()).toHaveText(
    person.about[0],
  );
  expect(elsewhere).toEqual([]);
});
